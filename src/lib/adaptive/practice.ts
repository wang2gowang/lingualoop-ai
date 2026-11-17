/**
 * 自适应练习的数据层：读写 IndexedDB，把引擎、本地题库、AI 出题串起来。
 */

import { isAiConfigured } from "../ai";
import { SKILL_LABELS } from "../cefr";
import { db, nowIso, todayStr } from "../db";
import { getProfile, saveSkillScores } from "../profile";
import { nextReviewDate } from "../srs";
import type { CefrLevel, PracticeQuestion, Skill, UserProfile } from "../types";
import { generateAiQuestions } from "./ai-questions";
import { grammarKeyFromAlias, grammarPointByKey } from "./bank-grammar";
import {
  applySessionRate,
  computeStatus,
  diffToLevel,
  diffToSublevel,
  initSkillState,
  isDue,
  levelToDiff,
  newKnowledgePoint,
  pickFocusPoints,
  recentAccuracy,
  targetDifficulty,
  updateKnowledgePoint,
  updateSkillState,
  type KnowledgePoint,
  type SkillState,
} from "./engine";
import { gradeOpenAnswer } from "./grade";
import { generateLocalQuestions, generateRemedial, vocabKpId, type VocabLite } from "./local-bank";

export const ALL_SKILLS: Skill[] = ["vocabulary", "grammar", "reading", "listening", "writing", "speaking"];
const HISTORY_WINDOW = 400;
const CACHE_TTL_MS = 12 * 3600 * 1000;

// ---------------------------------------------------------------- 状态读写

async function profileOrThrow(userId: string): Promise<UserProfile> {
  const p = await getProfile(userId);
  if (!p) throw new Error("用户不存在，请重新登录");
  return p;
}

/**
 * 首次使用自适应功能时初始化学习者模型（老用户数据迁移）：
 * - 用分级测试得出的六项 CEFR 初始化能力值；
 * - 把已有单词复习记录导入为词汇知识点；
 * - 把薄弱语法导入为语法知识点。
 */
export async function ensureLearnerModel(userId: string): Promise<void> {
  const existing = await db.skillStates.where("userId").equals(userId).count();
  if (existing >= ALL_SKILLS.length) return;
  const profile = await profileOrThrow(userId);
  const now = nowIso();
  const today = todayStr();
  for (const skill of ALL_SKILLS) {
    const id = `${userId}|${skill}`;
    if (!(await db.skillStates.get(id))) {
      await db.skillStates.put(initSkillState(userId, skill, profile.skills[skill], now));
    }
  }
  // 导入单词复习记录
  const uvs = await db.userVocabulary.where("userId").equals(userId).toArray();
  for (const uv of uvs) {
    const w = await db.vocabulary.get(uv.wordId);
    if (!w) continue;
    const kpId = vocabKpId(w.word);
    if (await db.knowledgePoints.get(`${userId}|${kpId}`)) continue;
    const kp = newKnowledgePoint(userId, "vocabulary", kpId, w.word, levelToDiff(w.cefrLevel as CefrLevel) + 0.3, now);
    kp.attempts = (uv.correctCount || 0) + (uv.wrongCount || 0);
    kp.correct = uv.correctCount || 0;
    kp.srsStage = Math.max(0, Math.min(5, uv.mastery || 0));
    kp.streak = kp.srsStage >= 2 ? Math.min(kp.srsStage, 3) : 0;
    kp.nextReviewAt = uv.nextReviewAt || today;
    kp.lastAt = uv.lastReviewedAt;
    kp.status = computeStatus(kp);
    await db.knowledgePoints.put(kp);
  }
  // 导入薄弱语法
  for (const name of profile.weakGrammar || []) {
    const key = grammarKeyFromAlias(name);
    if (!key) continue;
    const g = grammarPointByKey(key)!;
    const kpId = `grammar:${key}`;
    if (await db.knowledgePoints.get(`${userId}|${kpId}`)) continue;
    const kp = newKnowledgePoint(userId, "grammar", kpId, g.label, g.difficulty, now);
    kp.attempts = 1;
    kp.status = "learning";
    kp.nextReviewAt = today;
    await db.knowledgePoints.put(kp);
  }
}

export async function getSkillState(userId: string, skill: Skill): Promise<SkillState> {
  await ensureLearnerModel(userId);
  const s = await db.skillStates.get(`${userId}|${skill}`);
  if (s) return s;
  const p = await profileOrThrow(userId);
  const init = initSkillState(userId, skill, p.skills[skill]);
  await db.skillStates.put(init);
  return init;
}

/** 能力值跨过 CEFR 整级时，同步到个人画像（六维能力） */
async function syncProfileLevel(userId: string, skill: Skill, ability: number) {
  const p = await getProfile(userId);
  if (!p) return null;
  const lv = diffToLevel(ability);
  if (p.skills[skill] === lv) return null;
  const from = p.skills[skill];
  await saveSkillScores(userId, { ...p.skills, [skill]: lv });
  return { from, to: lv };
}

async function seenFingerprints(userId: string, skill: Skill): Promise<Set<string>> {
  const rows = await db.questionHistory.where("[userId+skill]").equals([userId, skill]).toArray();
  rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return new Set(rows.slice(0, HISTORY_WINDOW).map((r) => r.fingerprint));
}

async function recentPrompts(userId: string, skill: Skill, n = 25): Promise<string[]> {
  const rows = await db.questionHistory.where("[userId+skill]").equals([userId, skill]).toArray();
  rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return rows.slice(0, n).map((r) => r.prompt.slice(0, 120));
}

async function loadVocab(): Promise<VocabLite[]> {
  return (await db.vocabulary.toArray()).map((v) => ({
    id: v.id,
    word: v.word,
    meaningZh: v.meaningZh,
    meaningEn: v.meaningEn,
    example: v.example,
    cefrLevel: v.cefrLevel,
  }));
}

// ---------------------------------------------------------------- 出题

export interface PracticeBatch {
  skill: Skill;
  questions: PracticeQuestion[];
  target: number;
  ability: number;
  levelLabel: string;
  source: "ai" | "local" | "mixed";
  /** 给用户看的中文提示，例如 AI 失败已回退 */
  notice?: string;
  focusLabels: string[];
}

let prefetching: Promise<void> | null = null;
/** 测试用：等待后台预生成完成 */
export function lastPrefetch() {
  return prefetching;
}

export async function startPracticeBatch(
  userId: string,
  skill: Skill,
  opts: { count?: number; mode?: "normal" | "review"; prefetch?: boolean } = {}
): Promise<PracticeBatch> {
  const count = Math.max(3, Math.min(15, opts.count ?? 8));
  const state = await getSkillState(userId, skill);
  const target = targetDifficulty(state);
  const today = todayStr();
  const kps = await db.knowledgePoints.where("[userId+skill]").equals([userId, skill]).toArray();
  const focusKps = pickFocusPoints(kps, today, opts.mode === "review" ? count : Math.ceil(count / 2));
  const seen = await seenFingerprints(userId, skill);
  const vocab = await loadVocab();
  const profile = await profileOrThrow(userId);

  const questions: PracticeQuestion[] = [];
  // 1) 错题原题重做（到期的、最多 2 道）
  for (const kp of focusKps) {
    if (questions.length >= 2) break;
    if (kp.lastWrong && isDue(kp, today)) {
      questions.push({ ...kp.lastWrong, id: `${kp.lastWrong.id}-r${Date.now().toString(36)}`, isRetry: true });
    }
  }

  let source: PracticeBatch["source"] = "local";
  let notice: string | undefined;
  const need = count - questions.length;

  // 2) AI 出题（优先使用预生成缓存）
  if (isAiConfigured() && need > 0) {
    const cacheId = `${userId}|${skill}`;
    const cache = await db.questionCache.get(cacheId);
    let aiQs: PracticeQuestion[] = [];
    if (cache && Date.now() - new Date(cache.createdAt).getTime() < CACHE_TTL_MS && Math.abs(cache.target - target) <= 0.6) {
      aiQs = cache.questions.filter((q) => !seen.has(q.fingerprint));
    }
    if (cache) await db.questionCache.delete(cacheId);
    if (aiQs.length < Math.ceil(need / 2)) {
      const r = await generateAiQuestions(
        {
          skill,
          target,
          count: need,
          levelLabel: diffToSublevel(state.ability),
          focus: focusKps.map((k) => ({ kpId: k.kpId, label: k.label })),
          avoidPrompts: await recentPrompts(userId, skill),
          interests: profile.interests,
        },
        seen
      );
      if (r.error) notice = r.error;
      aiQs = [...aiQs, ...r.questions];
    }
    const uniq = new Set(questions.map((q) => q.fingerprint));
    for (const q of aiQs) {
      if (questions.length >= count) break;
      if (uniq.has(q.fingerprint)) continue;
      uniq.add(q.fingerprint);
      questions.push(q);
    }
    if (aiQs.length) source = questions.length < count ? "mixed" : "ai";
  }

  // 3) 本地题库补齐
  if (questions.length < count) {
    const covered = new Set(questions.map((q) => q.kpId));
    const exclude = new Set([...seen, ...questions.map((q) => q.fingerprint)]);
    const local = generateLocalQuestions({
      skill,
      target,
      count: count - questions.length,
      focus: focusKps.filter((k) => !covered.has(k.kpId)).map((k) => ({ kpId: k.kpId, label: k.label, level: k.level })),
      seen: exclude,
      vocab,
    }).filter((q) => !questions.some((x) => x.fingerprint === q.fingerprint));
    questions.push(...local);
    if (source === "ai" && local.length) source = "mixed";
    if (local.some((q) => q.repeated) && !notice) notice = "本级别的本地题目已基本做完，部分为旧题回顾；配置 AI 后可无限生成新题。";
  }

  if (opts.prefetch !== false && isAiConfigured()) {
    prefetching = prefetchBatch(userId, skill, count).catch(() => undefined);
  }

  return {
    skill,
    questions,
    target,
    ability: state.ability,
    levelLabel: diffToSublevel(state.ability),
    source,
    notice,
    focusLabels: focusKps.map((k) => k.label),
  };
}

/** 后台预生成下一组 AI 题，减少下次等待 */
export async function prefetchBatch(userId: string, skill: Skill, count = 8): Promise<void> {
  if (!isAiConfigured()) return;
  const state = await getSkillState(userId, skill);
  const target = targetDifficulty(state);
  const kps = await db.knowledgePoints.where("[userId+skill]").equals([userId, skill]).toArray();
  const focus = pickFocusPoints(kps, todayStr(), Math.ceil(count / 2));
  const seen = await seenFingerprints(userId, skill);
  const profile = await getProfile(userId);
  const r = await generateAiQuestions(
    {
      skill,
      target,
      count,
      levelLabel: diffToSublevel(state.ability),
      focus: focus.map((k) => ({ kpId: k.kpId, label: k.label })),
      avoidPrompts: await recentPrompts(userId, skill),
      interests: profile?.interests,
    },
    seen
  );
  if (!r.questions.length) return;
  await db.questionCache.put({ id: `${userId}|${skill}`, userId, skill, target, questions: r.questions, createdAt: nowIso() });
}

// ---------------------------------------------------------------- 作答

export interface AnswerResult {
  correct: boolean;
  score: number;
  feedback: string;
  explanationZh: string;
  correctAnswer?: string;
  corrections: { original: string; corrected: string; explanation: string }[];
  gradeSource: "ai" | "local";
  notice?: string;
  ability: number;
  target: number;
  levelLabel: string;
  step: "up" | "down" | "none";
  kp: { kpId: string; label: string; status: KnowledgePoint["status"]; srsStage: number; nextReviewAt: string | null };
  remedial?: PracticeQuestion;
  levelChanged?: { from: CefrLevel; to: CefrLevel } | null;
}

async function upsertKp(
  userId: string,
  q: Pick<PracticeQuestion, "skill" | "kpId" | "kpLabel" | "difficulty"> & Partial<PracticeQuestion>,
  correct: boolean
): Promise<KnowledgePoint> {
  const id = `${userId}|${q.kpId}`;
  const prev = (await db.knowledgePoints.get(id)) || newKnowledgePoint(userId, q.skill, q.kpId, q.kpLabel, q.difficulty);
  const next = updateKnowledgePoint(prev, q, correct, todayStr());
  if (q.kpLabel && prev.label !== q.kpLabel && prev.attempts === 0) next.label = q.kpLabel;
  await db.knowledgePoints.put(next);
  return next;
}

async function syncVocabSrs(userId: string, kpId: string, correct: boolean) {
  if (!kpId.startsWith("vocab:")) return;
  const word = (await db.vocabulary.toArray()).find((w) => vocabKpId(w.word) === kpId);
  if (!word?.id) return;
  const row = await db.userVocabulary.where("[userId+wordId]").equals([userId, word.id]).first();
  const next = nextReviewDate(row?.mastery || 0, correct);
  if (row?.id != null) {
    await db.userVocabulary.update(row.id, {
      mastery: next.mastery,
      stability: next.stability,
      correctCount: (row.correctCount || 0) + (correct ? 1 : 0),
      wrongCount: (row.wrongCount || 0) + (correct ? 0 : 1),
      reviewCount: (row.reviewCount || 0) + 1,
      lastReviewedAt: nowIso(),
      nextReviewAt: next.nextReviewAt,
    });
  } else {
    await db.userVocabulary.add({
      userId,
      wordId: word.id,
      mastery: next.mastery,
      stability: next.stability,
      correctCount: correct ? 1 : 0,
      wrongCount: correct ? 0 : 1,
      reviewCount: 1,
      lastReviewedAt: nowIso(),
      nextReviewAt: next.nextReviewAt,
      favorite: false,
    });
  }
}

export async function submitPracticeAnswer(
  userId: string,
  q: PracticeQuestion,
  answer: { selectedIndex?: number; text?: string }
): Promise<AnswerResult> {
  let correct = false;
  let score = 0;
  let feedback = "";
  let corrections: AnswerResult["corrections"] = [];
  let gradeSource: "ai" | "local" = "local";
  let notice: string | undefined;
  let correctAnswer: string | undefined;

  if (q.kind === "mcq") {
    correct = answer.selectedIndex === q.answerIndex;
    score = correct ? 1 : 0;
    correctAnswer = q.options?.[q.answerIndex ?? -1];
    feedback = correct ? "回答正确！" : `正确答案：${correctAnswer ?? ""}`;
  } else {
    const g = await gradeOpenAnswer(q, answer.text || "");
    correct = g.correct;
    score = g.score;
    feedback = g.feedback;
    corrections = g.corrections;
    gradeSource = g.source;
    notice = g.notice;
    correctAnswer = q.targetText || q.sampleAnswer;
  }

  const kp = await upsertKp(userId, q, correct);
  const prevState = await getSkillState(userId, q.skill);
  const upd = updateSkillState(prevState, q.difficulty, correct);
  await db.skillStates.put(upd.state);
  const levelChanged = await syncProfileLevel(userId, q.skill, upd.state.ability);

  await db.questionHistory.add({
    userId,
    skill: q.skill,
    fingerprint: q.fingerprint,
    kpId: q.kpId,
    prompt: q.prompt,
    correct,
    createdAt: nowIso(),
  });
  await syncVocabSrs(userId, q.kpId, correct);

  if (!correct) {
    // 错题进入「复习」页的错误记录，直到用户复习
    await db.errorRecords.add({
      userId,
      type: q.skill,
      original: (q.kind === "mcq" ? q.options?.[answer.selectedIndex ?? -1] : answer.text) || "（未作答）",
      correction: correctAnswer || "",
      explanation: `${SKILL_LABELS[q.skill]} · ${q.kpLabel}：${q.explanationZh}`.slice(0, 500),
      source: "practice",
      reviewed: false,
      createdAt: nowIso(),
    });
  }

  let remedial: PracticeQuestion | undefined;
  if (upd.needRemedial) {
    const seen = await seenFingerprints(userId, q.skill);
    remedial = generateRemedial(q, await loadVocab(), seen) || undefined;
  }

  return {
    correct,
    score,
    feedback,
    explanationZh: q.explanationZh,
    correctAnswer,
    corrections,
    gradeSource,
    notice,
    ability: upd.state.ability,
    target: targetDifficulty(upd.state),
    levelLabel: diffToSublevel(upd.state.ability),
    step: upd.step,
    kp: { kpId: kp.kpId, label: kp.label, status: kp.status, srsStage: kp.srsStage, nextReviewAt: kp.nextReviewAt },
    remedial,
    levelChanged,
  };
}

/** 其他页面（阅读、听力、单词卡）逐题结果也计入掌握度和能力值 */
export async function recordExternalAnswers(
  userId: string,
  skill: Skill,
  items: { kpId: string; label: string; difficulty: number; correct: boolean; prompt?: string }[]
) {
  if (!items.length) return null;
  let state = await getSkillState(userId, skill);
  for (const it of items) {
    await upsertKp(userId, { skill, kpId: it.kpId, kpLabel: it.label, difficulty: it.difficulty }, it.correct);
    state = updateSkillState(state, it.difficulty, it.correct).state;
  }
  await db.skillStates.put(state);
  return syncProfileLevel(userId, skill, state.ability);
}

/** 整段练习（口语对话）后的能力微调 */
export async function recordSessionRate(userId: string, skill: Skill, rate: number) {
  const state = applySessionRate(await getSkillState(userId, skill), rate);
  await db.skillStates.put(state);
  return syncProfileLevel(userId, skill, state.ability);
}

// ---------------------------------------------------------------- 进度总览

export interface SkillOverview {
  skill: Skill;
  label: string;
  ability: number;
  levelLabel: string;
  progressInLevel: number;
  accuracy: number | null;
  answered: number;
  counts: Record<KnowledgePoint["status"], number>;
  dueCount: number;
  points: {
    kpId: string;
    label: string;
    status: KnowledgePoint["status"];
    accuracy: number | null;
    attempts: number;
    nextReviewAt: string | null;
    srsStage: number;
  }[];
}

export async function getMasteryOverview(userId: string): Promise<SkillOverview[]> {
  await ensureLearnerModel(userId);
  const today = todayStr();
  const all = await db.knowledgePoints.where("userId").equals(userId).toArray();
  const out: SkillOverview[] = [];
  for (const skill of ALL_SKILLS) {
    const st = await getSkillState(userId, skill);
    const kps = all.filter((k) => k.skill === skill);
    const counts = { new: 0, learning: 0, familiar: 0, mastered: 0 } as SkillOverview["counts"];
    for (const k of kps) counts[k.status] += 1;
    const order = { learning: 0, new: 1, familiar: 2, mastered: 3 } as const;
    out.push({
      skill,
      label: SKILL_LABELS[skill],
      ability: st.ability,
      levelLabel: diffToSublevel(st.ability),
      progressInLevel: Math.round((st.ability - Math.floor(st.ability)) * 100),
      accuracy: recentAccuracy(st),
      answered: st.answered,
      counts,
      dueCount: kps.filter((k) => k.status !== "mastered" && isDue(k, today)).length,
      points: kps
        .sort((a, b) => order[a.status] - order[b.status] || a.correct / Math.max(1, a.attempts) - b.correct / Math.max(1, b.attempts))
        .map((k) => ({
          kpId: k.kpId,
          label: k.label,
          status: k.status,
          accuracy: k.attempts ? k.correct / k.attempts : null,
          attempts: k.attempts,
          nextReviewAt: k.nextReviewAt,
          srsStage: k.srsStage,
        })),
    });
  }
  return out;
}

export { levelToDiff, diffToSublevel };

/**
 * Client-side API replacing former Next.js route handlers.
 * Pages call these functions instead of fetch("/api/...").
 */

import {
  AuthError,
  getSessionUser,
  loginUser,
  logoutUser,
  registerUser,
  requireUser,
  setSessionUser,
} from "./auth";
import { getAiSettings, saveAiSettings } from "./ai-settings";
import {
  ensureLearnerModel,
  getMasteryOverview,
  recordExternalAnswers,
  recordSessionRate,
  startPracticeBatch,
  submitPracticeAnswer,
} from "./adaptive/practice";
import { vocabKpId } from "./adaptive/local-bank";
import { requestChat } from "./ai";
import { cefrToDifficulty } from "./cefr";
import { generateListening, generateReading } from "./content";
import { db, nowIso, todayStr } from "./db";
import { generateSpeakingReply } from "./grading";
import { answerPlacement, startPlacement } from "./placement";
import {
  addExtraGroup,
  completeTask,
  deleteUnfinishedTasksForDate,
  ensureDailyPlan,
  ensurePlanForDate,
  getTask,
} from "./plan";
import {
  ensureSeeded,
  getProfile,
  recordStudyActivity,
  updateProfileSettings,
} from "./profile";
import { nextReviewDate } from "./srs";
import type {
  CefrLevel,
  PracticeQuestion,
  Skill,
  SpeakingCorrection,
  SpeakingTurn,
} from "./types";

export { getAiSettings, saveAiSettings };

function ok<T>(data: T): T {
  return data;
}

function fail(err: unknown): never {
  if (err instanceof AuthError) throw err;
  if (err instanceof Error) throw err;
  throw new Error("操作失败");
}

export async function apiRegister(body: {
  email: string;
  password: string;
  displayName: string;
}) {
  try {
    await ensureSeeded();
    const user = await registerUser(body.email, body.password, body.displayName);
    return ok({ user });
  } catch (err) {
    return fail(err);
  }
}

export async function apiLogin(body: { email: string; password: string }) {
  try {
    await ensureSeeded();
    const user = await loginUser(body.email, body.password);
    return ok({ user });
  } catch (err) {
    return fail(err);
  }
}

export async function apiLogout() {
  logoutUser();
  return ok({ ok: true });
}

export async function apiMe() {
  await ensureSeeded();
  const user = getSessionUser();
  if (!user) return ok({ user: null, profile: null });
  const profile = await getProfile(user.id);
  if (profile?.placementCompleted) {
    await ensureDailyPlan(user.id);
  }
  return ok({ user, profile });
}

export async function apiStartPlacement() {
  try {
    await ensureSeeded();
    const user = requireUser();
    return ok(await startPlacement(user.id));
  } catch (err) {
    return fail(err);
  }
}

export async function apiAnswerPlacement(body: {
  sessionId: string;
  questionId: string;
  selectedIndex?: number;
  text?: string;
}) {
  try {
    const user = requireUser();
    const result = await answerPlacement(user.id, body.sessionId, body.questionId, {
      selectedIndex: body.selectedIndex,
      text: body.text,
    });
    if (result.done) {
      // 重新测评后，能力值按新的测评结果重新初始化（知识点掌握记录保留）
      await db.skillStates.where("userId").equals(user.id).delete();
      await ensureDailyPlan(user.id);
    }
    return ok(result);
  } catch (err) {
    return fail(err);
  }
}

export async function apiGetPlan(date?: string) {
  try {
    const user = requireUser();
    const d = date || todayStr();
    const profile = await getProfile(user.id);
    if (!profile?.placementCompleted) {
      return ok({ tasks: [], profile, needsPlacement: true });
    }
    const tasks = await ensureDailyPlan(user.id, d);
    return ok({ tasks, profile, date: d, needsPlacement: false });
  } catch (err) {
    return fail(err);
  }
}

export async function apiCreatePlan(date?: string) {
  try {
    const user = requireUser();
    const d = date || todayStr();
    const tasks = await ensurePlanForDate(user.id, d);
    return ok({ tasks, date: d });
  } catch (err) {
    return fail(err);
  }
}

export async function apiGetProfile() {
  try {
    const user = requireUser();
    const profile = await getProfile(user.id);
    return ok({ profile });
  } catch (err) {
    return fail(err);
  }
}

export async function apiPatchProfile(body: {
  interests?: string[];
  dailyMinutes?: 15 | 30 | 60;
  displayName?: string;
}) {
  try {
    const user = requireUser();
    await updateProfileSettings(user.id, body);
    if (body.dailyMinutes) {
      await deleteUnfinishedTasksForDate(user.id, todayStr());
      await ensureDailyPlan(user.id);
    }
    if (body.displayName) {
      const session = requireUser();
      setSessionUser({
        ...session,
        displayName: body.displayName,
      });
    }
    const profile = await getProfile(user.id);
    return ok({ profile });
  } catch (err) {
    return fail(err);
  }
}

export async function apiCompleteTask(taskId: string) {
  try {
    const user = requireUser();
    await completeTask(user.id, taskId);
    return ok({ ok: true });
  } catch (err) {
    return fail(err);
  }
}

export async function apiCreateReading(body: {
  topic?: string;
  level?: string;
  taskId?: string;
}) {
  try {
    const user = requireUser();
    const profile = await getProfile(user.id);
    if (!profile) throw new Error("用户不存在");
    const topic = body.topic || profile.interests[0] || "生活";
    const level = (body.level || profile.skills.reading) as CefrLevel;
    const recent = (await db.readingMaterials.where("userId").equals(user.id).toArray())
      .slice(-10)
      .map((m) => m.title);
    const { material, source, notice } = await generateReading(level, topic, recent);
    const id = await db.readingMaterials.add({
      userId: user.id,
      title: material.title,
      content: material.content,
      translation: material.translation,
      sentences: material.sentences || [],
      keyVocab: material.keyVocab || [],
      phrases: material.phrases || [],
      grammarNotes: material.grammarNotes || [],
      questions: material.questions || [],
      level: material.level,
      topic: material.topic,
      createdAt: nowIso(),
    });
    return ok({ id, ...material, source, notice, taskId: body.taskId });
  } catch (err) {
    return fail(err);
  }
}

export async function apiSubmitReading(body: {
  materialId: number;
  answers: number[];
  taskId?: string;
  durationSec?: number;
}) {
  try {
    const user = requireUser();
    const row = await db.readingMaterials.get(body.materialId);
    if (!row || row.userId !== user.id) throw new Error("材料不存在");
    const questions = row.questions || [];
    let correct = 0;
    questions.forEach((q, i) => {
      if (body.answers[i] === q.answer) correct += 1;
    });
    const rate = questions.length ? correct / questions.length : 0;
    await recordStudyActivity(
      user.id,
      "reading",
      { materialId: body.materialId, correct, total: questions.length },
      rate,
      body.durationSec || 0
    );
    await recordExternalAnswers(
      user.id,
      "reading",
      questions.map((q, i) => ({
        kpId: "reading:passage",
        label: "阅读·篇章理解",
        difficulty: cefrToDifficulty(row.level) + 0.5,
        correct: body.answers[i] === q.answer,
        prompt: q.q,
      }))
    );

    for (const v of row.keyVocab || []) {
      let word = await db.vocabulary
        .filter((w) => w.word.toLowerCase() === v.word.toLowerCase())
        .first();
      if (!word) {
        const newId = await db.vocabulary.add({
          word: v.word.toLowerCase(),
          phonetic: "",
          meaningZh: v.meaning,
          meaningEn: v.meaning,
          example: "",
          collocations: "",
          cefrLevel: "A2",
          topic: "生活",
        });
        word = await db.vocabulary.get(newId);
      }
      if (word?.id != null) {
        const existing = await db.userVocabulary
          .where("[userId+wordId]")
          .equals([user.id, word.id])
          .first();
        if (!existing) {
          await db.userVocabulary.add({
            userId: user.id,
            wordId: word.id,
            mastery: 0,
            stability: 0,
            correctCount: 0,
            wrongCount: 0,
            reviewCount: 0,
            lastReviewedAt: null,
            nextReviewAt: todayStr(),
            favorite: false,
          });
        }
      }
    }

    if (body.taskId) {
      const task = await getTask(user.id, body.taskId);
      if (task) await completeTask(user.id, body.taskId);
    }
    return ok({ correct, total: questions.length, rate });
  } catch (err) {
    return fail(err);
  }
}

export async function apiCreateListening(body: {
  level?: string;
  taskId?: string;
}) {
  try {
    const user = requireUser();
    const profile = await getProfile(user.id);
    if (!profile) throw new Error("用户不存在");
    const level = (body.level || profile.skills.listening) as CefrLevel;
    const recent = (await db.listeningMaterials.where("userId").equals(user.id).toArray())
      .slice(-10)
      .map((m) => m.title);
    const { material, source, notice } = await generateListening(level, recent);
    const id = await db.listeningMaterials.add({
      userId: user.id,
      title: material.title,
      script: material.script,
      translation: material.translation,
      keyVocab: material.keyVocab || [],
      questions: material.questions || [],
      level: material.level,
      createdAt: nowIso(),
    });
    return ok({ id, ...material, source, notice, taskId: body.taskId });
  } catch (err) {
    return fail(err);
  }
}

export async function apiSubmitListening(body: {
  materialId: number;
  answers: number[];
  taskId?: string;
  durationSec?: number;
}) {
  try {
    const user = requireUser();
    const row = await db.listeningMaterials.get(body.materialId);
    if (!row || row.userId !== user.id) throw new Error("材料不存在");
    const questions = row.questions || [];
    let correct = 0;
    questions.forEach((q, i) => {
      if (body.answers[i] === q.answer) correct += 1;
    });
    const rate = questions.length ? correct / questions.length : 0;
    await recordStudyActivity(
      user.id,
      "listening",
      { materialId: body.materialId, correct, total: questions.length },
      rate,
      body.durationSec || 0
    );
    await recordExternalAnswers(
      user.id,
      "listening",
      questions.map((q, i) => ({
        kpId: "listening:passage",
        label: "听力·短文理解",
        difficulty: cefrToDifficulty(row.level) + 0.5,
        correct: body.answers[i] === q.answer,
        prompt: q.q,
      }))
    );
    if (body.taskId) {
      const task = await getTask(user.id, body.taskId);
      if (task) await completeTask(user.id, body.taskId);
    }
    return ok({ correct, total: questions.length, rate });
  } catch (err) {
    return fail(err);
  }
}

function mapVocabRow(
  v: {
    id?: number;
    word: string;
    phonetic: string;
    meaningZh: string;
    meaningEn: string;
    example: string;
    collocations: string;
    cefrLevel: string;
    topic: string;
  },
  uv?: {
    mastery?: number;
    favorite?: boolean;
    nextReviewAt?: string | null;
    id?: number;
  }
) {
  return {
    id: v.id!,
    word: v.word,
    phonetic: v.phonetic,
    meaning_zh: v.meaningZh,
    meaning_en: v.meaningEn,
    example: v.example,
    collocations: v.collocations,
    cefr_level: v.cefrLevel,
    topic: v.topic,
    mastery: uv?.mastery,
    favorite: uv?.favorite ? 1 : 0,
    next_review_at: uv?.nextReviewAt,
    uv_id: uv?.id,
  };
}

export async function apiGetVocab(mode = "learn") {
  try {
    const user = requireUser();
    const profile = await getProfile(user.id);
    if (!profile) throw new Error("用户不存在");
    await ensureSeeded();

    if (mode === "due") {
      const today = todayStr();
      const uvs = await db.userVocabulary.where("userId").equals(user.id).toArray();
      const due = uvs
        .filter((uv) => !uv.nextReviewAt || uv.nextReviewAt <= today)
        .sort((a, b) =>
          (a.nextReviewAt || "").localeCompare(b.nextReviewAt || "")
        )
        .slice(0, 20);
      const words = [];
      for (const uv of due) {
        const v = await db.vocabulary.get(uv.wordId);
        if (v) words.push(mapVocabRow(v, uv));
      }
      return ok({ words });
    }

    const level = profile.skills.vocabulary as CefrLevel;
    const diff = cefrToDifficulty(level);
    const order = ["A1", "A2", "B1", "B2", "C1", "C2"];
    const allowed = new Set(order.slice(0, Math.min(6, diff + 1)));
    const all = await db.vocabulary
      .filter((v) => allowed.has(v.cefrLevel))
      .toArray();
    const uvs = await db.userVocabulary.where("userId").equals(user.id).toArray();
    const uvMap = new Map(uvs.map((u) => [u.wordId, u]));
    const sorted = all.sort((a, b) => {
      const aHas = uvMap.has(a.id!);
      const bHas = uvMap.has(b.id!);
      if (aHas !== bHas) return aHas ? 1 : -1;
      return (a.id || 0) - (b.id || 0);
    });
    const words = sorted.slice(0, 12).map((v) => mapVocabRow(v, uvMap.get(v.id!)));
    return ok({ words, level });
  } catch (err) {
    return fail(err);
  }
}

async function upsertUserVocabReview(
  userId: string,
  wordId: number,
  remembered: boolean
) {
  const row = await db.userVocabulary
    .where("[userId+wordId]")
    .equals([userId, wordId])
    .first();
  const next = nextReviewDate(row?.mastery || 0, remembered);
  if (row?.id != null) {
    await db.userVocabulary.update(row.id, {
      mastery: next.mastery,
      stability: next.stability,
      correctCount: (row.correctCount || 0) + (remembered ? 1 : 0),
      wrongCount: (row.wrongCount || 0) + (remembered ? 0 : 1),
      reviewCount: (row.reviewCount || 0) + 1,
      lastReviewedAt: nowIso(),
      nextReviewAt: next.nextReviewAt,
    });
  } else {
    await db.userVocabulary.add({
      userId,
      wordId,
      mastery: next.mastery,
      stability: next.stability,
      correctCount: remembered ? 1 : 0,
      wrongCount: remembered ? 0 : 1,
      reviewCount: 1,
      lastReviewedAt: nowIso(),
      nextReviewAt: next.nextReviewAt,
      favorite: false,
    });
  }
  return next;
}

export async function apiVocabAction(body: {
  wordId: number;
  action: "add" | "favorite" | "review";
  remembered?: boolean;
  taskId?: string;
}) {
  try {
    const user = requireUser();
    if (body.action === "add" || body.action === "favorite") {
      const existing = await db.userVocabulary
        .where("[userId+wordId]")
        .equals([user.id, body.wordId])
        .first();
      if (existing?.id != null) {
        if (body.action === "favorite") {
          await db.userVocabulary.update(existing.id, { favorite: true });
        }
      } else {
        await db.userVocabulary.add({
          userId: user.id,
          wordId: body.wordId,
          mastery: 0,
          stability: 0,
          correctCount: 0,
          wrongCount: 0,
          reviewCount: 0,
          lastReviewedAt: null,
          nextReviewAt: todayStr(),
          favorite: body.action === "favorite",
        });
      }
      return ok({ ok: true });
    }

    const next = await upsertUserVocabReview(
      user.id,
      body.wordId,
      Boolean(body.remembered)
    );
    return ok({ ok: true, ...next });
  } catch (err) {
    return fail(err);
  }
}

export async function apiVocabFinish(body: {
  results: { wordId: number; remembered: boolean }[];
  taskId?: string;
  durationSec?: number;
}) {
  try {
    const user = requireUser();
    let correct = 0;
    for (const r of body.results) {
      if (r.remembered) correct += 1;
      await upsertUserVocabReview(user.id, r.wordId, r.remembered);
    }
    const rate = body.results.length ? correct / body.results.length : 0;
    await recordStudyActivity(
      user.id,
      "vocabulary",
      { correct, total: body.results.length },
      rate,
      body.durationSec || 0
    );
    await recordVocabKps(user.id, body.results);
    if (body.taskId) {
      const task = await getTask(user.id, body.taskId);
      if (task) await completeTask(user.id, body.taskId);
    }
    return ok({ correct, total: body.results.length, rate });
  } catch (err) {
    return fail(err);
  }
}

export async function apiGetReview() {
  try {
    const user = requireUser();
    const today = todayStr();
    const uvs = await db.userVocabulary.where("userId").equals(user.id).toArray();
    const due = uvs
      .filter((uv) => !uv.nextReviewAt || uv.nextReviewAt <= today)
      .sort((a, b) =>
        (a.nextReviewAt || "").localeCompare(b.nextReviewAt || "")
      )
      .slice(0, 15);
    const words = [];
    for (const uv of due) {
      const v = await db.vocabulary.get(uv.wordId);
      if (v) {
        words.push({
          word_id: v.id!,
          word: v.word,
          phonetic: v.phonetic,
          meaning_zh: v.meaningZh,
          example: v.example,
          mastery: uv.mastery,
          next_review_at: uv.nextReviewAt,
        });
      }
    }
    const errors = (
      await db.errorRecords.where("userId").equals(user.id).toArray()
    )
      .filter((e) => !e.reviewed)
      .sort((a, b) => (b.id || 0) - (a.id || 0))
      .slice(0, 10)
      .map((e) => ({
        id: e.id!,
        type: e.type,
        original: e.original,
        correction: e.correction,
        explanation: e.explanation,
        created_at: e.createdAt,
      }));
    const overview = await getMasteryOverview(user.id);
    const dueKnowledge = overview
      .filter((o) => o.dueCount > 0)
      .map((o) => ({ skill: o.skill, label: o.label, count: o.dueCount }))
      .sort((a, b) => b.count - a.count);
    return ok({ words, errors, dueKnowledge });
  } catch (err) {
    return fail(err);
  }
}

export async function apiSubmitReview(body: {
  wordResults?: { wordId: number; remembered: boolean }[];
  errorIds?: number[];
  taskId?: string;
}) {
  try {
    const user = requireUser();
    const wordResults = body.wordResults || [];
    const errorIds = body.errorIds || [];
    let correct = 0;
    for (const r of wordResults) {
      if (r.remembered) correct += 1;
      await upsertUserVocabReview(user.id, r.wordId, r.remembered);
    }
    for (const id of errorIds) {
      await db.errorRecords.update(id, { reviewed: true });
    }
    await recordVocabKps(user.id, wordResults);
    const total = wordResults.length || 1;
    await recordStudyActivity(
      user.id,
      "review",
      {
        correct,
        total: wordResults.length,
        errorsReviewed: errorIds.length,
      },
      correct / total,
      0
    );
    if (body.taskId) {
      const task = await getTask(user.id, body.taskId);
      if (task) await completeTask(user.id, body.taskId);
    }
    return ok({ ok: true, correct, total: wordResults.length });
  } catch (err) {
    return fail(err);
  }
}

export async function apiSpeakingTurn(body: {
  scenario?: string;
  sessionId?: number;
  message: string;
  history?: { role: "user" | "assistant"; text: string }[];
}) {
  try {
    const user = requireUser();
    const profile = await getProfile(user.id);
    if (!profile) throw new Error("用户不存在");
    const scenario = body.scenario || "日常聊天";
    const history = body.history || [];
    const { reply, corrections, source } = await generateSpeakingReply(
      scenario,
      profile.skills.speaking,
      history,
      body.message
    );

    const turns: SpeakingTurn[] = [
      ...history,
      { role: "user", text: body.message, corrections },
      { role: "assistant", text: reply },
    ];

    let sessionId = body.sessionId;
    if (!sessionId) {
      sessionId = await db.speakingSessions.add({
        userId: user.id,
        scenario,
        transcript: turns,
        corrections,
        scores: {},
        createdAt: nowIso(),
      });
    } else {
      const existing = await db.speakingSessions.get(sessionId);
      const allCorr: SpeakingCorrection[] = [
        ...(existing?.corrections || []),
        ...corrections,
      ];
      await db.speakingSessions.update(sessionId, {
        transcript: turns,
        corrections: allCorr,
      });
    }

    for (const c of corrections) {
      await db.errorRecords.add({
        userId: user.id,
        type: "speaking",
        original: c.original,
        correction: c.corrected,
        explanation: c.explanation,
        source: "speaking",
        reviewed: false,
        createdAt: nowIso(),
      });
    }

    return ok({ sessionId, reply, corrections, source, turns });
  } catch (err) {
    return fail(err);
  }
}

export async function apiSpeakingFinish(body: {
  sessionId: number;
  taskId?: string;
  durationSec?: number;
}) {
  try {
    const user = requireUser();
    const row = await db.speakingSessions.get(body.sessionId);
    if (!row || row.userId !== user.id) throw new Error("会话不存在");
    const turns = row.transcript || [];
    const corrections = row.corrections || [];
    const userTurns = turns.filter((t) => t.role === "user").length;
    const rate =
      userTurns === 0
        ? 0.5
        : Math.max(0.2, 1 - corrections.length / Math.max(1, userTurns * 2));

    const scores = {
      fluency: Math.round(rate * 80 + 10),
      grammar: Math.round((1 - Math.min(1, corrections.length / 5)) * 100),
      vocabulary: 70,
      completeness: Math.min(100, userTurns * 20),
      pronunciation: 75,
    };

    await db.speakingSessions.update(body.sessionId, { scores });
    await recordStudyActivity(
      user.id,
      "speaking",
      { sessionId: body.sessionId, scores },
      rate,
      body.durationSec || 0
    );
    await recordSessionRate(user.id, "speaking", rate);
    if (body.taskId) {
      const task = await getTask(user.id, body.taskId);
      if (task) await completeTask(user.id, body.taskId);
    }
    return ok({ scores, rate });
  } catch (err) {
    return fail(err);
  }
}

// ------------------------------------------------------------ 自适应练习

async function recordVocabKps(
  userId: string,
  results: { wordId: number; remembered: boolean }[]
) {
  const items = [];
  for (const r of results) {
    const w = await db.vocabulary.get(r.wordId);
    if (!w) continue;
    items.push({
      kpId: vocabKpId(w.word),
      label: w.word,
      difficulty: cefrToDifficulty(w.cefrLevel) + 0.3,
      correct: r.remembered,
    });
  }
  await recordExternalAnswers(userId, "vocabulary", items);
}

const SKILLS: Skill[] = ["vocabulary", "grammar", "reading", "listening", "writing", "speaking"];

function asSkill(s: string | null | undefined): Skill {
  if (s && (SKILLS as string[]).includes(s)) return s as Skill;
  throw new Error("未知的练习类型");
}

export async function apiStartPractice(body: {
  skill: string;
  count?: number;
  mode?: "normal" | "review";
}) {
  try {
    const user = requireUser();
    await ensureSeeded();
    return ok(
      await startPracticeBatch(user.id, asSkill(body.skill), {
        count: body.count,
        mode: body.mode,
      })
    );
  } catch (err) {
    return fail(err);
  }
}

export async function apiAnswerPractice(body: {
  question: PracticeQuestion;
  selectedIndex?: number;
  text?: string;
}) {
  try {
    const user = requireUser();
    return ok(
      await submitPracticeAnswer(user.id, body.question, {
        selectedIndex: body.selectedIndex,
        text: body.text,
      })
    );
  } catch (err) {
    return fail(err);
  }
}

export async function apiFinishPractice(body: {
  skill: string;
  correct: number;
  total: number;
  durationSec?: number;
  taskId?: string;
}) {
  try {
    const user = requireUser();
    const skill = asSkill(body.skill);
    const rate = body.total ? body.correct / body.total : 0;
    await recordStudyActivity(
      user.id,
      `practice:${skill}`,
      { correct: body.correct, total: body.total },
      rate,
      body.durationSec || 0
    );
    if (body.taskId) {
      const task = await getTask(user.id, body.taskId);
      if (task) await completeTask(user.id, body.taskId);
    }
    const profile = await getProfile(user.id);
    return ok({ rate, profile });
  } catch (err) {
    return fail(err);
  }
}

export async function apiGetMastery() {
  try {
    const user = requireUser();
    await ensureLearnerModel(user.id);
    return ok({ skills: await getMasteryOverview(user.id) });
  } catch (err) {
    return fail(err);
  }
}

export async function apiAddExtraGroup() {
  try {
    const user = requireUser();
    const profile = await getProfile(user.id);
    if (!profile?.placementCompleted) throw new Error("请先完成分级测评");
    await addExtraGroup(user.id);
    const tasks = await ensureDailyPlan(user.id);
    return ok({ tasks });
  } catch (err) {
    return fail(err);
  }
}

/** 「我的」页面：测试 AI 连接（不会输出 Key） */
export async function apiTestAi() {
  const r = await requestChat(
    [
      { role: "system", content: "Reply with the single word OK." },
      { role: "user", content: "ping" },
    ],
    { timeoutMs: 15000, temperature: 0 }
  );
  return r.ok
    ? { ok: true, message: "连接成功，之后会优先用 AI 出题和批改。" }
    : { ok: false, message: r.error };
}

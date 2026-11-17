/**
 * 自适应学习引擎（纯函数，不依赖 IndexedDB，便于单元测试）。
 *
 * - 能力估计：类 Elo / Rasch 模型，ability 与题目 difficulty 同一刻度（1.0–6.99，对应 A1–C2）。
 * - 目标正确率约 70–85%：目标难度 = ability - 0.745（理论正确率 ≈ 78%），
 *   再按最近正确率微调 offset。
 * - 知识点掌握度：结合连续答对次数和间隔复习（SRS 0/1/3/7/14/30 天）。
 */

import type { CefrLevel, MasteryStatus, PracticeQuestion, Skill } from "../types";

export const CEFR_ORDER: CefrLevel[] = ["A1", "A2", "B1", "B2", "C1", "C2"];
export const SRS_STAGES = [0, 1, 3, 7, 14, 30];
export const MIN_DIFF = 1;
export const MAX_DIFF = 6.99;
/** 逻辑斯蒂斜率：能力比题目高 1 级时，预期正确率约 85% */
export const SLOPE = 1.7;
export const TARGET_ACCURACY = 0.78;
export const ACC_LOW = 0.7;
export const ACC_HIGH = 0.85;
const RECENT_WINDOW = 12;

export function clampDiff(d: number): number {
  if (!Number.isFinite(d)) return MIN_DIFF;
  return Math.max(MIN_DIFF, Math.min(MAX_DIFF, d));
}

export function levelToDiff(level: CefrLevel): number {
  return CEFR_ORDER.indexOf(level) + 1;
}

/** 难度数值 → CEFR（取整数部分） */
export function diffToLevel(d: number): CefrLevel {
  const idx = Math.max(0, Math.min(5, Math.floor(clampDiff(d)) - 1));
  return CEFR_ORDER[idx];
}

/** 难度数值 → CEFR 子级标签，如「B1 中」 */
export function diffToSublevel(d: number): string {
  const c = clampDiff(d);
  const frac = c - Math.floor(c);
  const sub = frac < 0.34 ? "低" : frac < 0.67 ? "中" : "高";
  return `${diffToLevel(c)} ${sub}`;
}

export function expectedCorrect(ability: number, difficulty: number): number {
  return 1 / (1 + Math.exp(-(ability - difficulty) * SLOPE));
}

// ---------------------------------------------------------------- 能力状态

export interface SkillState {
  id: string; // `${userId}|${skill}`
  userId: string;
  skill: Skill;
  ability: number;
  /** 难度微调量，用来把实际正确率拉回 70–85% */
  offset: number;
  recent: number[];
  streakRight: number;
  streakWrong: number;
  answered: number;
  updatedAt: string;
}

export function initSkillState(
  userId: string,
  skill: Skill,
  level: CefrLevel,
  now = new Date().toISOString()
): SkillState {
  return {
    id: `${userId}|${skill}`,
    userId,
    skill,
    ability: levelToDiff(level) + 0.5,
    offset: 0,
    recent: [],
    streakRight: 0,
    streakWrong: 0,
    answered: 0,
    updatedAt: now,
  };
}

export function recentAccuracy(state: Pick<SkillState, "recent">): number | null {
  if (!state.recent.length) return null;
  return state.recent.reduce((a, b) => a + b, 0) / state.recent.length;
}

export interface SkillUpdate {
  state: SkillState;
  /** 本题后难度方向：up = 连续答对提升，down = 连续答错下调 */
  step: "up" | "down" | "none";
  /** 连续答错，需要插入讲解 + 同类基础题 */
  needRemedial: boolean;
}

export function updateSkillState(
  prev: SkillState,
  difficulty: number,
  correct: boolean,
  now = new Date().toISOString()
): SkillUpdate {
  const s: SkillState = { ...prev, recent: [...prev.recent] };
  const r = correct ? 1 : 0;
  const k = s.answered < 20 ? 0.35 : 0.2;
  s.ability = s.ability + k * (r - expectedCorrect(s.ability, difficulty));
  s.recent.push(r);
  if (s.recent.length > RECENT_WINDOW) s.recent.splice(0, s.recent.length - RECENT_WINDOW);
  s.answered += 1;
  let step: SkillUpdate["step"] = "none";
  let needRemedial = false;
  if (correct) {
    s.streakRight += 1;
    s.streakWrong = 0;
    if (s.streakRight % 3 === 0) {
      s.ability += 0.1;
      step = "up";
    }
  } else {
    s.streakWrong += 1;
    s.streakRight = 0;
    if (s.streakWrong >= 2) {
      s.ability -= 0.1;
      step = "down";
      needRemedial = true;
    }
  }
  // 按最近正确率微调 offset（至少 5 题后才生效）
  const acc = recentAccuracy(s);
  if (acc != null && s.recent.length >= 5) {
    if (acc > ACC_HIGH) s.offset = Math.min(1, s.offset + 0.1);
    else if (acc < ACC_LOW) s.offset = Math.max(-1, s.offset - 0.1);
    else s.offset = s.offset * 0.9;
  }
  s.ability = clampDiff(s.ability);
  s.updatedAt = now;
  return { state: s, step, needRemedial };
}

/** 下一题的目标难度 */
export function targetDifficulty(state: Pick<SkillState, "ability" | "offset">): number {
  const base = state.ability - Math.log(TARGET_ACCURACY / (1 - TARGET_ACCURACY)) / SLOPE;
  return clampDiff(base + state.offset);
}

/** 整段学习（无逐题数据，如口语对话）后的能力微调 */
export function applySessionRate(prev: SkillState, rate: number, now = new Date().toISOString()): SkillState {
  const s = { ...prev, recent: [...prev.recent] };
  s.ability = clampDiff(s.ability + (Math.max(0, Math.min(1, rate)) - TARGET_ACCURACY) * 0.6);
  s.updatedAt = now;
  return s;
}

// ---------------------------------------------------------------- 知识点

export interface KnowledgePoint {
  id: string; // `${userId}|${kpId}`
  userId: string;
  skill: Skill;
  kpId: string;
  label: string;
  /** 该知识点当前练习难度 */
  level: number;
  attempts: number;
  correct: number;
  streak: number;
  lastAt: string | null;
  srsStage: number;
  nextReviewAt: string | null;
  status: MasteryStatus;
  lastWrong: PracticeQuestion | null;
  createdAt: string;
}

export function newKnowledgePoint(
  userId: string,
  skill: Skill,
  kpId: string,
  label: string,
  level: number,
  now = new Date().toISOString()
): KnowledgePoint {
  return {
    id: `${userId}|${kpId}`,
    userId,
    skill,
    kpId,
    label,
    level: clampDiff(level),
    attempts: 0,
    correct: 0,
    streak: 0,
    lastAt: null,
    srsStage: 0,
    nextReviewAt: null,
    status: "new",
    lastWrong: null,
    createdAt: now,
  };
}

export function addDaysStr(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * 完全掌握：间隔复习至少通过到第 4 阶（跨越 0/1/3/7 天的复习），
 * 且当前难度下连续答对 ≥3 次、总体正确率 ≥75%。
 */
export function computeStatus(kp: Pick<KnowledgePoint, "attempts" | "correct" | "streak" | "srsStage">): MasteryStatus {
  if (kp.attempts === 0) return "new";
  const acc = kp.correct / kp.attempts;
  if (kp.srsStage >= 4 && kp.streak >= 3 && acc >= 0.75) return "mastered";
  if (kp.srsStage >= 2 && kp.streak >= 2) return "familiar";
  return "learning";
}

export function isDue(kp: Pick<KnowledgePoint, "nextReviewAt">, today: string): boolean {
  return !kp.nextReviewAt || kp.nextReviewAt <= today;
}

export function updateKnowledgePoint(
  prev: KnowledgePoint,
  question: Pick<PracticeQuestion, "difficulty"> & Partial<PracticeQuestion>,
  correct: boolean,
  today: string,
  now = new Date().toISOString()
): KnowledgePoint {
  const kp: KnowledgePoint = { ...prev };
  const due = isDue(prev, today);
  kp.attempts += 1;
  kp.lastAt = now;
  if (correct) {
    kp.correct += 1;
    kp.streak += 1;
    if (kp.streak >= 2) kp.level = clampDiff(Math.max(kp.level, question.difficulty) + 0.3);
    // 只有到期时答对才推进间隔复习阶段，避免同一天刷题直接“完全掌握”
    if (due) {
      kp.srsStage = Math.min(5, kp.srsStage + 1);
      kp.nextReviewAt = addDaysStr(today, SRS_STAGES[kp.srsStage]);
    }
    if (kp.streak >= 2) kp.lastWrong = null;
  } else {
    kp.streak = 0;
    kp.srsStage = Math.max(0, kp.srsStage - 1);
    kp.nextReviewAt = today;
    kp.level = clampDiff(Math.min(kp.level, question.difficulty) - 0.3);
    if (question.prompt) {
      kp.lastWrong = { ...(question as PracticeQuestion), isRetry: true };
    }
  }
  kp.status = computeStatus(kp);
  return kp;
}

/**
 * 选择需要重点练习的知识点：
 * 到期且有错题 > 到期未掌握 > 正确率低的学习中 > 到期的已掌握（维持复习）。
 */
export function pickFocusPoints(kps: KnowledgePoint[], today: string, n: number): KnowledgePoint[] {
  const score = (kp: KnowledgePoint) => {
    const due = isDue(kp, today);
    const acc = kp.attempts ? kp.correct / kp.attempts : 0.5;
    if (kp.status === "mastered") return due ? 10 : -1;
    let s = 0;
    if (due) s += 50;
    if (kp.lastWrong) s += 30;
    s += (1 - acc) * 20;
    if (kp.status === "learning") s += 10;
    if (kp.status === "new") s += 5;
    return s;
  };
  return kps
    .map((kp) => ({ kp, s: score(kp) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || (a.kp.lastAt || "").localeCompare(b.kp.lastAt || ""))
    .slice(0, n)
    .map((x) => x.kp);
}

/** 从候选题中挑出最接近目标难度的一题 */
export function pickClosest<T extends { difficulty: number }>(pool: T[], target: number): number {
  let best = -1;
  let bestD = Infinity;
  pool.forEach((q, i) => {
    const d = Math.abs(q.difficulty - target);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

// ---------------------------------------------------------------- 题目指纹

export function normalizeText(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, " ").trim();
}

/** FNV-1a 32 位哈希 */
export function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export function questionFingerprint(q: Pick<PracticeQuestion, "skill" | "prompt"> & Partial<PracticeQuestion>): string {
  const answer =
    q.options && q.answerIndex != null ? q.options[q.answerIndex] : q.targetText || q.sampleAnswer || "";
  return fnv1a(
    [q.skill, normalizeText(q.passage || q.audioText || ""), normalizeText(q.prompt), normalizeText(answer || "")].join("|")
  );
}

// ---------------------------------------------------------------- 每日计划权重

export interface SkillSummary {
  skill: Skill;
  ability: number;
  dueCount: number;
  weakCount: number;
  accuracy: number | null;
}

/** 薄弱度权重：能力越低、到期/未掌握越多、正确率越低，权重越高 */
export function skillWeights(summaries: SkillSummary[]): Record<Skill, number> {
  const maxAbility = Math.max(...summaries.map((s) => s.ability));
  const out = {} as Record<Skill, number>;
  for (const s of summaries) {
    let w = 1;
    w += (maxAbility - s.ability) * 0.8;
    w += Math.min(1, s.dueCount / 10) * 0.6;
    w += Math.min(1, s.weakCount / 10) * 0.4;
    if (s.accuracy != null && s.accuracy < ACC_LOW) w += 0.4;
    out[s.skill] = Math.round(w * 100) / 100;
  }
  return out;
}

/** 按权重把分钟数分配给前 n 个技能 */
export function allocateMinutes(
  weights: Record<Skill, number>,
  totalMinutes: number,
  n: number
): { skill: Skill; minutes: number }[] {
  const top = (Object.entries(weights) as [Skill, number][])
    .sort((a, b) => b[1] - a[1])
    .slice(0, n);
  const sum = top.reduce((a, [, w]) => a + w, 0) || 1;
  return top.map(([skill, w]) => ({ skill, minutes: Math.max(3, Math.round((totalMinutes * w) / sum)) }));
}

/** 确定性伪随机数（mulberry32），本地题库组合时使用 */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

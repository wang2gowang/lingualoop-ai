/**
 * AI 实时出题：按「当前水平 + 薄弱/未掌握知识点 + 目标难度」生成新题，
 * 用 zod 严格校验每道题，不合格的题直接丢弃，不够的由本地题库补齐。
 */

import { z } from "zod";
import { chatJsonStrict, isAiConfigured } from "../ai";
import type { PracticeQuestion, Skill } from "../types";
import { clampDiff, diffToSublevel, questionFingerprint } from "./engine";
import { slug } from "./local-bank";

const str = (min: number, max: number) => z.string().trim().min(min).max(max);

const mcqFields = {
  kpId: str(2, 80),
  kpLabel: str(1, 40),
  difficulty: z.number().min(1).max(7),
  prompt: str(3, 500),
  options: z.array(str(1, 200)).min(3).max(4),
  answerIndex: z.number().int().min(0).max(3),
  explanationZh: str(2, 400),
};

function uniqueOptions(o: { options: string[]; answerIndex: number }) {
  const norm = o.options.map((x) => x.toLowerCase().trim());
  return o.answerIndex < o.options.length && new Set(norm).size === norm.length;
}

export const AiMcqSchema = z.object(mcqFields).refine(uniqueOptions, { message: "选项重复或答案越界" });
export const AiReadingSchema = z
  .object({ ...mcqFields, passage: str(40, 2000) })
  .refine(uniqueOptions, { message: "选项重复或答案越界" });
export const AiListeningSchema = z
  .object({ ...mcqFields, audioText: str(20, 1500) })
  .refine(uniqueOptions, { message: "选项重复或答案越界" });
export const AiWritingSchema = z.object({
  kpId: str(2, 80),
  kpLabel: str(1, 40),
  difficulty: z.number().min(1).max(7),
  prompt: str(2, 500),
  instructionZh: str(2, 200),
  sampleAnswer: str(2, 800),
  keywords: z.array(str(1, 40)).max(8).optional(),
  explanationZh: str(2, 400).optional(),
});
export const AiSpeakingSchema = z
  .object({
    kpId: str(2, 80),
    kpLabel: str(1, 40),
    difficulty: z.number().min(1).max(7),
    mode: z.enum(["read", "answer"]),
    prompt: str(2, 400),
    targetText: str(2, 300).optional(),
    sampleAnswer: str(2, 600).optional(),
    explanationZh: str(2, 400).optional(),
  })
  .refine((q) => (q.mode === "read" ? Boolean(q.targetText) : Boolean(q.sampleAnswer)), {
    message: "跟读题需要 targetText，回答题需要 sampleAnswer",
  });

export const AiBatchSchema = z.object({ questions: z.array(z.unknown()).min(1).max(20) });

const SKILL_SPEC: Record<Skill, string> = {
  vocabulary:
    'Vocabulary multiple-choice. Mix formats: word→Chinese meaning, Chinese→English word, English definition→word, sentence cloze. Fields: kpId ("vocab:<the target word, lowercase>"), kpLabel (the word), difficulty, prompt, options (4), answerIndex, explanationZh.',
  grammar:
    'Grammar multiple-choice fill-in-the-blank (use ___ for the blank). Fields: kpId ("grammar:<grammar-point-slug>", e.g. grammar:past-simple), kpLabel (Chinese name of the grammar point), difficulty, prompt (Chinese instruction + English sentence), options (4), answerIndex, explanationZh.',
  reading:
    'Reading comprehension. Each item has its own short passage (A1-A2: 40-80 words, B1-B2: 90-160 words, C1+: 140-220 words) and ONE question. Fields: kpId (one of reading:detail, reading:main-idea, reading:inference, reading:vocab-in-context), kpLabel (Chinese), difficulty, passage, prompt (the question), options (4), answerIndex, explanationZh.',
  listening:
    'Listening comprehension. audioText is a short dialogue or monologue that will be read aloud by TTS (2-6 sentences, no speaker names needed beyond "A:"/"B:"). Fields: kpId (one of listening:detail, listening:number-time, listening:main-idea, listening:inference), kpLabel (Chinese), difficulty, audioText, prompt (question), options (4), answerIndex, explanationZh.',
  writing:
    'Writing tasks. Either a Chinese sentence to translate into English (kpId "writing:translate") or a short open writing prompt (kpId "writing:short-answer"). Fields: kpId, kpLabel (Chinese), difficulty, prompt (the Chinese sentence or English task), instructionZh (Chinese instruction), sampleAnswer (model English answer), keywords (2-5 key English words/phrases expected), explanationZh.',
  speaking:
    'Speaking tasks. mode "read": a sentence to read aloud (targetText = the sentence, kpId "speaking:read-aloud"); mode "answer": a question to answer orally in 2-3 sentences (sampleAnswer = model answer, kpId "speaking:answer"). Fields: kpId, kpLabel (Chinese), difficulty, mode, prompt, targetText or sampleAnswer, explanationZh.',
};

export interface AiGenInput {
  skill: Skill;
  target: number;
  count: number;
  levelLabel: string;
  focus: { kpId: string; label: string }[];
  avoidPrompts: string[];
  interests?: string[];
}

export function buildAiPrompt(input: AiGenInput) {
  const system = [
    "You are an expert English test writer for Chinese learners. All learning content must be in English; explanations (explanationZh, kpLabel, instructionZh) must be in Simplified Chinese.",
    "Difficulty scale: a number from 1.0 to 6.99, integer part = CEFR level (1=A1, 2=A2, 3=B1, 4=B2, 5=C1, 6=C2), decimal = sub-level.",
    "Every multiple-choice item must have exactly one correct answer, 4 distinct plausible options, and answerIndex is 0-based.",
    'Return JSON: { "questions": [ ... ] }.',
    SKILL_SPEC[input.skill],
  ].join("\n");
  const lo = clampDiff(input.target - 0.4).toFixed(1);
  const hi = clampDiff(input.target + 0.4).toFixed(1);
  const user = [
    `Skill: ${input.skill}. Learner's current level: ${input.levelLabel}. Target difficulty: ${input.target.toFixed(1)} (spread items between ${lo} and ${hi}).`,
    `Generate ${input.count} NEW questions.`,
    input.focus.length
      ? `About half of the questions must practise these weak / not-yet-mastered knowledge points (keep their kpId exactly): ${input.focus
          .map((f) => `${f.kpId} (${f.label})`)
          .join("; ")}.`
      : "Cover a variety of knowledge points appropriate to the level.",
    input.interests?.length ? `Learner interests (use as topics when natural): ${input.interests.join(", ")}.` : "",
    input.avoidPrompts.length
      ? `Do NOT repeat or closely paraphrase these recently used items:\n- ${input.avoidPrompts.slice(0, 25).join("\n- ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
  return { system, user };
}

function normalizeKp(skill: Skill, kpId: string): string {
  const prefix = skill === "vocabulary" ? "vocab" : skill;
  const raw = kpId.includes(":") ? kpId.split(":").slice(1).join("-") : kpId;
  return `${prefix}:${slug(raw) || "general"}`;
}

/** 把 AI 返回的一道题校验并转换为 PracticeQuestion；不合格返回 null */
export function validateAiQuestion(skill: Skill, raw: unknown): PracticeQuestion | null {
  const base = { skill, source: "ai" as const, id: "", fingerprint: "" };
  let q: PracticeQuestion | null = null;
  if (skill === "vocabulary" || skill === "grammar") {
    const p = AiMcqSchema.safeParse(raw);
    if (!p.success) return null;
    q = { ...base, kind: "mcq", ...p.data };
  } else if (skill === "reading") {
    const p = AiReadingSchema.safeParse(raw);
    if (!p.success) return null;
    q = { ...base, kind: "mcq", ...p.data };
  } else if (skill === "listening") {
    const p = AiListeningSchema.safeParse(raw);
    if (!p.success) return null;
    q = { ...base, kind: "mcq", ...p.data, instructionZh: "先点「播放音频」听一遍（可重复播放），再回答问题。", explanationZh: `${p.data.explanationZh}\n听力原文：${p.data.audioText}` };
  } else if (skill === "writing") {
    const p = AiWritingSchema.safeParse(raw);
    if (!p.success) return null;
    q = { ...base, kind: "write", ...p.data, explanationZh: p.data.explanationZh || `参考答案：${p.data.sampleAnswer}` };
  } else if (skill === "speaking") {
    const p = AiSpeakingSchema.safeParse(raw);
    if (!p.success) return null;
    const { mode, ...rest } = p.data;
    q = {
      ...base,
      kind: "speak",
      ...rest,
      targetText: mode === "read" ? rest.targetText || rest.prompt : undefined,
      instructionZh: mode === "read" ? "先听示范，再点麦克风大声读出下面的句子（不支持语音识别时可直接输入）。" : "用英语口头回答问题，尽量说完整的 2–3 句话。",
      explanationZh: rest.explanationZh || (mode === "read" ? `目标句：${rest.targetText}` : `参考回答：${rest.sampleAnswer}`),
    };
  }
  if (!q) return null;
  q.kpId = normalizeKp(skill, q.kpId);
  q.difficulty = clampDiff(q.difficulty);
  q.id = `ai-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  q.fingerprint = questionFingerprint(q);
  return q;
}

export interface AiGenResult {
  questions: PracticeQuestion[];
  error?: string;
  rejected: number;
}

/** 调 AI 生成一批题；失败时返回 error（中文），由调用方回退本地题库 */
export async function generateAiQuestions(input: AiGenInput, seen: Set<string>): Promise<AiGenResult> {
  if (!isAiConfigured()) return { questions: [], rejected: 0, error: "未配置 AI" };
  const { system, user } = buildAiPrompt(input);
  const r = await chatJsonStrict(system, user, { temperature: 0.8 });
  if (!r.ok) return { questions: [], rejected: 0, error: r.error };
  const batch = AiBatchSchema.safeParse(r.data);
  if (!batch.success) return { questions: [], rejected: 0, error: "AI 返回的题目格式不正确，已改用本地题库。" };
  const out: PracticeQuestion[] = [];
  const local = new Set<string>();
  let rejected = 0;
  for (const raw of batch.data.questions) {
    const q = validateAiQuestion(input.skill, raw);
    if (!q || seen.has(q.fingerprint) || local.has(q.fingerprint)) {
      rejected += 1;
      continue;
    }
    local.add(q.fingerprint);
    out.push(q);
  }
  if (!out.length) return { questions: [], rejected, error: "AI 生成的题目都未通过校验，已改用本地题库。" };
  return { questions: out, rejected };
}

export { diffToSublevel };

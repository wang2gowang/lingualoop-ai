/**
 * 写作 / 口语作答评分。配置 AI 时用 AI 批改（zod 校验），否则或失败时用本地规则。
 */
import { z } from "zod";
import { chatJsonStrict, isAiConfigured } from "../ai";
import { ruleBasedCorrections, scoreOpenResponse } from "../grading";
import type { PracticeQuestion, SpeakingCorrection } from "../types";

export interface GradeResult {
  correct: boolean;
  score: number;
  feedback: string;
  corrections: SpeakingCorrection[];
  source: "ai" | "local";
}

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9' ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);

/** 跟读相似度：目标句中被读出的词占比（按词频计） */
export function readAloudSimilarity(target: string, said: string): number {
  const t = words(target);
  if (!t.length) return 0;
  const bag = new Map<string, number>();
  for (const w of words(said)) bag.set(w, (bag.get(w) || 0) + 1);
  let hit = 0;
  for (const w of t) {
    const c = bag.get(w) || 0;
    if (c > 0) {
      hit += 1;
      bag.set(w, c - 1);
    }
  }
  return hit / t.length;
}

function keywordCoverage(text: string, keywords: string[]): number {
  if (!keywords.length) return 1;
  const norm = ` ${words(text).join(" ")} `;
  const hit = keywords.filter((k) => norm.includes(` ${words(k).join(" ")} `)).length;
  return hit / keywords.length;
}

export function gradeLocal(q: PracticeQuestion, text: string): GradeResult {
  const t = text.trim();
  if (t.length < 2) {
    return { correct: false, score: 0, feedback: "还没有作答，请先说或写出你的答案。", corrections: [], source: "local" };
  }
  if (q.kind === "speak" && q.targetText) {
    const sim = readAloudSimilarity(q.targetText, t);
    const correct = sim >= 0.75;
    return {
      correct,
      score: sim,
      feedback: correct
        ? `读得很好，识别吻合度 ${Math.round(sim * 100)}%。`
        : `识别吻合度 ${Math.round(sim * 100)}%，再听一遍示范，注意每个词都读清楚。`,
      corrections: [],
      source: "local",
    };
  }
  const corrections = ruleBasedCorrections(t);
  if (q.kind === "write" && q.kpId === "writing:translate") {
    const cov = keywordCoverage(t, q.keywords || []);
    const sample = q.sampleAnswer ? readAloudSimilarity(q.sampleAnswer, t) : cov;
    let score = 0.6 * cov + 0.4 * sample - corrections.length * 0.1;
    score = Math.max(0, Math.min(1, score));
    const correct = score >= 0.6;
    return {
      correct,
      score,
      feedback: correct ? "翻译基本准确。" : "关键词或句型还不到位，对照参考答案再看看。",
      corrections,
      source: "local",
    };
  }
  const base = scoreOpenResponse(t, q.sampleAnswer);
  const expectWords = Math.round(4 + q.difficulty * 4);
  const len = words(t).length;
  let score = base.score;
  if (len < expectWords * 0.5) score -= 0.2;
  score = Math.max(0, Math.min(1, score));
  const correct = score >= 0.5;
  return {
    correct,
    score,
    feedback: correct ? base.feedback : len < expectWords * 0.5 ? `内容偏短，这个难度建议写/说 ${expectWords} 个词左右。` : base.feedback,
    corrections,
    source: "local",
  };
}

const AiGradeSchema = z.object({
  score: z.number().min(0).max(1),
  correct: z.boolean(),
  feedback: z.string().min(1).max(300),
  corrections: z
    .array(z.object({ original: z.string().max(400), corrected: z.string().max(400), explanation: z.string().max(300) }))
    .max(5)
    .default([]),
});

export async function gradeOpenAnswer(q: PracticeQuestion, text: string): Promise<GradeResult & { notice?: string }> {
  const local = gradeLocal(q, text);
  // 跟读题用本地相似度就够了；未作答也不必调 AI
  if (!isAiConfigured() || text.trim().length < 2 || (q.kind === "speak" && q.targetText)) return local;
  const r = await chatJsonStrict(
    "You are an English teacher grading a Chinese learner. Judge whether the response correctly and appropriately completes the task at the given CEFR level. Return JSON: { score (0-1), correct (boolean), feedback (short Simplified Chinese), corrections ([{original, corrected, explanation (Chinese)}]) }.",
    `Task: ${q.instructionZh || ""}\n${q.prompt}\nReference answer: ${q.sampleAnswer || q.targetText || ""}\nLevel difficulty: ${q.difficulty.toFixed(1)}\nLearner response: ${text}`,
    { temperature: 0.2 }
  );
  if (!r.ok) return { ...local, notice: r.error };
  const p = AiGradeSchema.safeParse(r.data);
  if (!p.success) return { ...local, notice: "AI 批改结果格式不正确，已用本地规则评分。" };
  return { ...p.data, source: "ai" };
}

import type { CefrLevel, Skill, SkillScores } from "./types";

export const CEFR_LEVELS: CefrLevel[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

export const SKILL_LABELS: Record<Skill, string> = {
  vocabulary: "词汇",
  listening: "听力",
  reading: "阅读",
  speaking: "口语",
  writing: "写作",
  grammar: "语法",
};

export function difficultyToCefr(d: number): CefrLevel {
  const idx = Math.max(0, Math.min(5, Math.round(d) - 1));
  return CEFR_LEVELS[idx];
}

export function cefrToDifficulty(level: CefrLevel): number {
  return CEFR_LEVELS.indexOf(level) + 1;
}

export function cefrToScore(level: CefrLevel): number {
  return (CEFR_LEVELS.indexOf(level) + 1) * 16.5;
}

export function averageCefr(skills: SkillScores): CefrLevel {
  const sum = Object.values(skills).reduce(
    (acc, l) => acc + CEFR_LEVELS.indexOf(l),
    0
  );
  const avg = sum / 6;
  return CEFR_LEVELS[Math.max(0, Math.min(5, Math.round(avg)))];
}

export function bumpCefr(level: CefrLevel, delta: number): CefrLevel {
  const idx = Math.max(0, Math.min(5, CEFR_LEVELS.indexOf(level) + delta));
  return CEFR_LEVELS[idx];
}

export function estimateVocabSize(level: CefrLevel): number {
  const map: Record<CefrLevel, number> = {
    A1: 500,
    A2: 1200,
    B1: 2500,
    B2: 4000,
    C1: 7000,
    C2: 10000,
  };
  return map[level];
}

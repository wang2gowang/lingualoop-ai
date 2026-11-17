import {
  averageCefr,
  bumpCefr,
  estimateVocabSize,
  SKILL_LABELS,
} from "./cefr";
import { db, nowIso, todayStr } from "./db";
import { seedVocabulary } from "./seed-vocab";
import type { CefrLevel, Skill, SkillScores, UserProfile } from "./types";

export async function ensureSeeded() {
  await seedVocabulary();
}

export async function getProfile(userId: string): Promise<UserProfile | null> {
  await ensureSeeded();
  const user = await db.users.get(userId);
  const row = await db.profiles.get(userId);
  if (!user || !row) return null;

  return {
    userId,
    email: user.email,
    displayName: user.displayName,
    skills: {
      vocabulary: row.vocabularyLevel,
      listening: row.listeningLevel,
      reading: row.readingLevel,
      speaking: row.speakingLevel,
      writing: row.writingLevel,
      grammar: row.grammarLevel,
    },
    overallLevel: row.overallLevel,
    interests: row.interests || [],
    dailyMinutes: row.dailyMinutes,
    streakDays: row.streakDays,
    lastStudyDate: row.lastStudyDate,
    placementCompleted: Boolean(row.placementCompleted),
    masteredWordsEstimate: row.masteredWordsEstimate,
    weakGrammar: row.weakGrammar || [],
    reportSummary: row.reportSummary,
  };
}

export async function saveSkillScores(
  userId: string,
  skills: SkillScores,
  extra?: {
    weakGrammar?: string[];
    reportSummary?: string;
    placementCompleted?: boolean;
  }
) {
  const overall = averageCefr(skills);
  const patch: Partial<import("./db").ProfileRow> = {
    vocabularyLevel: skills.vocabulary,
    listeningLevel: skills.listening,
    readingLevel: skills.reading,
    speakingLevel: skills.speaking,
    writingLevel: skills.writing,
    grammarLevel: skills.grammar,
    overallLevel: overall,
    masteredWordsEstimate: estimateVocabSize(skills.vocabulary),
    updatedAt: nowIso(),
  };
  if (extra?.weakGrammar) patch.weakGrammar = extra.weakGrammar;
  if (extra?.reportSummary != null) patch.reportSummary = extra.reportSummary;
  if (extra?.placementCompleted != null) {
    patch.placementCompleted = extra.placementCompleted;
  }
  await db.profiles.update(userId, patch);
}

export async function updateProfileSettings(
  userId: string,
  data: {
    interests?: string[];
    dailyMinutes?: number;
    displayName?: string;
  }
) {
  if (data.displayName) {
    await db.users.update(userId, { displayName: data.displayName });
  }
  const patch: Partial<import("./db").ProfileRow> = { updatedAt: nowIso() };
  if (data.interests) patch.interests = data.interests;
  if (data.dailyMinutes) patch.dailyMinutes = data.dailyMinutes;
  await db.profiles.update(userId, patch);
}

export async function recordStudyActivity(
  userId: string,
  type: string,
  payload: Record<string, unknown>,
  score: number | null,
  durationSec: number
) {
  await db.learningRecords.add({
    userId,
    type,
    payload,
    score,
    durationSec,
    createdAt: nowIso(),
  });

  const today = todayStr();
  const profile = await db.profiles.get(userId);
  if (!profile) return;

  let streak = profile.streakDays || 0;
  if (profile.lastStudyDate !== today) {
    const yesterday = new Date();
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    const y = yesterday.toISOString().slice(0, 10);
    streak = profile.lastStudyDate === y ? streak + 1 : 1;
    await db.profiles.update(userId, {
      lastStudyDate: today,
      streakDays: streak,
      updatedAt: nowIso(),
    });
  }
}

export async function adjustSkillAfterSession(
  userId: string,
  skill: Skill,
  successRate: number
) {
  const profile = await getProfile(userId);
  if (!profile) return;
  const skills = { ...profile.skills };
  if (successRate >= 0.8) skills[skill] = bumpCefr(skills[skill], 0);
  if (successRate >= 0.9) skills[skill] = bumpCefr(skills[skill], 1);
  else if (successRate < 0.4) skills[skill] = bumpCefr(skills[skill], -1);
  await saveSkillScores(userId, skills);
}

export function buildReportText(
  skills: SkillScores,
  weakGrammar: string[]
): string {
  const overall = averageCefr(skills);
  const lines = Object.entries(skills).map(
    ([k, v]) => `- ${SKILL_LABELS[k as Skill]}：${v}`
  );
  return [
    `综合水平估计：${overall}（非正式 CEFR 认证，仅供学习参考）`,
    "",
    "六维能力：",
    ...lines,
    "",
    `预估词汇量：约 ${estimateVocabSize(skills.vocabulary)}`,
    weakGrammar.length
      ? `薄弱语法：${weakGrammar.join("、")}`
      : "薄弱语法：暂无明显薄弱点",
    "",
    "建议：优先补强较低维度，结合每日听说读写与间隔复习形成闭环。",
  ].join("\n");
}

export type { CefrLevel };

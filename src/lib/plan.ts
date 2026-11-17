import {
  allocateMinutes,
  diffToSublevel,
  isDue,
  recentAccuracy,
  skillWeights,
  type SkillSummary,
} from "./adaptive/engine";
import { ALL_SKILLS, getSkillState } from "./adaptive/practice";
import { SKILL_LABELS } from "./cefr";
import { db, todayStr } from "./db";
import { getProfile } from "./profile";
import type { DailyTask, Skill, TaskType } from "./types";

type TaskDef = {
  type: TaskType;
  title: string;
  description: string;
  estimatedMinutes: number;
  payload: Record<string, unknown>;
};

/** 根据最新掌握度汇总每项能力（能力值、到期/薄弱知识点数、最近正确率） */
export async function skillSummaries(userId: string): Promise<SkillSummary[]> {
  const today = todayStr();
  const kps = await db.knowledgePoints.where("userId").equals(userId).toArray();
  const out: SkillSummary[] = [];
  for (const skill of ALL_SKILLS) {
    const st = await getSkillState(userId, skill);
    const mine = kps.filter((k) => k.skill === skill);
    out.push({
      skill,
      ability: st.ability,
      dueCount: mine.filter((k) => k.status !== "mastered" && isDue(k, today)).length,
      weakCount: mine.filter((k) => k.status === "learning").length,
      accuracy: recentAccuracy(st),
    });
  }
  return out;
}

function practiceTask(skill: Skill, minutes: number, summary: SkillSummary | undefined, extra = false): TaskDef {
  const count = Math.max(5, Math.min(15, Math.round(minutes * 1.2)));
  const level = summary ? diffToSublevel(summary.ability) : "";
  const due = summary?.dueCount ? `，${summary.dueCount} 个知识点待巩固` : "";
  return {
    type: "practice",
    title: `${extra ? "再来一组 · " : ""}${SKILL_LABELS[skill]}自适应练习`,
    description: `当前 ${level}${due} · 难度随答题实时调整`,
    estimatedMinutes: minutes,
    payload: { skill, count, extra },
  };
}

/**
 * 按薄弱度动态安排今日任务：薄弱项分到更多时间；阅读/口语时间充足时用完整的阅读/对话页面，
 * 否则用自适应练习；最后固定一项复习（到期单词 + 错题 + 未掌握知识点）。
 */
export async function buildPlanDefs(userId: string): Promise<TaskDef[]> {
  const profile = await getProfile(userId);
  if (!profile) return [];
  const summaries = await skillSummaries(userId);
  const weights = skillWeights(summaries);
  const total = profile.dailyMinutes || 15;
  const dueTotal = summaries.reduce((a, s) => a + s.dueCount, 0);
  const reviewMin = Math.max(2, Math.min(Math.round(total * 0.25), Math.round(total * 0.1) + Math.floor(dueTotal / 5)));
  const n = total <= 15 ? 3 : total <= 30 ? 4 : 6;
  const alloc = allocateMinutes(weights, total - reviewMin, n);
  const topic = profile.interests[0] || "生活";
  const defs: TaskDef[] = [];
  for (const { skill, minutes } of alloc) {
    const sum = summaries.find((s) => s.skill === skill);
    if (skill === "reading" && minutes >= 10) {
      defs.push({
        type: "reading",
        title: "英语阅读",
        description: `主题「${topic}」· 难度贴近 ${profile.skills.reading}`,
        estimatedMinutes: minutes,
        payload: { topic, level: profile.skills.reading },
      });
    } else if (skill === "speaking" && minutes >= 10) {
      defs.push({
        type: "speaking",
        title: "口语练习",
        description: `场景对话 · 当前口语 ${profile.skills.speaking}`,
        estimatedMinutes: minutes,
        payload: { scenario: "日常聊天", level: profile.skills.speaking },
      });
    } else {
      defs.push(practiceTask(skill, minutes, sum));
    }
  }
  defs.push({
    type: "review",
    title: "错误与单词复习",
    description: dueTotal
      ? `到期单词、错题，以及 ${dueTotal} 个未掌握知识点`
      : "复习到期单词与典型错误",
    estimatedMinutes: reviewMin,
    payload: {},
  });
  return defs;
}

async function insertTasks(userId: string, date: string, defs: TaskDef[]): Promise<DailyTask[]> {
  const tasks: DailyTask[] = [];
  await db.transaction("rw", db.learningTasks, async () => {
    for (const d of defs) {
      const id = crypto.randomUUID();
      await db.learningTasks.add({
        id,
        userId,
        date,
        type: d.type,
        title: d.title,
        description: d.description,
        status: "pending",
        estimatedMinutes: d.estimatedMinutes,
        payload: d.payload,
        completedAt: null,
      });
      tasks.push({
        id,
        type: d.type,
        title: d.title,
        description: d.description,
        status: "pending",
        estimatedMinutes: d.estimatedMinutes,
        payload: d.payload,
      });
    }
  });
  return tasks;
}

/** 「再来一组」：按最新掌握度追加 2 项最薄弱能力的自适应练习 */
export async function addExtraGroup(userId: string, date = todayStr()): Promise<DailyTask[]> {
  const summaries = await skillSummaries(userId);
  const weights = skillWeights(summaries);
  const picks = allocateMinutes(weights, 10, 2);
  const defs = picks.map(({ skill }) =>
    practiceTask(skill, 5, summaries.find((s) => s.skill === skill), true)
  );
  return insertTasks(userId, date, defs);
}

export async function ensureDailyPlan(
  userId: string,
  date = todayStr()
): Promise<DailyTask[]> {
  const existing = await db.learningTasks
    .where("[userId+date]")
    .equals([userId, date])
    .toArray();

  if (existing.length > 0) {
    return existing.map((t) => ({
      id: t.id,
      type: t.type,
      title: t.title,
      description: t.description,
      status: t.status,
      estimatedMinutes: t.estimatedMinutes,
      payload: t.payload || {},
    }));
  }

  const profile = await getProfile(userId);
  if (!profile || !profile.placementCompleted) return [];

  const defs = await buildPlanDefs(userId);
  return insertTasks(userId, date, defs);
}

export async function completeTask(userId: string, taskId: string) {
  const task = await db.learningTasks.get(taskId);
  if (!task || task.userId !== userId) return;
  await db.learningTasks.update(taskId, {
    status: "completed",
    completedAt: new Date().toISOString(),
  });
}

export async function getTask(userId: string, taskId: string) {
  const task = await db.learningTasks.get(taskId);
  if (!task || task.userId !== userId) return undefined;
  return task;
}

export async function ensurePlanForDate(userId: string, date: string) {
  return ensureDailyPlan(userId, date);
}

export async function deleteUnfinishedTasksForDate(
  userId: string,
  date: string
) {
  const tasks = await db.learningTasks
    .where("[userId+date]")
    .equals([userId, date])
    .toArray();
  const ids = tasks.filter((t) => t.status !== "completed").map((t) => t.id);
  await db.learningTasks.bulkDelete(ids);
}

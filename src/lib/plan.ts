import { db, todayStr } from "./db";
import { getProfile } from "./profile";
import type { DailyTask, TaskType } from "./types";

function minutesForDaily(dailyMinutes: number) {
  if (dailyMinutes <= 15) {
    return { vocabulary: 5, reading: 5, speaking: 3, review: 2, listening: 0 };
  }
  if (dailyMinutes <= 30) {
    return {
      vocabulary: 8,
      reading: 8,
      listening: 6,
      speaking: 5,
      review: 3,
    };
  }
  return {
    vocabulary: 12,
    reading: 12,
    listening: 10,
    speaking: 15,
    review: 8,
  };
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

  const mins = minutesForDaily(profile.dailyMinutes);
  const topic = profile.interests[0] || "生活";
  const weakSkill = Object.entries(profile.skills).sort((a, b) =>
    a[1].localeCompare(b[1])
  )[0]?.[0];

  const defs: {
    type: TaskType;
    title: string;
    description: string;
    estimatedMinutes: number;
    payload: Record<string, unknown>;
  }[] = [
    {
      type: "vocabulary",
      title: "高频词汇",
      description: `根据你的 ${profile.skills.vocabulary} 水平学习今日单词`,
      estimatedMinutes: mins.vocabulary,
      payload: { count: profile.dailyMinutes >= 60 ? 15 : 10 },
    },
    {
      type: "reading",
      title: "英语阅读",
      description: `主题「${topic}」· 难度贴近 ${profile.skills.reading}`,
      estimatedMinutes: mins.reading,
      payload: { topic, level: profile.skills.reading },
    },
  ];

  if (mins.listening) {
    defs.push({
      type: "listening",
      title: "听力训练",
      description: `难度贴近 ${profile.skills.listening}`,
      estimatedMinutes: mins.listening,
      payload: { level: profile.skills.listening },
    });
  }

  defs.push({
    type: "speaking",
    title: "口语练习",
    description: `场景对话 · 当前口语 ${profile.skills.speaking}`,
    estimatedMinutes: mins.speaking,
    payload: { scenario: "日常聊天", level: profile.skills.speaking },
  });

  defs.push({
    type: "review",
    title: "错误与单词复习",
    description: weakSkill
      ? `重点复习薄弱项，并完成到期单词`
      : "复习到期单词与典型错误",
    estimatedMinutes: mins.review,
    payload: {},
  });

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

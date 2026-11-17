import { averageCefr, difficultyToCefr } from "./cefr";
import { db, nowIso, todayStr } from "./db";
import { gradeSpeakingOrWriting, scoreOpenResponse } from "./grading";
import {
  PLACEMENT_BANK,
  PLACEMENT_SKILLS,
  pickQuestion,
} from "./placement-bank";
import { buildReportText, saveSkillScores } from "./profile";
import type { CefrLevel, PlacementQuestion, Skill, SkillScores } from "./types";

interface SkillStat {
  correct: number;
  total: number;
  sumDifficulty: number;
  lastDiff: number;
  consecutiveCorrect: number;
  consecutiveWrong: number;
  weakTopics: string[];
}

interface AnswerRec {
  questionId: string;
  skill: Skill;
  difficulty: number;
  correct: boolean;
  response?: string;
}

const QUESTIONS_PER_SKILL = 2;

function defaultStats(): Record<Skill, SkillStat> {
  const base = (): SkillStat => ({
    correct: 0,
    total: 0,
    sumDifficulty: 0,
    lastDiff: 2,
    consecutiveCorrect: 0,
    consecutiveWrong: 0,
    weakTopics: [],
  });
  return {
    vocabulary: base(),
    listening: base(),
    reading: base(),
    speaking: base(),
    writing: base(),
    grammar: base(),
  };
}

function publicQuestion(q: PlacementQuestion) {
  const { correctIndex: _c, sampleAnswer: _s, ...rest } = q;
  void _c;
  void _s;
  return rest;
}

export async function startPlacement(userId: string) {
  const id = crypto.randomUUID();
  const stats = defaultStats();
  await db.placementSessions.add({
    id,
    userId,
    answers: [],
    skillStats: stats,
    currentDifficulty: 2,
    currentSkillIndex: 0,
    questionCount: 0,
    completed: false,
    createdAt: nowIso(),
  });

  const skill = PLACEMENT_SKILLS[0];
  const q = pickQuestion(skill, 2, new Set())!;
  return {
    sessionId: id,
    question: publicQuestion(q),
    progress: {
      current: 1,
      total: PLACEMENT_SKILLS.length * QUESTIONS_PER_SKILL,
    },
  };
}

async function loadSession(sessionId: string, userId: string) {
  const row = await db.placementSessions.get(sessionId);
  if (!row || row.userId !== userId) throw new Error("测试会话不存在");
  return row;
}

export async function answerPlacement(
  userId: string,
  sessionId: string,
  questionId: string,
  payload: { selectedIndex?: number; text?: string }
) {
  const row = await loadSession(sessionId, userId);
  if (row.completed) throw new Error("测试已结束");

  const q = PLACEMENT_BANK.find((x) => x.id === questionId);
  if (!q) throw new Error("题目不存在");

  const answers = [...(row.answers as AnswerRec[])];
  const stats = { ...(row.skillStats as Record<Skill, SkillStat>) };
  // deep-clone skill stats entries
  for (const k of Object.keys(stats) as Skill[]) {
    stats[k] = { ...stats[k], weakTopics: [...(stats[k].weakTopics || [])] };
  }
  const usedIds = new Set(answers.map((a) => a.questionId));
  usedIds.add(questionId);

  let correct = false;
  let feedback = "";

  if (q.type === "mcq" || q.type === "listening") {
    correct = payload.selectedIndex === q.correctIndex;
    feedback = correct ? "回答正确！" : "再想想，已记录本题表现。";
  } else {
    const text = payload.text || "";
    const graded = await gradeSpeakingOrWriting(
      text,
      `Placement ${q.skill}: ${q.prompt}`
    );
    const local = scoreOpenResponse(text, q.sampleAnswer);
    correct = graded.correct || local.correct;
    feedback = graded.feedback || local.feedback;
    if (!correct && q.grammarTopic) {
      stats[q.skill].weakTopics.push(q.grammarTopic);
    }
  }

  const st = stats[q.skill];
  st.total += 1;
  if (correct) {
    st.correct += 1;
    st.consecutiveCorrect += 1;
    st.consecutiveWrong = 0;
  } else {
    st.consecutiveWrong += 1;
    st.consecutiveCorrect = 0;
    if (q.grammarTopic) st.weakTopics.push(q.grammarTopic);
  }
  st.sumDifficulty += q.difficulty;
  st.lastDiff = q.difficulty;

  let difficulty = row.currentDifficulty;
  if (correct) difficulty = Math.min(6, q.difficulty + 1);
  else difficulty = Math.max(1, q.difficulty - 1);

  answers.push({
    questionId,
    skill: q.skill,
    difficulty: q.difficulty,
    correct,
    response:
      payload.text ||
      (payload.selectedIndex != null ? String(payload.selectedIndex) : ""),
  });

  let skillIndex = row.currentSkillIndex;
  const answeredInSkill = answers.filter(
    (a) => a.skill === PLACEMENT_SKILLS[skillIndex]
  ).length;

  if (answeredInSkill >= QUESTIONS_PER_SKILL) {
    skillIndex += 1;
    difficulty = 2;
  }

  const questionCount = row.questionCount + 1;
  const done = skillIndex >= PLACEMENT_SKILLS.length;

  await db.placementSessions.update(sessionId, {
    answers,
    skillStats: stats,
    currentDifficulty: difficulty,
    currentSkillIndex: skillIndex,
    questionCount,
    completed: done,
  });

  if (done) {
    const result = await finalizePlacement(userId, stats);
    return {
      done: true as const,
      correct,
      feedback,
      result,
      progress: {
        current: questionCount,
        total: PLACEMENT_SKILLS.length * QUESTIONS_PER_SKILL,
      },
    };
  }

  const nextSkill = PLACEMENT_SKILLS[skillIndex];
  const nextQ = pickQuestion(nextSkill, difficulty, usedIds);
  if (!nextQ) {
    const result = await finalizePlacement(userId, stats);
    await db.placementSessions.update(sessionId, { completed: true });
    return { done: true as const, correct, feedback, result };
  }

  return {
    done: false as const,
    correct,
    feedback,
    question: publicQuestion(nextQ),
    progress: {
      current: questionCount + 1,
      total: PLACEMENT_SKILLS.length * QUESTIONS_PER_SKILL,
    },
  };
}

async function finalizePlacement(
  userId: string,
  stats: Record<Skill, SkillStat>
) {
  const skills = {} as SkillScores;
  const weakGrammar: string[] = [];

  for (const skill of PLACEMENT_SKILLS) {
    const st = stats[skill];
    if (st.total === 0) {
      skills[skill] = "A1";
      continue;
    }
    const avgDiff = st.sumDifficulty / st.total;
    const rate = st.correct / st.total;
    let levelDiff = avgDiff;
    if (rate >= 0.75) levelDiff += 0.5;
    if (rate < 0.4) levelDiff -= 0.75;
    skills[skill] = difficultyToCefr(levelDiff);
    weakGrammar.push(...st.weakTopics);
  }

  const uniqueWeak = [...new Set(weakGrammar)].slice(0, 5);
  const report = buildReportText(skills, uniqueWeak);
  await saveSkillScores(userId, skills, {
    weakGrammar: uniqueWeak,
    reportSummary: report,
    placementCompleted: true,
  });

  await seedUserVocab(userId, skills.vocabulary);

  return {
    skills,
    overallLevel: averageCefr(skills),
    weakGrammar: uniqueWeak,
    report,
  };
}

async function seedUserVocab(userId: string, level: CefrLevel) {
  const order = ["A1", "A2", "B1", "B2", "C1", "C2"];
  const maxIdx = order.indexOf(level);
  const words = await db.vocabulary.toArray();

  for (const w of words) {
    if (w.id == null) continue;
    const idx = order.indexOf(w.cefrLevel);
    if (idx <= maxIdx) {
      const existing = await db.userVocabulary
        .where("[userId+wordId]")
        .equals([userId, w.id])
        .first();
      if (!existing) {
        await db.userVocabulary.add({
          userId,
          wordId: w.id,
          mastery: idx < maxIdx ? 2 : 0,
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
}

import Dexie, { type Table } from "dexie";
import type { KnowledgePoint, SkillState } from "./adaptive/engine";
import type { CefrLevel, PracticeQuestion, Skill, TaskStatus, TaskType } from "./types";

export interface UserRow {
  id: string;
  email: string;
  passwordHash: string;
  salt: string;
  displayName: string;
  createdAt: string;
}

export interface ProfileRow {
  userId: string;
  vocabularyLevel: CefrLevel;
  listeningLevel: CefrLevel;
  readingLevel: CefrLevel;
  speakingLevel: CefrLevel;
  writingLevel: CefrLevel;
  grammarLevel: CefrLevel;
  overallLevel: CefrLevel;
  interests: string[];
  dailyMinutes: number;
  streakDays: number;
  lastStudyDate: string | null;
  placementCompleted: boolean;
  masteredWordsEstimate: number;
  weakGrammar: string[];
  reportSummary: string | null;
  updatedAt: string;
}

export interface VocabRow {
  id?: number;
  word: string;
  phonetic: string;
  meaningZh: string;
  meaningEn: string;
  example: string;
  collocations: string;
  cefrLevel: CefrLevel;
  topic: string;
}

export interface UserVocabRow {
  id?: number;
  userId: string;
  wordId: number;
  mastery: number;
  stability: number;
  correctCount: number;
  wrongCount: number;
  reviewCount: number;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
  favorite: boolean;
}

export interface LearningRecordRow {
  id?: number;
  userId: string;
  type: string;
  payload: Record<string, unknown>;
  score: number | null;
  durationSec: number;
  createdAt: string;
}

export interface LearningTaskRow {
  id: string;
  userId: string;
  date: string;
  type: TaskType;
  title: string;
  description: string;
  status: TaskStatus;
  estimatedMinutes: number;
  payload: Record<string, unknown>;
  completedAt: string | null;
}

export interface ReadingMaterialRow {
  id?: number;
  userId: string;
  title: string;
  content: string;
  translation: string;
  sentences: { en: string; zh: string }[];
  keyVocab: { word: string; meaning: string }[];
  phrases: { phrase: string; meaning: string }[];
  grammarNotes: string[];
  questions: {
    q: string;
    options: string[];
    answer: number;
    explanation: string;
  }[];
  level: CefrLevel;
  topic: string;
  createdAt: string;
}

export interface ListeningMaterialRow {
  id?: number;
  userId: string;
  title: string;
  script: string;
  translation: string;
  keyVocab: { word: string; meaning: string }[];
  questions: {
    q: string;
    options: string[];
    answer: number;
    explanation: string;
  }[];
  level: CefrLevel;
  createdAt: string;
}

export interface SpeakingSessionRow {
  id?: number;
  userId: string;
  scenario: string;
  transcript: { role: "user" | "assistant"; text: string; corrections?: unknown[] }[];
  corrections: { original: string; corrected: string; explanation: string }[];
  scores: Record<string, number>;
  createdAt: string;
}

export interface ErrorRecordRow {
  id?: number;
  userId: string;
  type: string;
  original: string;
  correction: string;
  explanation: string;
  source: string;
  reviewed: boolean;
  createdAt: string;
}

export interface PlacementSessionRow {
  id: string;
  userId: string;
  answers: unknown[];
  skillStats: Record<string, unknown>;
  currentDifficulty: number;
  currentSkillIndex: number;
  questionCount: number;
  completed: boolean;
  createdAt: string;
}

export type KnowledgePointRow = KnowledgePoint;
export type SkillStateRow = SkillState;

export interface QuestionHistoryRow {
  id?: number;
  userId: string;
  skill: Skill;
  fingerprint: string;
  kpId: string;
  prompt: string;
  correct: boolean;
  createdAt: string;
}

export interface QuestionCacheRow {
  id: string; // `${userId}|${skill}`
  userId: string;
  skill: Skill;
  target: number;
  questions: PracticeQuestion[];
  createdAt: string;
}

class LinguaLoopDB extends Dexie {
  users!: Table<UserRow, string>;
  profiles!: Table<ProfileRow, string>;
  vocabulary!: Table<VocabRow, number>;
  userVocabulary!: Table<UserVocabRow, number>;
  learningRecords!: Table<LearningRecordRow, number>;
  learningTasks!: Table<LearningTaskRow, string>;
  readingMaterials!: Table<ReadingMaterialRow, number>;
  listeningMaterials!: Table<ListeningMaterialRow, number>;
  speakingSessions!: Table<SpeakingSessionRow, number>;
  errorRecords!: Table<ErrorRecordRow, number>;
  placementSessions!: Table<PlacementSessionRow, string>;
  knowledgePoints!: Table<KnowledgePointRow, string>;
  skillStates!: Table<SkillStateRow, string>;
  questionHistory!: Table<QuestionHistoryRow, number>;
  questionCache!: Table<QuestionCacheRow, string>;

  constructor() {
    super("lingualoop");
    this.version(1).stores({
      users: "id, email",
      profiles: "userId",
      vocabulary: "++id, word, cefrLevel",
      userVocabulary: "++id, [userId+wordId], userId, nextReviewAt",
      learningRecords: "++id, userId, createdAt",
      learningTasks: "id, [userId+date], userId, date",
      readingMaterials: "++id, userId",
      listeningMaterials: "++id, userId",
      speakingSessions: "++id, userId",
      errorRecords: "++id, userId, reviewed",
      placementSessions: "id, userId",
    });
    // v2：自适应学习（知识点掌握度、能力状态、题目指纹、预生成题目缓存）。
    // 只新增表，旧表和旧数据原样保留。
    this.version(2).stores({
      knowledgePoints: "id, userId, [userId+skill], nextReviewAt",
      skillStates: "id, userId",
      questionHistory: "++id, userId, [userId+skill], [userId+fingerprint], createdAt",
      questionCache: "id, userId",
    });
  }
}

export const db = new LinguaLoopDB();

export function todayStr(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function nowIso(): string {
  return new Date().toISOString();
}

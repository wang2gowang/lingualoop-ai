export type CefrLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

export type Skill =
  | "vocabulary"
  | "listening"
  | "reading"
  | "speaking"
  | "writing"
  | "grammar";

export type TaskType =
  | "vocabulary"
  | "reading"
  | "listening"
  | "speaking"
  | "review"
  | "writing"
  | "practice";

export type TaskStatus = "pending" | "in_progress" | "completed";

export interface SkillScores {
  vocabulary: CefrLevel;
  listening: CefrLevel;
  reading: CefrLevel;
  speaking: CefrLevel;
  writing: CefrLevel;
  grammar: CefrLevel;
}

export interface UserProfile {
  userId: string;
  displayName: string;
  email: string;
  skills: SkillScores;
  overallLevel: CefrLevel;
  interests: string[];
  dailyMinutes: number;
  streakDays: number;
  lastStudyDate: string | null;
  placementCompleted: boolean;
  masteredWordsEstimate: number;
  weakGrammar: string[];
  reportSummary: string | null;
}

export interface PlacementQuestion {
  id: string;
  skill: Skill;
  difficulty: number; // 1-6 maps roughly to A1-C2
  prompt: string;
  promptZh?: string;
  options?: string[];
  correctIndex?: number;
  type: "mcq" | "open" | "listening" | "speaking";
  listeningText?: string;
  sampleAnswer?: string;
  grammarTopic?: string;
  word?: string;
}

export interface DailyTask {
  id: string;
  type: TaskType;
  title: string;
  description: string;
  status: TaskStatus;
  estimatedMinutes: number;
  payload: Record<string, unknown>;
}

export interface VocabCard {
  id: number;
  word: string;
  phonetic: string;
  meaningZh: string;
  meaningEn: string;
  example: string;
  collocations: string;
  cefrLevel: CefrLevel;
  topic: string;
  mastery?: number;
  nextReviewAt?: string | null;
  favorite?: boolean;
}

export interface ReadingMaterial {
  id: number;
  title: string;
  content: string;
  translation: string;
  sentences: { en: string; zh: string }[];
  keyVocab: { word: string; meaning: string }[];
  phrases: { phrase: string; meaning: string }[];
  grammarNotes: string[];
  questions: { q: string; options: string[]; answer: number; explanation: string }[];
  level: CefrLevel;
  topic: string;
}

export interface ListeningMaterial {
  id: number;
  title: string;
  script: string;
  translation: string;
  keyVocab: { word: string; meaning: string }[];
  questions: { q: string; options: string[]; answer: number; explanation: string }[];
  level: CefrLevel;
}

export interface SpeakingCorrection {
  original: string;
  corrected: string;
  explanation: string;
}

export interface SpeakingTurn {
  role: "user" | "assistant";
  text: string;
  corrections?: SpeakingCorrection[];
}

/** 掌握状态：未学 / 学习中 / 基本掌握 / 完全掌握 */
export type MasteryStatus = "new" | "learning" | "familiar" | "mastered";

export type PracticeKind = "mcq" | "write" | "speak";

/** 自适应练习中的一道题（AI 生成或本地题库生成，结构一致） */
export interface PracticeQuestion {
  id: string;
  skill: Skill;
  kind: PracticeKind;
  /** 知识点 id，例如 vocab:weather、grammar:past-simple、reading:detail */
  kpId: string;
  kpLabel: string;
  /** 难度 1.0–6.99，整数部分对应 A1–C2，小数部分为子级 */
  difficulty: number;
  prompt: string;
  instructionZh?: string;
  passage?: string;
  audioText?: string;
  options?: string[];
  answerIndex?: number;
  /** 写作/口语参考答案 */
  sampleAnswer?: string;
  /** 口语跟读目标句 */
  targetText?: string;
  /** 写作/翻译评分关键词 */
  keywords?: string[];
  explanationZh: string;
  source: "ai" | "local";
  fingerprint: string;
  isRetry?: boolean;
  isRemedial?: boolean;
  /** 本地题库耗尽、不得不重复旧题时为 true */
  repeated?: boolean;
}

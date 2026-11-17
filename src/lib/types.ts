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
  | "writing";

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

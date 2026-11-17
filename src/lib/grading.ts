import { chatJson } from "./ai";
import type { SpeakingCorrection } from "./types";

// 规则按「由具体到宽泛」排序：命中后作用在已修正的文本上，
// 因此 "yesterday I go" 这类更具体的规则必须先跑，才能给出更贴切的解释。
const COMMON_FIXES: [RegExp, string, string][] = [
  [
    /\byesterday\s+i\s+go\b/i,
    "Yesterday I went",
    "Yesterday 表示过去，动词用过去式 went。",
  ],
  [
    /\bI go\b/i,
    "I went",
    "描述过去时，go 应改为 went。",
  ],
  [
    /\bshe go\b/i,
    "she goes",
    "第三人称单数一般现在时，go 应变为 goes。",
  ],
  [
    /\bhe don't\b/i,
    "he doesn't",
    "第三人称单数用 doesn't。",
  ],
  [
    /\bi is\b/i,
    "I am",
    "I 后面用 am，不是 is。",
  ],
  [
    /\bvery much like\b/i,
    "like ... very much",
    "更自然的语序是 like something very much。",
  ],
];

/** 替换时保留被匹配片段的句首大小写，避免把 "She go" 改成小写的 "she goes"。 */
function keepCase(replacement: string) {
  return (match: string) =>
    /^[A-Z]/.test(match)
      ? replacement.charAt(0).toUpperCase() + replacement.slice(1)
      : replacement;
}

export function ruleBasedCorrections(text: string): SpeakingCorrection[] {
  const raw = text.trim();
  if (!raw) return [];

  // 串联式修正：所有规则滚动作用在同一份文本上，后一条看到的是前一条的结果。
  // 旧实现让每条规则都独立套原文，会把同一处错误重复报告两次、互相覆盖，
  // 还会让每句写出多条 error_records 并触发重复扣分。
  let current = raw;
  const corrections: SpeakingCorrection[] = [];

  for (const [re, correctedPart, explanation] of COMMON_FIXES) {
    if (!re.test(current)) continue;
    const next = current.replace(re, keepCase(correctedPart));
    if (next === current) continue;
    corrections.push({ original: current, corrected: next, explanation });
    current = next;
  }

  // Missing capital letter at start
  if (/^[a-z]/.test(current)) {
    corrections.push({
      original: current,
      corrected: current.charAt(0).toUpperCase() + current.slice(1),
      explanation: "句子开头通常需要大写。",
    });
  }

  return corrections.slice(0, 3);
}

export function scoreOpenResponse(
  text: string,
  sampleAnswer?: string
): { correct: boolean; score: number; feedback: string } {
  const t = text.trim();
  if (t.length < 3) {
    return { correct: false, score: 0, feedback: "回答太短，请多说几句。" };
  }

  const words = t.split(/\s+/).filter(Boolean);
  let score = Math.min(1, words.length / 8);

  // Heuristic: presence of verbs / basic structure
  if (/\b(i|my|we|he|she|they|it)\b/i.test(t)) score += 0.1;
  if (/[.!?]$/.test(t)) score += 0.05;

  const corrections = ruleBasedCorrections(t);
  if (corrections.length >= 2) score -= 0.25;
  else if (corrections.length === 1) score -= 0.1;

  if (sampleAnswer) {
    const sampleWords = new Set(
      sampleAnswer.toLowerCase().split(/\W+/).filter((w) => w.length > 2)
    );
    const overlap = words.filter((w) =>
      sampleWords.has(w.toLowerCase())
    ).length;
    if (overlap >= 2) score += 0.15;
  }

  score = Math.max(0, Math.min(1, score));
  const correct = score >= 0.45;
  return {
    correct,
    score,
    feedback: correct
      ? "表达基本清楚，继续保持。"
      : "可以再补充完整句子，注意时态和主谓一致。",
  };
}

export async function gradeSpeakingOrWriting(
  text: string,
  context: string
): Promise<{
  score: number;
  correct: boolean;
  feedback: string;
  corrections: SpeakingCorrection[];
  source: "ai" | "fallback";
}> {
  const fallback = () => {
    const corrections = ruleBasedCorrections(text);
    const graded = scoreOpenResponse(text);
    return {
      score: graded.score,
      correct: graded.correct,
      feedback: graded.feedback,
      corrections,
    };
  };

  const { data, source } = await chatJson(
    "You are an English teacher. Grade a learner response. Return JSON with score (0-1), correct (boolean), feedback (Chinese short), corrections (array of {original, corrected, explanation in Chinese}).",
    `Context: ${context}\nLearner: ${text}`,
    fallback
  );

  return { ...data, source };
}

export async function generateSpeakingReply(
  scenario: string,
  level: string,
  history: { role: string; text: string }[],
  userText: string
): Promise<{
  reply: string;
  corrections: SpeakingCorrection[];
  source: "ai" | "fallback";
}> {
  const corrections = ruleBasedCorrections(userText);

  const fallbackReplies: Record<string, string[]> = {
    日常聊天: [
      "Nice! What did you do today?",
      "That sounds good. How was your morning?",
      "Interesting! Tell me more.",
    ],
    餐厅点餐: [
      "Sure. Would you like anything to drink?",
      "Great choice. Do you want a dessert?",
      "Okay. Is that for here or to go?",
    ],
    机场交流: [
      "Your gate is B12. Do you need help with your luggage?",
      "Please show your passport. Have a nice flight!",
      "The flight is on time. Boarding starts in twenty minutes.",
    ],
    旅行: [
      "Where would you like to go next?",
      "That place is beautiful. Did you take any photos?",
      "How long will you stay there?",
    ],
    工作面试: [
      "Thank you. Can you tell me about your strengths?",
      "Interesting experience. Why do you want this job?",
      "How do you handle challenges at work?",
    ],
    商务讨论: [
      "Good point. What is the timeline for this project?",
      "I agree. Should we schedule another meeting?",
      "Let's discuss the budget next.",
    ],
    自由聊天: [
      "That is interesting. What do you think about it?",
      "I see. Can you give an example?",
      "Thanks for sharing. What else is on your mind?",
    ],
  };

  const pool = fallbackReplies[scenario] || fallbackReplies["自由聊天"];
  const reply = pool[history.length % pool.length];

  const { data, source } = await chatJson<{
    reply: string;
    corrections: SpeakingCorrection[];
  }>(
    `You are a friendly English conversation partner for a ${level} learner in scenario: ${scenario}. Keep language at ${level}. Correct major errors briefly in Chinese explanations, then continue the conversation in English. Return JSON: { reply, corrections: [{original, corrected, explanation}] }.`,
    `History: ${JSON.stringify(history.slice(-6))}\nUser: ${userText}`,
    () => ({ reply, corrections })
  );

  return { reply: data.reply, corrections: data.corrections || [], source };
}

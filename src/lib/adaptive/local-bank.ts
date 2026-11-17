/**
 * 本地题库出题（未配置 AI 或 AI 失败时使用）。
 * 按目标难度从参数化模板中组合题目，用题目指纹避免重复。
 */

import type { CefrLevel, PracticeQuestion, Skill } from "../types";
import { GRAMMAR_POINTS, grammarPointByKey } from "./bank-grammar";
import {
  listeningTexts,
  readingTexts,
  SPEAKING_QUESTIONS,
  SUBSKILL_LABELS,
  writingPrompts,
  type TextItem,
} from "./bank-texts";
import { clampDiff, levelToDiff, questionFingerprint, rng, shuffle } from "./engine";

export interface VocabLite {
  id?: number;
  word: string;
  meaningZh: string;
  meaningEn: string;
  example: string;
  cefrLevel: CefrLevel;
}

export interface FocusPoint {
  kpId: string;
  label: string;
  level: number;
  lastWrong?: PracticeQuestion | null;
}

type Rand = () => number;

let idCounter = 0;
function newId(): string {
  idCounter += 1;
  const rand = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2);
  return `q-${Date.now().toString(36)}-${idCounter}-${rand.slice(0, 8)}`;
}

function finalize(q: Omit<PracticeQuestion, "id" | "fingerprint" | "source">): PracticeQuestion {
  const full = { ...q, id: newId(), source: "local" as const, fingerprint: "" , difficulty: clampDiff(q.difficulty) };
  full.fingerprint = questionFingerprint(full);
  return full;
}

/** options[0] 是正确答案；打乱后返回带 answerIndex 的结构。重复选项返回 null。 */
function mcq(correct: string, distractors: string[], rand: Rand) {
  const all = [correct, ...distractors.filter((d) => d && d !== correct)];
  const uniq = Array.from(new Set(all.map((x) => x.trim())));
  if (uniq.length < 3) return null;
  const opts = shuffle(uniq.slice(0, 4), rand);
  return { options: opts, answerIndex: opts.indexOf(correct.trim()) };
}

export function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function vocabKpId(word: string) {
  return `vocab:${slug(word)}`;
}

function wordDiff(w: VocabLite) {
  return levelToDiff(w.cefrLevel) + 0.3;
}

// ---------------------------------------------------------------- 各题型候选

function vocabCandidates(vocab: VocabLite[], target: number, rand: Rand, onlyKp?: string): PracticeQuestion[] {
  const out: PracticeQuestion[] = [];
  const pool = vocab.filter((w) =>
    onlyKp ? vocabKpId(w.word) === onlyKp : Math.abs(wordDiff(w) - target) <= 1.3
  );
  for (const w of pool) {
    const base = wordDiff(w);
    const same = vocab.filter((x) => x.word !== w.word && Math.abs(wordDiff(x) - base) <= 1.2);
    const others = shuffle(same.length >= 3 ? same : vocab.filter((x) => x.word !== w.word), rand).slice(0, 3);
    const kpId = vocabKpId(w.word);
    const kpLabel = w.word;
    const z = mcq(w.meaningZh, others.map((o) => o.meaningZh), rand);
    if (z)
      out.push(finalize({ skill: "vocabulary", kind: "mcq", kpId, kpLabel, difficulty: base - 0.3, prompt: `“${w.word}” 的中文意思是？`, ...z, explanationZh: `${w.word}：${w.meaningZh}（${w.meaningEn}）。例句：${w.example}` }));
    const e = mcq(w.word, others.map((o) => o.word), rand);
    if (e)
      out.push(finalize({ skill: "vocabulary", kind: "mcq", kpId, kpLabel, difficulty: base, prompt: `「${w.meaningZh}」对应的英文单词是？`, ...e, explanationZh: `${w.meaningZh} = ${w.word}。例句：${w.example}` }));
    const d = mcq(w.word, others.map((o) => o.word), rand);
    if (d && w.meaningEn)
      out.push(finalize({ skill: "vocabulary", kind: "mcq", kpId, kpLabel, difficulty: base + 0.3, prompt: `Which word means: “${w.meaningEn}”?`, ...d, explanationZh: `“${w.meaningEn}” 指的是 ${w.word}（${w.meaningZh}）。` }));
    const re = new RegExp(`\\b${w.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    if (w.example && re.test(w.example)) {
      const c = mcq(w.word, others.map((o) => o.word), rand);
      if (c)
        out.push(finalize({ skill: "vocabulary", kind: "mcq", kpId, kpLabel, difficulty: base + 0.6, prompt: `Choose the word that best completes the sentence:\n${w.example.replace(re, "_____")}`, ...c, explanationZh: `完整句子：${w.example}（${w.word}：${w.meaningZh}）` }));
    }
  }
  return out;
}

function grammarCandidates(target: number, rand: Rand, onlyKp?: string, variants = 6): PracticeQuestion[] {
  const out: PracticeQuestion[] = [];
  const points = GRAMMAR_POINTS.filter((g) =>
    onlyKp ? `grammar:${g.key}` === onlyKp : Math.abs(g.difficulty - target) <= 1.5
  );
  for (const g of points) {
    for (let i = 0; i < variants; i++) {
      const item = g.gen(rand);
      const m = mcq(item.answer, item.distractors, rand);
      if (!m) continue;
      out.push(
        finalize({
          skill: "grammar",
          kind: "mcq",
          kpId: `grammar:${g.key}`,
          kpLabel: g.label,
          difficulty: g.difficulty + (rand() - 0.5) * 0.3,
          prompt: `选择正确的选项填空：\n${item.sentence}`,
          ...m,
          explanationZh: `${item.explanationZh} 完整句子：${item.sentence.replace("___", item.answer)}`,
        })
      );
    }
  }
  return out;
}

function textCandidates(skill: "reading" | "listening", texts: TextItem[], rand: Rand): PracticeQuestion[] {
  const out: PracticeQuestion[] = [];
  for (const t of texts) {
    for (const q of t.questions) {
      const m = mcq(q.options[0], q.options.slice(1), rand);
      if (!m) continue;
      const kpId = `${skill}:${q.sub}`;
      const label = (skill === "reading" ? "阅读·" : "听力·") + (SUBSKILL_LABELS[q.sub] || q.sub);
      out.push(
        finalize({
          skill,
          kind: "mcq",
          kpId,
          kpLabel: label,
          difficulty: t.difficulty + (q.sub === "inference" || q.sub === "vocab-in-context" ? 0.3 : 0),
          prompt: q.q,
          ...(skill === "reading" ? { passage: t.text } : { audioText: t.text, instructionZh: "先点「播放音频」听一遍（可重复播放），再回答问题。" }),
          ...m,
          explanationZh: q.explanationZh + (skill === "listening" ? `\n听力原文：${t.text}` : ""),
        })
      );
    }
  }
  return out;
}

function writingCandidates(target: number): PracticeQuestion[] {
  return writingPrompts()
    .filter((p) => Math.abs(p.difficulty - target) <= 1.3)
    .map((p) =>
      finalize({
        skill: "writing",
        kind: "write",
        kpId: p.type === "translate" ? "writing:translate" : "writing:short-answer",
        kpLabel: p.type === "translate" ? "中译英句子" : "短文表达",
        difficulty: p.difficulty,
        prompt: p.prompt,
        instructionZh: p.promptZh,
        sampleAnswer: p.sample,
        keywords: p.keywords,
        explanationZh: `参考答案：${p.sample}`,
      })
    );
}

function speakingCandidates(vocab: VocabLite[], target: number, rand: Rand): PracticeQuestion[] {
  const out: PracticeQuestion[] = [];
  for (const w of vocab) {
    const d = wordDiff(w);
    if (!w.example || Math.abs(d - target) > 1.2) continue;
    out.push(
      finalize({
        skill: "speaking",
        kind: "speak",
        kpId: "speaking:read-aloud",
        kpLabel: "跟读与发音",
        difficulty: d - 0.2,
        prompt: w.example,
        targetText: w.example,
        instructionZh: "先听示范，再点麦克风大声读出下面的句子（不支持语音识别时可直接输入）。",
        explanationZh: `目标句：${w.example}`,
      })
    );
  }
  for (const g of GRAMMAR_POINTS) {
    if (Math.abs(g.difficulty - target) > 1.2) continue;
    const item = g.gen(rand);
    const sentence = item.sentence.replace("___", item.answer).replace(/\s*\([^)]*\)\s*$/, "");
    if (sentence.includes("→")) continue;
    out.push(
      finalize({
        skill: "speaking",
        kind: "speak",
        kpId: "speaking:read-aloud",
        kpLabel: "跟读与发音",
        difficulty: g.difficulty,
        prompt: sentence,
        targetText: sentence,
        instructionZh: "先听示范，再点麦克风大声读出下面的句子（不支持语音识别时可直接输入）。",
        explanationZh: `目标句：${sentence}。${item.explanationZh}`,
      })
    );
  }
  for (const [d, q, sample] of SPEAKING_QUESTIONS) {
    if (Math.abs(d - target) > 1.3) continue;
    out.push(
      finalize({
        skill: "speaking",
        kind: "speak",
        kpId: "speaking:answer",
        kpLabel: "口头回答问题",
        difficulty: d,
        prompt: q,
        sampleAnswer: sample,
        instructionZh: "用英语口头回答问题，尽量说完整的 2–3 句话。",
        explanationZh: `参考回答：${sample}`,
      })
    );
  }
  return out;
}

export function buildCandidates(
  skill: Skill,
  target: number,
  vocab: VocabLite[],
  rand: Rand,
  onlyKp?: string
): PracticeQuestion[] {
  switch (skill) {
    case "vocabulary":
      return vocabCandidates(vocab, target, rand, onlyKp);
    case "grammar":
      return grammarCandidates(target, rand, onlyKp);
    case "reading":
      return textCandidates("reading", readingTexts(target, rand), rand);
    case "listening":
      return textCandidates("listening", listeningTexts(target, rand), rand);
    case "writing":
      return writingCandidates(target);
    case "speaking":
      return speakingCandidates(vocab, target, rand);
  }
}

export interface LocalGenInput {
  skill: Skill;
  target: number;
  count: number;
  focus: FocusPoint[];
  seen: Set<string>;
  vocab: VocabLite[];
  seed?: number;
}

/**
 * 生成一组题：约一半给待巩固知识点（错题/到期/薄弱），其余为目标难度附近的新题。
 * 题目指纹在 seen 中的会被跳过；实在不够才重复旧题（标记 repeated）。
 */
export function generateLocalQuestions(input: LocalGenInput): PracticeQuestion[] {
  const rand = rng(input.seed ?? Date.now());
  const { skill, target, count, seen } = input;
  const picked: PracticeQuestion[] = [];
  const used = new Set<string>();
  const take = (q: PracticeQuestion) => {
    picked.push(q);
    used.add(q.fingerprint);
  };

  // 1) 待巩固知识点
  const focusSlots = Math.ceil(count / 2);
  for (const f of input.focus.slice(0, focusSlots)) {
    let cands = buildCandidates(skill, Math.min(target, f.level), input.vocab, rand, skill === "vocabulary" || skill === "grammar" ? f.kpId : undefined);
    cands = cands.filter((q) => q.kpId === f.kpId && !used.has(q.fingerprint));
    const fresh = cands.filter((q) => !seen.has(q.fingerprint));
    const pool = fresh.length ? fresh : cands;
    if (!pool.length) continue;
    const goal = Math.min(target, f.level);
    pool.sort((a, b) => Math.abs(a.difficulty - goal) - Math.abs(b.difficulty - goal));
    const q = pool[Math.floor(rand() * Math.min(3, pool.length))];
    take(fresh.length ? q : { ...q, repeated: true });
  }

  // 2) 新题：目标难度附近，知识点尽量分散
  const all = buildCandidates(skill, target, input.vocab, rand).filter((q) => !used.has(q.fingerprint));
  const fresh = shuffle(all.filter((q) => !seen.has(q.fingerprint)), rand);
  const spread = [0, -0.3, 0.3, -0.15, 0.15, 0.45, -0.45];
  const kpCount = new Map<string, number>();
  for (const q of picked) kpCount.set(q.kpId, (kpCount.get(q.kpId) || 0) + 1);
  let i = 0;
  while (picked.length < count && fresh.length) {
    const goal = target + spread[i % spread.length];
    i += 1;
    fresh.sort((a, b) => {
      const pa = Math.abs(a.difficulty - goal) + (kpCount.get(a.kpId) || 0) * 0.35;
      const pb = Math.abs(b.difficulty - goal) + (kpCount.get(b.kpId) || 0) * 0.35;
      return pa - pb;
    });
    const q = fresh.shift()!;
    if (used.has(q.fingerprint)) continue;
    take(q);
    kpCount.set(q.kpId, (kpCount.get(q.kpId) || 0) + 1);
  }

  // 3) 题库耗尽：重复做过的题
  if (picked.length < count) {
    const old = shuffle(all.filter((q) => !used.has(q.fingerprint)), rand);
    for (const q of old) {
      if (picked.length >= count) break;
      take({ ...q, repeated: true });
    }
  }
  return picked.slice(0, count);
}

/** 连续答错后插入的同类基础题：同知识点、难度更低 */
export function generateRemedial(
  wrong: PracticeQuestion,
  vocab: VocabLite[],
  seen: Set<string>,
  seed = Date.now()
): PracticeQuestion | null {
  const rand = rng(seed);
  const goal = clampDiff(wrong.difficulty - 0.8);
  const onlyKp = wrong.skill === "vocabulary" || wrong.skill === "grammar" ? wrong.kpId : undefined;
  let cands = buildCandidates(wrong.skill, goal, vocab, rand, onlyKp).filter(
    (q) => q.fingerprint !== wrong.fingerprint && q.difficulty <= wrong.difficulty + 0.05
  );
  const sameKp = cands.filter((q) => q.kpId === wrong.kpId);
  if (sameKp.length) cands = sameKp;
  if (!cands.length) {
    cands = buildCandidates(wrong.skill, goal, vocab, rand).filter((q) => q.fingerprint !== wrong.fingerprint);
  }
  if (!cands.length) return null;
  const fresh = cands.filter((q) => !seen.has(q.fingerprint));
  const pool = fresh.length ? fresh : cands;
  pool.sort((a, b) => a.difficulty - b.difficulty);
  return { ...pool[0], isRemedial: true };
}

export function grammarLabel(kpId: string): string | undefined {
  return grammarPointByKey(kpId.replace(/^grammar:/, ""))?.label;
}

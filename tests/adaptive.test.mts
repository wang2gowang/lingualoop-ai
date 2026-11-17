/**
 * 自适应学习端到端测试：npm test
 * - 使用 fake-indexeddb 模拟手机里的 IndexedDB
 * - 先用旧版（v1）结构写入老数据，再加载新代码，验证迁移不丢数据
 * - 模拟 AI 接口：正常返回 / 返回含非法题目 / 500 / 网络错误 / 非 JSON
 */
import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { test } from "node:test";
import Dexie from "dexie";

// ---- 浏览器环境垫片
const store = new Map<string, string>();
const g = globalThis as unknown as Record<string, unknown>;
g.localStorage = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
};
g.window = globalThis;

const SECRET = "sk-test-SECRET-abcdef123456";
const logs: string[] = [];
const origWarn = console.warn;
console.warn = (...args: unknown[]) => {
  logs.push(args.map(String).join(" "));
};

const realFetch = globalThis.fetch;
type FetchMode = "ok" | "mixed-invalid" | "500" | "network" | "garbage" | "abort";
let fetchMode: FetchMode = "ok";
let fetchCalls = 0;
let lastAuth = "";

function aiQuestionsFor(skill: string, n: number) {
  const qs: unknown[] = [];
  for (let i = 0; i < n; i++) {
    const uniq = `${skill}-${i}-${Math.random().toString(36).slice(2, 7)}`;
    if (skill === "grammar")
      qs.push({ kpId: "grammar:past-simple", kpLabel: "一般过去时", difficulty: 2.2, prompt: `选择正确的选项填空：Yesterday I ___ to the park (${uniq}).`, options: ["go", "went", "gone", "going"], answerIndex: 1, explanationZh: "yesterday 用过去式 went。" });
    else if (skill === "writing")
      qs.push({ kpId: "writing:translate", kpLabel: "中译英", difficulty: 2.5, prompt: `我昨天去了公园。(${uniq})`, instructionZh: "翻译成英文", sampleAnswer: "I went to the park yesterday.", keywords: ["went", "park", "yesterday"] });
    else
      qs.push({ kpId: "vocab:weather", kpLabel: "weather", difficulty: 2.3, prompt: `“weather” 的中文意思是？ (${uniq})`, options: ["天气", "时间", "机场", "消息"], answerIndex: 0, explanationZh: "weather = 天气" });
  }
  return qs;
}

g.fetch = async (url: string, init?: { headers?: Record<string, string>; body?: string }) => {
  fetchCalls += 1;
  lastAuth = init?.headers?.Authorization || "";
  const body = JSON.parse(init?.body || "{}");
  const userMsg: string = body.messages?.[1]?.content || "";
  const skill = /Skill: (\w+)/.exec(userMsg)?.[1] || "vocabulary";
  const count = Number(/Generate (\d+) NEW/.exec(userMsg)?.[1] || 8);
  if (fetchMode === "network") throw new TypeError("fetch failed: connect ECONNREFUSED " + SECRET);
  if (fetchMode === "abort") {
    const e = new Error("aborted");
    e.name = "AbortError";
    throw e;
  }
  if (fetchMode === "500")
    return new Response(`{"error":"Incorrect API key provided: ${SECRET}"}`, { status: 500 });
  let content: string;
  if (fetchMode === "garbage") content = "Sure! Here are your questions: ...";
  else if (/grading a Chinese learner/.test(body.messages?.[0]?.content || ""))
    content = JSON.stringify({ score: 0.9, correct: true, feedback: "很好", corrections: [] });
  else {
    const qs = aiQuestionsFor(skill, count);
    if (fetchMode === "mixed-invalid") {
      qs.push({ kpId: "grammar:x", prompt: "bad", options: ["a", "a", "b"], answerIndex: 5 }); // 不合法
      qs.push({ hello: "world" });
    }
    content = JSON.stringify({ questions: qs });
  }
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
};

// ---- 1) 先写入旧版数据库（v1）
const OLD_USER = "user-old-1";
{
  const old = new Dexie("lingualoop");
  old.version(1).stores({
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
  await old.open();
  await old.table("users").add({ id: OLD_USER, email: "old@test.com", passwordHash: "x", salt: "y", displayName: "老用户", createdAt: new Date().toISOString() });
  await old.table("profiles").add({
    userId: OLD_USER, vocabularyLevel: "A2", listeningLevel: "A2", readingLevel: "B1", speakingLevel: "A2", writingLevel: "A2", grammarLevel: "A2", overallLevel: "A2",
    interests: ["旅行"], dailyMinutes: 30, streakDays: 3, lastStudyDate: null, placementCompleted: true, masteredWordsEstimate: 1200, weakGrammar: ["一般过去时", "现在完成时"], reportSummary: "旧报告", updatedAt: new Date().toISOString(),
  });
  const wid = await old.table("vocabulary").add({ word: "weather", phonetic: "", meaningZh: "天气", meaningEn: "conditions outdoors", example: "The weather is nice today.", collocations: "", cefrLevel: "A2", topic: "生活" });
  await old.table("userVocabulary").add({ userId: OLD_USER, wordId: wid, mastery: 3, stability: 0.6, correctCount: 4, wrongCount: 1, reviewCount: 5, lastReviewedAt: null, nextReviewAt: "2020-01-01", favorite: true });
  await old.table("errorRecords").add({ userId: OLD_USER, type: "speaking", original: "I go yesterday", correction: "I went yesterday", explanation: "过去时", source: "speaking", reviewed: false, createdAt: new Date().toISOString() });
  old.close();
}

// ---- 2) 加载新代码
const engine = await import("../src/lib/adaptive/engine");
const local = await import("../src/lib/adaptive/local-bank");
const { db } = await import("../src/lib/db");
const practice = await import("../src/lib/adaptive/practice");
const plan = await import("../src/lib/plan");
const { ensureSeeded } = await import("../src/lib/profile");
const { saveAiSettings } = await import("../src/lib/ai-settings");
const { redactSecrets, requestChat } = await import("../src/lib/ai");

test("迁移：旧数据保留，新表可用，老单词记录导入为知识点", async () => {
  await ensureSeeded();
  assert.equal(db.verno, 2);
  const u = await db.users.get(OLD_USER);
  assert.equal(u?.displayName, "老用户");
  const p = await db.profiles.get(OLD_USER);
  assert.equal(p?.readingLevel, "B1");
  assert.equal(await db.userVocabulary.where("userId").equals(OLD_USER).count(), 1);
  assert.equal(await db.errorRecords.count(), 1);
  assert.ok((await db.vocabulary.count()) > 120, "词库应已扩充");
  assert.equal(await db.vocabulary.where("word").equals("weather").count(), 1, "不应重复插入已有单词");
  await practice.ensureLearnerModel(OLD_USER);
  const kp = await db.knowledgePoints.get(`${OLD_USER}|vocab:weather`);
  assert.ok(kp, "weather 应导入为词汇知识点");
  assert.equal(kp!.srsStage, 3);
  const g1 = await db.knowledgePoints.get(`${OLD_USER}|grammar:past-simple`);
  assert.equal(g1?.status, "learning", "薄弱语法应导入为学习中");
  const st = await db.skillStates.get(`${OLD_USER}|reading`);
  assert.ok(st && st.ability >= 3 && st.ability < 4, "阅读能力应按 B1 初始化");
});

test("引擎：模拟学习者，正确率稳定在 70–85%，能力估计收敛", () => {
  for (const trueAbility of [1.8, 3.5, 5.2]) {
    let st = engine.initSkillState("sim", "grammar", "B1");
    const rand = engine.rng(42);
    const hits: number[] = [];
    for (let i = 0; i < 400; i++) {
      const d = engine.targetDifficulty(st) + (rand() - 0.5) * 0.3;
      const p = engine.expectedCorrect(trueAbility, d);
      const ok = rand() < p;
      hits.push(ok ? 1 : 0);
      st = engine.updateSkillState(st, d, ok).state;
    }
    const last = hits.slice(-200);
    const acc = last.reduce((a, b) => a + b, 0) / last.length;
    console.log(`  真实能力 ${trueAbility} → 估计 ${st.ability.toFixed(2)}，后 200 题正确率 ${(acc * 100).toFixed(1)}%`);
    assert.ok(acc >= 0.68 && acc <= 0.87, `正确率 ${acc} 不在目标区间`);
    assert.ok(Math.abs(st.ability - trueAbility) < 0.8, `能力估计 ${st.ability} 偏离 ${trueAbility}`);
  }
});

test("引擎：连续答对升难度、连续答错降难度并要求补救", () => {
  let st = engine.initSkillState("u", "vocabulary", "B1");
  const t0 = engine.targetDifficulty(st);
  let r = engine.updateSkillState(st, t0, true);
  r = engine.updateSkillState(r.state, t0, true);
  r = engine.updateSkillState(r.state, t0, true);
  assert.equal(r.step, "up");
  assert.ok(engine.targetDifficulty(r.state) > t0);
  st = r.state;
  r = engine.updateSkillState(st, t0, false);
  assert.equal(r.needRemedial, false);
  r = engine.updateSkillState(r.state, t0, false);
  assert.equal(r.step, "down");
  assert.equal(r.needRemedial, true);
});

test("知识点：同一天刷题不能完全掌握，需通过间隔复习", () => {
  let kp = engine.newKnowledgePoint("u", "grammar", "grammar:past-simple", "一般过去时", 2.1);
  const q = { difficulty: 2.1 };
  for (let i = 0; i < 10; i++) kp = engine.updateKnowledgePoint(kp, q, true, "2026-01-01");
  assert.notEqual(kp.status, "mastered");
  assert.equal(kp.srsStage, 1);
  assert.equal(kp.nextReviewAt, "2026-01-02");
  for (const day of ["2026-01-02", "2026-01-05", "2026-01-12"]) {
    kp = engine.updateKnowledgePoint(kp, q, true, day);
  }
  assert.equal(kp.status, "mastered");
  kp = engine.updateKnowledgePoint(kp, { difficulty: 2.1, prompt: "x", skill: "grammar" } as never, false, "2026-02-01");
  assert.equal(kp.status, "learning", "答错后应退回学习中");
  assert.equal(kp.nextReviewAt, "2026-02-01");
  assert.ok(kp.lastWrong, "应记录错题以便重做");
});

test("本地题库：六种题型各难度都能出题，结构合法，且多组不重复", async () => {
  const vocab = (await db.vocabulary.toArray()) as never[];
  const skills = ["vocabulary", "grammar", "reading", "listening", "writing", "speaking"] as const;
  for (const skill of skills) {
    for (const target of [1.3, 2.5, 3.6, 4.6, 5.6, 6.4]) {
      const qs = local.generateLocalQuestions({ skill, target, count: 6, focus: [], seen: new Set(), vocab, seed: 7 });
      assert.ok(qs.length >= 3, `${skill}@${target} 只出了 ${qs.length} 题`);
      for (const q of qs) {
        assert.equal(q.skill, skill);
        assert.ok(q.prompt && q.explanationZh && q.kpId.includes(":"));
        if (q.kind === "mcq") {
          assert.ok(q.options && q.options.length >= 3);
          assert.equal(new Set(q.options).size, q.options.length, "选项不能重复");
          assert.ok(q.answerIndex! >= 0 && q.answerIndex! < q.options.length);
        }
      }
    }
  }
  // 去重：连续 5 组语法题不重复
  const seen = new Set<string>();
  for (let i = 0; i < 5; i++) {
    const qs = local.generateLocalQuestions({ skill: "grammar", target: 2.5, count: 8, focus: [], seen, vocab, seed: 100 + i });
    for (const q of qs) {
      assert.ok(!seen.has(q.fingerprint), "出现重复题");
      seen.add(q.fingerprint);
    }
  }
  console.log(`  5 组语法题共 ${seen.size} 道，无重复`);
});

// ---- 数据层流程
const UID = "user-new-1";
async function makeUser() {
  await db.users.put({ id: UID, email: "new@test.com", passwordHash: "x", salt: "y", displayName: "新用户", createdAt: new Date().toISOString() });
  await db.profiles.put({
    userId: UID, vocabularyLevel: "A2", listeningLevel: "A2", readingLevel: "A2", speakingLevel: "A1", writingLevel: "A2", grammarLevel: "B1", overallLevel: "A2",
    interests: ["生活"], dailyMinutes: 30, streakDays: 0, lastStudyDate: null, placementCompleted: true, masteredWordsEstimate: 1200, weakGrammar: [], reportSummary: null, updatedAt: new Date().toISOString(),
  });
}

test("未配置 AI：本地出题、答错两次插入补救题、错题进复习、画像更新", async () => {
  store.clear();
  await makeUser();
  const b = await practice.startPracticeBatch(UID, "grammar", { count: 8, prefetch: false });
  assert.equal(b.source, "local");
  assert.equal(b.questions.length, 8);
  assert.equal(fetchCalls, 0, "未配置 AI 时不应请求网络");
  const q1 = b.questions[0];
  const q2 = b.questions[1];
  const wrong = (q: typeof q1) => ((q.answerIndex ?? 0) + 1) % (q.options?.length || 4);
  const r1 = await practice.submitPracticeAnswer(UID, q1, { selectedIndex: wrong(q1) });
  assert.equal(r1.correct, false);
  assert.equal(r1.remedial, undefined);
  const r2 = await practice.submitPracticeAnswer(UID, q2, { selectedIndex: wrong(q2) });
  assert.equal(r2.step, "down");
  assert.ok(r2.remedial, "连续答错应返回补救题");
  assert.ok(r2.remedial!.isRemedial);
  assert.ok(r2.remedial!.difficulty <= q2.difficulty + 0.05);
  const errs = await db.errorRecords.where("userId").equals(UID).toArray();
  assert.equal(errs.filter((e) => e.source === "practice").length, 2);
  // 答对多题，能力上升
  const before = (await db.skillStates.get(`${UID}|grammar`))!.ability;
  for (const q of b.questions.slice(2)) await practice.submitPracticeAnswer(UID, q, { selectedIndex: q.answerIndex });
  const after = (await db.skillStates.get(`${UID}|grammar`))!.ability;
  assert.ok(after > before, "连续答对后能力应上升");
  // 下一组：错题原题重做 + 不重复已做的题
  const b2 = await practice.startPracticeBatch(UID, "grammar", { count: 8, prefetch: false });
  assert.ok(b2.questions.some((q) => q.isRetry), "到期错题应重做");
  const done = new Set(b.questions.map((q) => q.fingerprint));
  const newOnes = b2.questions.filter((q) => !q.isRetry);
  assert.ok(newOnes.every((q) => !done.has(q.fingerprint)), "新题不应与做过的重复");
  const ov = await practice.getMasteryOverview(UID);
  const gram = ov.find((o) => o.skill === "grammar")!;
  assert.ok(gram.points.length > 0 && gram.answered >= 8);
});

test("写作/口语题本地评分", async () => {
  const b = await practice.startPracticeBatch(UID, "writing", { count: 4, prefetch: false });
  const w = b.questions[0];
  const good = await practice.submitPracticeAnswer(UID, w, { text: w.sampleAnswer });
  assert.equal(good.correct, true, "照参考答案写应判对");
  const bad = await practice.submitPracticeAnswer(UID, b.questions[1], { text: "no" });
  assert.equal(bad.correct, false);
  const s = await practice.startPracticeBatch(UID, "speaking", { count: 5, prefetch: false });
  const read = s.questions.find((q) => q.targetText)!;
  assert.ok(read, "应包含跟读题");
  const r = await practice.submitPracticeAnswer(UID, read, { text: read.targetText!.toLowerCase() });
  assert.equal(r.correct, true);
});

test("每日计划按薄弱度安排 + 再来一组", async () => {
  await db.learningTasks.where("userId").equals(UID).delete();
  const tasks = await plan.ensureDailyPlan(UID, "2030-01-01");
  assert.ok(tasks.length >= 4);
  assert.ok(tasks.some((t) => t.type === "review"));
  const total = tasks.reduce((a, t) => a + t.estimatedMinutes, 0);
  assert.ok(total >= 25 && total <= 36, `总时长 ${total}`);
  const practiceSkills = tasks.filter((t) => t.type === "practice").map((t) => t.payload.skill);
  console.log("  今日计划：", tasks.map((t) => `${t.title}(${t.estimatedMinutes}分)`).join("、"));
  // 口语最弱（A1），应排在计划里
  assert.ok(practiceSkills.includes("speaking") || tasks.some((t) => t.type === "speaking"));
  const extra = await plan.addExtraGroup(UID, "2030-01-01");
  assert.equal(extra.length, 2);
  assert.ok(extra.every((t) => t.title.startsWith("再来一组")));
});

test("配置 AI：生成新题并通过 zod 校验，不合法题被丢弃，Key 不进日志", async () => {
  saveAiSettings({ apiKey: SECRET, baseUrl: "https://example.test/v1", model: "test-model" });
  fetchMode = "mixed-invalid";
  fetchCalls = 0;
  logs.length = 0;
  const b = await practice.startPracticeBatch(UID, "vocabulary", { count: 6, prefetch: false });
  assert.equal(fetchCalls, 1);
  assert.equal(lastAuth, `Bearer ${SECRET}`, "Key 只放在请求头里");
  assert.ok(["ai", "mixed"].includes(b.source));
  const ai = b.questions.filter((q) => q.source === "ai");
  assert.ok(ai.length >= 5, `AI 题数 ${ai.length}`);
  assert.ok(ai.every((q) => q.kpId.startsWith("vocab:")));
  // 写作题 AI 批改
  fetchMode = "ok";
  const w = await practice.startPracticeBatch(UID, "writing", { count: 3, prefetch: false });
  assert.ok(w.questions.some((q) => q.source === "ai"));
  const graded = await practice.submitPracticeAnswer(UID, w.questions.find((q) => q.source === "ai")!, { text: "I went to the park yesterday." });
  assert.equal(graded.gradeSource, "ai");
  // 预生成缓存
  await practice.prefetchBatch(UID, "grammar", 6);
  const cache = await db.questionCache.get(`${UID}|grammar`);
  assert.ok(cache && cache.questions.length === 6, "应预生成并缓存下一组");
  fetchCalls = 0;
  const g2 = await practice.startPracticeBatch(UID, "grammar", { count: 6, prefetch: false });
  assert.ok(g2.questions.filter((q) => q.source === "ai").length >= 3);
  assert.equal(fetchCalls, 0, "有缓存时不应再请求 AI");
  assert.ok(!logs.join("\n").includes(SECRET));
});

test("AI 失败：500 / 网络错误 / 非 JSON / 超时 都回退本地题库并给出中文提示，Key 不泄露", async () => {
  const notices: string[] = [];
  for (const mode of ["500", "network", "garbage", "abort"] as FetchMode[]) {
    fetchMode = mode;
    logs.length = 0;
    await db.questionCache.clear();
    const b = await practice.startPracticeBatch(UID, "reading", { count: 4, prefetch: false });
    assert.equal(b.source, "local", `${mode} 应回退本地`);
    assert.equal(b.questions.length, 4);
    assert.ok(b.notice && /[\u4e00-\u9fa5]/.test(b.notice), `${mode} 应有中文提示`);
    assert.ok(!b.notice!.includes(SECRET));
    assert.ok(!logs.join("\n").includes(SECRET), `${mode} 日志泄露了 Key：${logs.join("|")}`);
    notices.push(`${mode}: ${b.notice}`);
  }
  console.log("  " + notices.join("\n  "));
  assert.equal(redactSecrets(`token ${SECRET} Bearer abc.def`, SECRET).includes(SECRET), false);
  saveAiSettings({ apiKey: "" });
  fetchMode = "ok";
});

test("AI 真实超时：接口一直不响应时按时返回中文超时提示", async () => {
  saveAiSettings({ apiKey: SECRET });
  const prev = g.fetch;
  g.fetch = () => new Promise(() => undefined); // 永不返回、也不理会 abort
  const t0 = Date.now();
  const r = await requestChat([{ role: "user", content: "hi" }], { timeoutMs: 80 });
  g.fetch = prev;
  saveAiSettings({ apiKey: "" });
  assert.equal(r.ok, false);
  assert.ok(Date.now() - t0 < 1000);
  assert.ok(!r.ok && r.error.includes("超时"));
});

test.after(() => {
  console.warn = origWarn;
  g.fetch = realFetch;
});

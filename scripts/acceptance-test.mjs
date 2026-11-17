#!/usr/bin/env node
/**
 * End-to-end API acceptance flow against a running server.
 */

const BASE = process.env.BASE_URL || "http://localhost:3000";
const jar = { cookie: "" };

function saveCookie(res) {
  const raw = res.headers.getSetCookie?.() || [];
  const fallback = res.headers.get("set-cookie");
  const list = raw.length ? raw : fallback ? [fallback] : [];
  for (const c of list) {
    const part = c.split(";")[0];
    if (part.startsWith("ll_session=")) jar.cookie = part;
  }
}

async function api(path, opts = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(opts.headers || {}),
  };
  if (jar.cookie) headers.Cookie = jar.cookie;
  const res = await fetch(`${BASE}${path}`, { ...opts, headers });
  saveCookie(res);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`${opts.method || "GET"} ${path} -> ${res.status} ${JSON.stringify(data)}`);
  }
  return data;
}

// Correct answers from placement-bank (mcq/listening)
const ANSWERS = {
  v1: 0, v2: 1, v3: 0, v4: 0, v5: 0, v6: 0,
  g1: 0, g2: 2, g3: 1, g4: 0, g5: 2, g6: 0,
  r1: 0, r2: 0, r3: 0, r4: 0, r5: 0, r6: 0,
  l1: 0, l2: 0, l3: 0, l4: 0, l5: 0, l6: 0,
};

async function main() {
  const email = `learner_${Date.now()}@test.local`;
  const password = "test1234";

  console.log("1) register", email);
  await api("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email,
      password,
      displayName: "验收同学",
    }),
  });

  console.log("2) placement start");
  let { sessionId, question, progress } = await api("/api/placement/start", {
    method: "POST",
  });
  console.log("   first question", question.id, progress);

  let result = null;
  for (let i = 0; i < 20; i++) {
    const payload = { sessionId, questionId: question.id };
    if (question.type === "mcq" || question.type === "listening") {
      payload.selectedIndex = ANSWERS[question.id] ?? 0;
    } else {
      payload.text =
        question.skill === "speaking"
          ? "My name is Alex. Yesterday I went to school and I like learning English."
          : "My name is Alex and I live in Shanghai. I wake up early and study English every day because it helps my work.";
    }
    const ans = await api("/api/placement/answer", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    console.log(`   answered ${question.id} correct=${ans.correct} done=${ans.done}`);
    if (ans.done) {
      result = ans.result;
      break;
    }
    question = ans.question;
  }

  if (!result) throw new Error("placement did not finish");
  console.log("3) report overall", result.overallLevel, result.skills);

  console.log("4) daily plan");
  const plan = await api("/api/plan");
  console.log(
    "   tasks",
    plan.tasks.map((t) => `${t.type}:${t.status}`).join(", ")
  );
  if (!plan.tasks.length) throw new Error("no daily tasks");

  const readingTask = plan.tasks.find((t) => t.type === "reading");
  console.log("5) reading");
  const reading = await api("/api/reading", {
    method: "POST",
    body: JSON.stringify({ taskId: readingTask?.id, topic: "科技" }),
  });
  console.log("   material", reading.title, "level", reading.level, "source", reading.source);
  const readingSubmit = await api("/api/reading", {
    method: "PUT",
    body: JSON.stringify({
      materialId: reading.id,
      answers: (reading.questions || []).map((q) => q.answer),
      taskId: readingTask?.id,
    }),
  });
  console.log("   score", readingSubmit);

  const speakingTask = plan.tasks.find((t) => t.type === "speaking");
  console.log("6) speaking + error correction");
  const sp = await api("/api/speaking", {
    method: "POST",
    body: JSON.stringify({
      scenario: "日常聊天",
      message: "Yesterday I go to school.",
      history: [],
    }),
  });
  console.log("   reply", sp.reply);
  console.log("   corrections", sp.corrections);
  if (!sp.corrections?.length) {
    console.warn("   warn: expected corrections for 'Yesterday I go'");
  }
  const spEnd = await api("/api/speaking", {
    method: "PUT",
    body: JSON.stringify({ sessionId: sp.sessionId, taskId: speakingTask?.id }),
  });
  console.log("   scores", spEnd.scores);

  const vocabTask = plan.tasks.find((t) => t.type === "vocabulary");
  console.log("7) vocab + review schedule");
  const vocab = await api("/api/vocab?mode=learn");
  const sample = (vocab.words || []).slice(0, 5);
  for (const w of sample) {
    await api("/api/vocab", {
      method: "POST",
      body: JSON.stringify({ wordId: w.id, action: "add" }),
    });
  }
  const vocabDone = await api("/api/vocab", {
    method: "PUT",
    body: JSON.stringify({
      taskId: vocabTask?.id,
      results: sample.map((w, i) => ({ wordId: w.id, remembered: i % 2 === 0 })),
    }),
  });
  console.log("   vocab result", vocabDone);

  const reviewTask = plan.tasks.find((t) => t.type === "review");
  console.log("8) review due words / errors");
  const review = await api("/api/review");
  console.log("   due words", review.words?.length, "errors", review.errors?.length);
  await api("/api/review", {
    method: "POST",
    body: JSON.stringify({
      taskId: reviewTask?.id,
      wordResults: (review.words || []).slice(0, 3).map((w) => ({
        wordId: w.word_id,
        remembered: true,
      })),
      errorIds: (review.errors || []).map((e) => e.id),
    }),
  });

  console.log("9) profile after sessions");
  const profile = await api("/api/profile");
  console.log("   levels", profile.profile.skills, "streak", profile.profile.streakDays);

  console.log("10) tomorrow personalized tasks");
  const tomorrow = await api("/api/plan", {
    method: "POST",
    body: JSON.stringify({}),
  });
  console.log("   date", tomorrow.date, "tasks", tomorrow.tasks.map((t) => t.title).join(" / "));

  console.log("11) logout + re-login persistence");
  await api("/api/auth/logout", { method: "POST" });
  jar.cookie = "";
  await api("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  const me = await api("/api/auth/me");
  if (!me.profile?.placementCompleted) throw new Error("placement lost after re-login");
  const plan2 = await api("/api/plan");
  if (!plan2.tasks?.length) throw new Error("tasks lost after re-login");
  console.log("   persisted tasks", plan2.tasks.length, "overall", me.profile.overallLevel);

  console.log("\nACCEPTANCE OK");
}

main().catch((err) => {
  console.error("\nACCEPTANCE FAILED", err);
  process.exit(1);
});

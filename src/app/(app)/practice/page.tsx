"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { MicButton } from "@/components/MicButton";
import { SpeakButton } from "@/components/SpeakButton";
import { pickClosest } from "@/lib/adaptive/engine";
import { SKILL_LABELS } from "@/lib/cefr";
import {
  apiAnswerPractice,
  apiFinishPractice,
  apiStartPractice,
} from "@/lib/local-api";
import type { PracticeQuestion, Skill } from "@/lib/types";

type AnswerResult = Awaited<ReturnType<typeof apiAnswerPractice>>;
type Batch = Awaited<ReturnType<typeof apiStartPractice>>;

const STATUS_LABEL: Record<string, string> = {
  new: "未学",
  learning: "学习中",
  familiar: "基本掌握",
  mastered: "完全掌握",
};

const SKILLS: Skill[] = ["vocabulary", "grammar", "reading", "listening", "writing", "speaking"];

function PracticeInner() {
  const params = useSearchParams();
  const rawSkill = params.get("skill") || "vocabulary";
  const skill = (SKILLS as string[]).includes(rawSkill) ? (rawSkill as Skill) : "vocabulary";
  const taskId = params.get("taskId") || undefined;
  const mode = params.get("mode") === "review" ? "review" : "normal";
  const countParam = Number(params.get("count") || 8);

  const [batch, setBatch] = useState<Batch | null>(null);
  const [queue, setQueue] = useState<PracticeQuestion[]>([]);
  const [current, setCurrent] = useState<PracticeQuestion | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [answered, setAnswered] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [target, setTarget] = useState(0);
  const [levelLabel, setLevelLabel] = useState("");
  const [startLevel, setStartLevel] = useState("");
  const [done, setDone] = useState(false);
  const [showLesson, setShowLesson] = useState(false);
  const [round, setRound] = useState(0);
  const [touched, setTouched] = useState<Record<string, string>>({});
  const startedAt = useRef(Date.now());
  const total = useRef(0);

  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    setDone(false);
    setResult(null);
    setAnswered(0);
    setCorrectCount(0);
    setTouched({});
    startedAt.current = Date.now();
    try {
      const b = await apiStartPractice({ skill, count: countParam, mode });
      setBatch(b);
      setTarget(b.target);
      setLevelLabel(b.levelLabel);
      setStartLevel(b.levelLabel);
      total.current = b.questions.length;
      const pool = [...b.questions];
      const idx = Math.max(0, pickClosest(pool, b.target));
      const first = pool.splice(idx, 1)[0] || null;
      setCurrent(first);
      setQueue(pool);
    } catch (e) {
      setError(e instanceof Error ? e.message : "出题失败，请重试");
    } finally {
      setBusy(false);
    }
  }, [skill, countParam, mode]);

  useEffect(() => {
    void load();
  }, [load, round]);

  async function submit() {
    if (!current || busy) return;
    if (current.kind === "mcq" && selected == null) return;
    setBusy(true);
    setError("");
    try {
      const r = await apiAnswerPractice({
        question: current,
        selectedIndex: selected ?? undefined,
        text,
      });
      setResult(r);
      setAnswered((n) => n + 1);
      if (r.correct) setCorrectCount((n) => n + 1);
      setTarget(r.target);
      setLevelLabel(r.levelLabel);
      setTouched((t) => ({ ...t, [r.kp.label]: r.kp.status }));
      let q = [...queue];
      // 答错：原题稍后再出一次
      if (!r.correct && !current.isRetry) {
        const retry = { ...current, id: `${current.id}-again`, isRetry: true };
        q.splice(Math.min(2, q.length), 0, retry);
        total.current += 1;
      }
      // 连续答错：插入讲解 + 同类基础题
      if (r.remedial) {
        q = [r.remedial, ...q];
        total.current += 1;
        setShowLesson(true);
      }
      setQueue(q);
    } catch (e) {
      setError(e instanceof Error ? e.message : "提交失败，请重试");
    } finally {
      setBusy(false);
    }
  }

  async function next() {
    setSelected(null);
    setText("");
    setResult(null);
    setShowLesson(false);
    if (!queue.length) {
      setDone(true);
      setCurrent(null);
      try {
        await apiFinishPractice({
          skill,
          correct: correctCount,
          total: answered,
          durationSec: Math.round((Date.now() - startedAt.current) / 1000),
          taskId,
        });
      } catch {
        // 记录失败不影响结果展示
      }
      return;
    }
    const pool = [...queue];
    // 补救题、重做题优先；其余按实时目标难度挑最接近的
    let idx = pool.findIndex((q) => q.isRemedial);
    if (idx < 0) idx = pool.findIndex((q, i) => q.isRetry && i === 0);
    if (idx < 0) idx = Math.max(0, pickClosest(pool, target));
    const nextQ = pool.splice(idx, 1)[0];
    setQueue(pool);
    setCurrent(nextQ);
  }

  if (error && !current && !done) {
    return (
      <main style={{ padding: 24 }}>
        <p style={{ color: "#c4473a" }}>{error}</p>
        <button className="btn btn-primary" type="button" onClick={() => setRound((r) => r + 1)}>
          重试
        </button>
      </main>
    );
  }

  if (!batch || (busy && !current && !done)) {
    return (
      <main style={{ padding: 24 }}>
        <p>正在根据你的水平出题…</p>
      </main>
    );
  }

  if (done) {
    const rate = answered ? Math.round((correctCount / answered) * 100) : 0;
    return (
      <main style={{ padding: 20 }} className="anim-rise">
        <h1 className="display" style={{ fontSize: 30 }}>
          {SKILL_LABELS[skill]}练习完成
        </h1>
        <section className="panel" style={{ padding: 18 }}>
          <p style={{ margin: 0 }}>
            答对 {correctCount}/{answered}（正确率 {rate}%）
          </p>
          <p style={{ color: "var(--muted)", fontSize: 13 }}>
            {rate > 85
              ? "正确率偏高，下一组会自动加难度。"
              : rate < 70
                ? "正确率偏低，下一组会先巩固基础、降低难度。"
                : "难度刚好合适，继续保持。"}
          </p>
          <p style={{ margin: "6px 0 0" }}>
            能力估计：{startLevel} → <strong>{levelLabel}</strong>
          </p>
        </section>
        {Object.keys(touched).length > 0 && (
          <section className="panel" style={{ padding: 18, marginTop: 12 }}>
            <h2 style={{ marginTop: 0, fontSize: 16 }}>本组涉及的知识点</h2>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {Object.entries(touched).map(([k, st]) => (
                <span key={k} className="chip" title={STATUS_LABEL[st]}>
                  {k} · {STATUS_LABEL[st]}
                </span>
              ))}
            </div>
            <p style={{ fontSize: 12, color: "var(--muted)", marginBottom: 0 }}>
              没掌握的知识点和错题会按 1/3/7/14/30 天自动安排复习，直到完全掌握。
            </p>
          </section>
        )}
        <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
          <button className="btn btn-primary" type="button" onClick={() => setRound((r) => r + 1)}>
            再来一组
          </button>
          <Link href="/report" className="btn btn-secondary">
            查看掌握情况
          </Link>
          <Link href="/home" className="btn btn-ghost">
            回到今日计划
          </Link>
        </div>
      </main>
    );
  }

  if (!current) {
    return (
      <main style={{ padding: 24 }}>
        <p>暂时没有可练习的题目。</p>
        <Link href="/learn" className="btn btn-primary">返回学习</Link>
      </main>
    );
  }

  const progress = total.current ? Math.round((answered / total.current) * 100) : 0;
  const isRead = current.kind === "speak" && Boolean(current.targetText);

  return (
    <main style={{ padding: 20 }} className="anim-rise">
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>
            {SKILL_LABELS[skill]}自适应练习 · 第 {answered + (result ? 0 : 1)}/{total.current} 题
          </p>
          <h1 className="display" style={{ margin: "2px 0 0", fontSize: 24 }}>
            当前水平 {levelLabel}
          </h1>
        </div>
        <span className="chip">{current.source === "ai" ? "AI 出题" : "本地题库"}</span>
      </header>
      <div className="progress-track" style={{ marginTop: 10 }}>
        <div className="progress-fill" style={{ width: `${progress}%` }} />
      </div>
      {batch.notice && (
        <p style={{ fontSize: 12, color: "#a34d16", margin: "8px 0 0" }}>{batch.notice}</p>
      )}

      <section className="panel" style={{ padding: 18, marginTop: 14 }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
          <span className="chip">{current.kpLabel}</span>
          {current.isRetry && <span className="chip">错题重做</span>}
          {current.isRemedial && <span className="chip">基础巩固</span>}
          {current.repeated && <span className="chip">旧题回顾</span>}
        </div>
        {current.instructionZh && (
          <p style={{ color: "var(--muted)", fontSize: 13, marginTop: 0 }}>{current.instructionZh}</p>
        )}
        {current.passage && (
          <p style={{ lineHeight: 1.7, background: "rgba(0,0,0,0.03)", padding: 12, borderRadius: 12 }}>
            {current.passage}
          </p>
        )}
        {current.audioText && (
          <div style={{ margin: "8px 0" }}>
            <SpeakButton text={current.audioText} label="播放音频" rate={0.85} />
          </div>
        )}
        <p style={{ whiteSpace: "pre-wrap", fontSize: 17, lineHeight: 1.6, fontWeight: 600 }}>
          {current.prompt}
        </p>
        {isRead && (
          <div style={{ marginBottom: 8 }}>
            <SpeakButton text={current.targetText!} label="听示范" />
          </div>
        )}

        {current.kind === "mcq" && (
          <div style={{ display: "grid", gap: 8 }}>
            {(current.options || []).map((o, i) => {
              let cls = "option";
              if (result) {
                if (i === current.answerIndex) cls += " correct";
                else if (i === selected) cls += " wrong";
              } else if (i === selected) cls += " selected";
              return (
                <button
                  key={i}
                  type="button"
                  className={cls}
                  disabled={Boolean(result)}
                  onClick={() => setSelected(i)}
                >
                  {String.fromCharCode(65 + i)}. {o}
                </button>
              );
            })}
          </div>
        )}

        {current.kind !== "mcq" && (
          <div style={{ display: "grid", gap: 8 }}>
            {current.kind === "speak" && !result && (
              <MicButton onResult={(t) => setText((prev) => (prev ? prev + " " : "") + t)} disabled={busy} />
            )}
            <textarea
              className="field"
              rows={current.kind === "write" ? 4 : 3}
              value={text}
              disabled={Boolean(result)}
              placeholder={current.kind === "speak" ? "识别结果会显示在这里，也可以直接输入" : "在这里用英文作答"}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
        )}
      </section>

      {error && <p style={{ color: "#c4473a" }}>{error}</p>}

      {result && (
        <section
          className="panel anim-rise"
          style={{
            padding: 16,
            marginTop: 12,
            borderColor: result.correct ? "#1f8a5b" : "#c4473a",
          }}
        >
          <strong style={{ color: result.correct ? "#1f8a5b" : "#c4473a" }}>
            {result.correct ? "✓ 正确" : "✗ 再想想"}
          </strong>
          <p style={{ margin: "6px 0" }}>{result.feedback}</p>
          {current.kind !== "mcq" && result.correctAnswer && (
            <p style={{ margin: "6px 0", fontSize: 14 }}>参考：{result.correctAnswer}</p>
          )}
          <p style={{ whiteSpace: "pre-wrap", color: "var(--muted)", fontSize: 13, margin: "6px 0" }}>
            {result.explanationZh}
          </p>
          {result.corrections.length > 0 && (
            <ul style={{ fontSize: 13, paddingLeft: 18 }}>
              {result.corrections.map((c, i) => (
                <li key={i}>
                  {c.corrected} —— {c.explanation}
                </li>
              ))}
            </ul>
          )}
          <p style={{ fontSize: 12, color: "var(--muted)", margin: "6px 0 0" }}>
            知识点「{result.kp.label}」：{STATUS_LABEL[result.kp.status]}
            {result.kp.nextReviewAt ? ` · 下次复习 ${result.kp.nextReviewAt}` : ""}
            {result.step === "up" ? " · 连续答对，难度提升" : ""}
            {result.step === "down" ? " · 连续答错，难度下调" : ""}
          </p>
          {result.levelChanged && (
            <p style={{ fontSize: 13, color: "var(--brand-deep)", margin: "6px 0 0" }}>
              {SKILL_LABELS[skill]}等级 {result.levelChanged.from} → {result.levelChanged.to}
            </p>
          )}
          {result.notice && (
            <p style={{ fontSize: 12, color: "#a34d16", margin: "6px 0 0" }}>{result.notice}</p>
          )}
          {showLesson && result.remedial && (
            <p style={{ fontSize: 13, background: "rgba(224,122,61,0.1)", padding: 10, borderRadius: 10 }}>
              连续答错了两题，先看上面的讲解，下一题是同类基础题，帮你把这个点补牢。
            </p>
          )}
        </section>
      )}

      <div style={{ marginTop: 14 }}>
        {!result ? (
          <button
            className="btn btn-primary"
            type="button"
            style={{ width: "100%" }}
            disabled={busy || (current.kind === "mcq" ? selected == null : !text.trim())}
            onClick={submit}
          >
            {busy ? "批改中…" : "提交"}
          </button>
        ) : (
          <button className="btn btn-primary" type="button" style={{ width: "100%" }} onClick={next}>
            {queue.length ? "下一题" : "查看本组结果"}
          </button>
        )}
      </div>
    </main>
  );
}

export default function PracticePage() {
  return (
    <Suspense fallback={<main style={{ padding: 24 }}>加载中…</main>}>
      <PracticeInner />
    </Suspense>
  );
}

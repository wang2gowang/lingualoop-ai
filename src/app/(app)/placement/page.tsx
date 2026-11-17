"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { MicButton } from "@/components/MicButton";
import { SpeakButton } from "@/components/SpeakButton";
import { SKILL_LABELS } from "@/lib/cefr";
import { apiAnswerPlacement, apiStartPlacement } from "@/lib/local-api";
import type { PlacementQuestion, Skill } from "@/lib/types";

type Q = Omit<PlacementQuestion, "correctIndex" | "sampleAnswer">;

export default function PlacementPage() {
  const router = useRouter();
  const [sessionId, setSessionId] = useState("");
  const [question, setQuestion] = useState<Q | null>(null);
  const [progress, setProgress] = useState({ current: 1, total: 12 });
  const [selected, setSelected] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [feedback, setFeedback] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const data = await apiStartPlacement();
        setSessionId(data.sessionId);
        setQuestion(data.question);
        setProgress(data.progress);
        setLoading(false);
      } catch (err) {
        alert(err instanceof Error ? err.message : "无法开始测试");
      }
    })();
  }, []);

  const submit = useCallback(async () => {
    if (!question || !sessionId || submitting) return;
    setSubmitting(true);
    setFeedback("");
    try {
      const data = await apiAnswerPlacement({
        sessionId,
        questionId: question.id,
        selectedIndex: selected ?? undefined,
        text: text || undefined,
      });
      setFeedback(data.feedback || "");
      if (data.done) {
        sessionStorage.setItem("ll_report", JSON.stringify(data.result));
        router.push("/report");
        return;
      }
      setTimeout(() => {
        setQuestion(data.question!);
        setProgress(data.progress!);
        setSelected(null);
        setText("");
        setFeedback("");
      }, 450);
    } catch (err) {
      alert(err instanceof Error ? err.message : "提交失败");
    } finally {
      setSubmitting(false);
    }
  }, [question, sessionId, selected, text, submitting, router]);

  if (loading || !question) {
    return (
      <main style={{ padding: 24 }}>
        <p>正在准备自适应入学测试…</p>
      </main>
    );
  }

  const skillLabel = SKILL_LABELS[question.skill as Skill] || question.skill;
  const pct = Math.round(((progress.current - 1) / progress.total) * 100);

  return (
    <main style={{ padding: 20 }} className="anim-rise">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>AI 入学测试</p>
          <h1 className="display" style={{ margin: "4px 0 0", fontSize: 28 }}>
            {skillLabel}
          </h1>
        </div>
        <span className="chip">难度 {question.difficulty}</span>
      </div>

      <div className="progress-track" style={{ margin: "16px 0 20px" }}>
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <p style={{ color: "var(--muted)", fontSize: 13, marginTop: -8 }}>
        第 {progress.current} / {progress.total} 题 · 连续答对升难度，答错降难度
      </p>

      <section className="panel" style={{ padding: 20, display: "grid", gap: 14 }}>
        <p style={{ fontSize: 18, lineHeight: 1.5, margin: 0 }}>{question.prompt}</p>
        {question.promptZh && (
          <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>{question.promptZh}</p>
        )}

        {question.type === "listening" && question.listeningText && (
          <SpeakButton text={question.listeningText} label="播放听力音频" rate={0.85} />
        )}

        {(question.type === "mcq" || question.type === "listening") &&
          question.options?.map((opt, i) => (
            <button
              key={opt}
              type="button"
              className={`option ${selected === i ? "selected" : ""}`}
              onClick={() => setSelected(i)}
            >
              {opt}
            </button>
          ))}

        {(question.type === "open" || question.type === "speaking") && (
          <>
            {question.type === "speaking" && (
              <MicButton onResult={(t) => setText((prev) => (prev ? prev + " " + t : t))} />
            )}
            <textarea
              className="field"
              rows={4}
              placeholder={question.type === "speaking" ? "说出或输入你的回答…" : "写下你的回答…"}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </>
        )}

        {feedback && <p style={{ margin: 0, color: "var(--brand-deep)" }}>{feedback}</p>}

        <button
          className="btn btn-primary"
          disabled={
            submitting ||
            ((question.type === "mcq" || question.type === "listening") && selected === null) ||
            ((question.type === "open" || question.type === "speaking") && text.trim().length < 2)
          }
          onClick={submit}
        >
          {submitting ? "提交中…" : "下一题"}
        </button>
      </section>
    </main>
  );
}

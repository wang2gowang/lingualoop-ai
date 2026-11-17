"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { MicButton } from "@/components/MicButton";
import { SpeakButton } from "@/components/SpeakButton";
import { apiSpeakingFinish, apiSpeakingTurn } from "@/lib/local-api";
import type { SpeakingCorrection, SpeakingTurn } from "@/lib/types";

const SCENARIOS = [
  "日常聊天",
  "餐厅点餐",
  "机场交流",
  "旅行",
  "工作面试",
  "商务讨论",
  "自由聊天",
];

function SpeakingInner() {
  const taskId = useSearchParams().get("taskId") || undefined;
  const [scenario, setScenario] = useState("日常聊天");
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<SpeakingTurn[]>([]);
  const [sessionId, setSessionId] = useState<number | undefined>();
  const [corrections, setCorrections] = useState<SpeakingCorrection[]>([]);
  const [scores, setScores] = useState<Record<string, number> | null>(null);
  const [sending, setSending] = useState(false);

  async function send(text = input) {
    const message = text.trim();
    if (!message || sending) return;
    setSending(true);
    try {
      const data = await apiSpeakingTurn({
        scenario,
        message,
        sessionId,
        history: turns.map((t) => ({ role: t.role, text: t.text })),
      });
      setSessionId(data.sessionId);
      setTurns(data.turns);
      setCorrections(data.corrections || []);
      setInput("");
    } catch (err) {
      alert(err instanceof Error ? err.message : "发送失败");
    } finally {
      setSending(false);
    }
  }

  async function endSession() {
    if (!sessionId) return;
    const data = await apiSpeakingFinish({ sessionId, taskId });
    setScores(data.scores);
  }

  return (
    <main style={{ padding: 20 }} className="anim-rise">
      <h1 className="display" style={{ fontSize: 30, marginBottom: 8 }}>AI 口语陪练</h1>
      <p style={{ color: "var(--muted)", marginTop: 0 }}>
        用英语对话，系统会温和纠错并继续交流。
      </p>

      <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 8 }}>
        {SCENARIOS.map((s) => (
          <button
            key={s}
            type="button"
            className={`btn ${scenario === s ? "btn-primary" : "btn-secondary"}`}
            style={{ whiteSpace: "nowrap" }}
            onClick={() => {
              if (turns.length && !confirm("切换场景将开始新对话，确定吗？")) return;
              setScenario(s);
              setTurns([]);
              setSessionId(undefined);
              setCorrections([]);
              setScores(null);
            }}
          >
            {s}
          </button>
        ))}
      </div>

      <section className="panel" style={{ padding: 16, minHeight: 280, marginTop: 8 }}>
        {turns.length === 0 && (
          <p style={{ color: "var(--muted)" }}>
            先打个招呼吧，例如：Hi! How are you today?
          </p>
        )}
        <div style={{ display: "grid", gap: 12 }}>
          {turns.map((t, i) => (
            <div
              key={`${t.role}-${i}`}
              style={{
                justifySelf: t.role === "user" ? "end" : "start",
                maxWidth: "90%",
                padding: "10px 14px",
                borderRadius: 16,
                background:
                  t.role === "user"
                    ? "rgba(15,122,95,0.12)"
                    : "rgba(255,255,255,0.9)",
                border: "1px solid var(--line)",
              }}
            >
              <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 4 }}>
                {t.role === "user" ? "你" : "AI 老师"}
              </div>
              <div>{t.text}</div>
              {t.role === "assistant" && (
                <div style={{ marginTop: 8 }}>
                  <SpeakButton text={t.text} label="播放" rate={0.92} />
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {corrections.length > 0 && (
        <section className="panel" style={{ padding: 14, marginTop: 10 }}>
          <strong>纠错提示</strong>
          {corrections.map((c, i) => (
            <div key={i} style={{ marginTop: 8, fontSize: 14 }}>
              <div style={{ color: "#c4473a" }}>{c.original}</div>
              <div style={{ color: "var(--brand-deep)" }}>You can say: {c.corrected}</div>
              <div style={{ color: "var(--muted)" }}>{c.explanation}</div>
            </div>
          ))}
        </section>
      )}

      <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
        <MicButton onResult={(t) => setInput((prev) => (prev ? `${prev} ${t}` : t))} />
        <textarea
          className="field"
          rows={3}
          placeholder="输入或语音转写英文…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-primary" style={{ flex: 1 }} disabled={sending} onClick={() => send()}>
            {sending ? "发送中…" : "发送"}
          </button>
          <button className="btn btn-secondary" type="button" disabled={!sessionId} onClick={endSession}>
            结束并评分
          </button>
        </div>
      </div>

      {scores && (
        <section className="panel" style={{ padding: 16, marginTop: 12 }}>
          <h2 style={{ marginTop: 0, fontSize: 17 }}>本次口语报告</h2>
          {Object.entries(scores).map(([k, v]) => (
            <div key={k} style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
              <span>{labelScore(k)}</span>
              <strong>{v}</strong>
            </div>
          ))}
          <p style={{ color: "var(--muted)", fontSize: 13, marginBottom: 0 }}>
            会话已保存，口语画像与错误复习库已更新。
          </p>
        </section>
      )}
    </main>
  );
}

function labelScore(k: string) {
  const map: Record<string, string> = {
    pronunciation: "发音",
    fluency: "流畅度",
    grammar: "语法",
    vocabulary: "词汇",
    completeness: "完整度",
  };
  return map[k] || k;
}

export default function SpeakingPage() {
  return (
    <Suspense fallback={<main style={{ padding: 24 }}>加载中…</main>}>
      <SpeakingInner />
    </Suspense>
  );
}

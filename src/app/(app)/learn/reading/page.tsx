"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { SpeakButton } from "@/components/SpeakButton";
import { apiCreateReading, apiSubmitReading } from "@/lib/local-api";

interface Material {
  id: number;
  title: string;
  content: string;
  translation: string;
  sentences: { en: string; zh: string }[];
  keyVocab: { word: string; meaning: string }[];
  phrases: { phrase: string; meaning: string }[];
  grammarNotes: string[];
  questions: { q: string; options: string[]; answer: number; explanation: string }[];
  level: string;
  topic: string;
  source?: string;
  notice?: string;
  taskId?: string;
}

function ReadingInner() {
  const search = useSearchParams();
  const taskId = search.get("taskId") || undefined;
  const [material, setMaterial] = useState<Material | null>(null);
  const [showTrans, setShowTrans] = useState(false);
  const [answers, setAnswers] = useState<number[]>([]);
  const [result, setResult] = useState<{ correct: number; total: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [wordTip, setWordTip] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const data = await apiCreateReading({ taskId });
      setMaterial(data);
      setAnswers(Array(data.questions?.length || 0).fill(-1));
      setLoading(false);
    })();
  }, [taskId]);

  async function submit() {
    if (!material) return;
    const data = await apiSubmitReading({
      materialId: material.id,
      answers,
      taskId: material.taskId || taskId,
    });
    setResult(data);
  }

  if (loading || !material) {
    return <main style={{ padding: 24 }}><p>正在生成适合你水平的阅读材料…</p></main>;
  }

  return (
    <main style={{ padding: 20 }} className="anim-rise">
      <p style={{ color: "var(--muted)", marginBottom: 4 }}>
        阅读 · {material.level} · {material.topic}
        {material.source === "fallback" ? " · 本地内容" : " · AI 生成"}
        {material.notice ? `（${material.notice}）` : ""}
      </p>
      <h1 className="display" style={{ fontSize: 28, marginTop: 0 }}>{material.title}</h1>

      <section className="panel" style={{ padding: 18 }}>
        <p style={{ lineHeight: 1.7, fontSize: 17, marginTop: 0 }}>
          {material.content.split(/(\s+)/).map((tok, i) => {
            const clean = tok.replace(/[^a-zA-Z'-]/g, "");
            const hit = material.keyVocab.find(
              (v) => v.word.toLowerCase() === clean.toLowerCase()
            );
            if (!hit) return <span key={i}>{tok}</span>;
            return (
              <button
                key={i}
                type="button"
                onClick={() => setWordTip(`${hit.word}：${hit.meaning}`)}
                style={{
                  background: "rgba(224,122,61,0.18)",
                  border: "none",
                  borderRadius: 6,
                  padding: "0 2px",
                  cursor: "pointer",
                  font: "inherit",
                }}
              >
                {tok}
              </button>
            );
          })}
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <SpeakButton text={material.content} label="朗读全文" rate={0.85} />
          <button className="btn btn-secondary" type="button" onClick={() => setShowTrans((v) => !v)}>
            {showTrans ? "隐藏译文" : "显示逐句翻译"}
          </button>
        </div>
        {wordTip && <p style={{ marginBottom: 0, color: "var(--brand-deep)" }}>{wordTip}</p>}
        {showTrans && (
          <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
            {material.sentences.map((s) => (
              <div key={s.en} style={{ fontSize: 14 }}>
                <div>{s.en}</div>
                <div style={{ color: "var(--muted)" }}>{s.zh}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel" style={{ padding: 18, marginTop: 12 }}>
        <h2 style={{ marginTop: 0, fontSize: 17 }}>重点词汇 / 短语</h2>
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          {material.keyVocab.map((v) => (
            <li key={v.word}>{v.word} — {v.meaning}</li>
          ))}
          {material.phrases?.map((p) => (
            <li key={p.phrase}>{p.phrase} — {p.meaning}</li>
          ))}
        </ul>
        {material.grammarNotes?.length > 0 && (
          <>
            <h3 style={{ fontSize: 15 }}>语法提示</h3>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {material.grammarNotes.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="panel" style={{ padding: 18, marginTop: 12 }}>
        <h2 style={{ marginTop: 0, fontSize: 17 }}>理解问题</h2>
        {material.questions.map((q, qi) => (
          <div key={q.q} style={{ marginBottom: 14 }}>
            <p style={{ fontWeight: 600 }}>{qi + 1}. {q.q}</p>
            <div style={{ display: "grid", gap: 8 }}>
              {q.options.map((opt, oi) => (
                <button
                  key={opt}
                  type="button"
                  className={`option ${answers[qi] === oi ? "selected" : ""} ${
                    result ? (oi === q.answer ? "correct" : answers[qi] === oi ? "wrong" : "") : ""
                  }`}
                  onClick={() => {
                    if (result) return;
                    setAnswers((prev) => {
                      const next = [...prev];
                      next[qi] = oi;
                      return next;
                    });
                  }}
                >
                  {opt}
                </button>
              ))}
            </div>
            {result && (
              <p style={{ fontSize: 13, color: "var(--muted)" }}>{q.explanation}</p>
            )}
          </div>
        ))}
        {!result ? (
          <button className="btn btn-primary" onClick={submit}>提交并更新画像</button>
        ) : (
          <p>
            得分 {result.correct}/{result.total}。阅读能力已更新，重点词已加入复习库。
          </p>
        )}
      </section>
    </main>
  );
}

export default function ReadingPage() {
  return (
    <Suspense fallback={<main style={{ padding: 24 }}>加载中…</main>}>
      <ReadingInner />
    </Suspense>
  );
}

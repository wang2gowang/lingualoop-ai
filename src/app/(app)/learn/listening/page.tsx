"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { SpeakButton } from "@/components/SpeakButton";
import { apiCreateListening, apiSubmitListening } from "@/lib/local-api";

interface Material {
  id: number;
  title: string;
  script: string;
  translation: string;
  keyVocab: { word: string; meaning: string }[];
  questions: { q: string; options: string[]; answer: number; explanation: string }[];
  level: string;
  source?: string;
  notice?: string;
  taskId?: string;
}

function ListeningInner() {
  const taskId = useSearchParams().get("taskId") || undefined;
  const [material, setMaterial] = useState<Material | null>(null);
  const [pass, setPass] = useState(1);
  const [answers, setAnswers] = useState<number[]>([]);
  const [result, setResult] = useState<{ correct: number; total: number } | null>(null);

  useEffect(() => {
    apiCreateListening({ taskId }).then((d) => {
      setMaterial(d);
      setAnswers(Array(d.questions?.length || 0).fill(-1));
    });
  }, [taskId]);

  if (!material) {
    return <main style={{ padding: 24 }}><p>生成听力材料中…</p></main>;
  }

  async function submit() {
    const data = await apiSubmitListening({
      materialId: material!.id,
      answers,
      taskId: material!.taskId || taskId,
    });
    setResult(data);
  }

  return (
    <main style={{ padding: 20 }} className="anim-rise">
      <p style={{ color: "var(--muted)" }}>
        听力 · {material.level}
        {material.source === "fallback" ? " · 本地内容" : " · AI 生成"}
        {material.notice ? `（${material.notice}）` : ""}
      </p>
      <h1 className="display" style={{ fontSize: 28, marginTop: 0 }}>{material.title}</h1>

      <section className="panel" style={{ padding: 18 }}>
        <p style={{ marginTop: 0 }}>
          第 {pass} 遍：
          {pass === 1 && "不看字幕，先听"}
          {pass === 2 && "显示英文字幕"}
          {pass === 3 && "显示中文解释"}
          {pass >= 4 && "再听一遍，尽量不看字幕"}
        </p>
        <SpeakButton text={material.script} label="播放音频 (TTS)" rate={0.85} />
        {(pass === 2 || pass >= 4) && (
          <p style={{ lineHeight: 1.6 }}>{material.script}</p>
        )}
        {pass === 3 && (
          <>
            <p style={{ lineHeight: 1.6 }}>{material.script}</p>
            <p style={{ color: "var(--muted)" }}>{material.translation}</p>
          </>
        )}
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <button className="btn btn-secondary" type="button" onClick={() => setPass((p) => Math.min(4, p + 1))}>
            下一遍模式
          </button>
          <button className="btn btn-ghost" type="button" onClick={() => setPass(1)}>重置</button>
        </div>
      </section>

      <section className="panel" style={{ padding: 18, marginTop: 12 }}>
        <h2 style={{ marginTop: 0, fontSize: 17 }}>理解问题</h2>
        {material.questions.map((q, qi) => (
          <div key={q.q} style={{ marginBottom: 14 }}>
            <p style={{ fontWeight: 600 }}>{qi + 1}. {q.q}</p>
            {q.options.map((opt, oi) => (
              <button
                key={opt}
                type="button"
                className={`option ${answers[qi] === oi ? "selected" : ""}`}
                style={{ marginBottom: 8 }}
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
        ))}
        {!result ? (
          <button className="btn btn-primary" onClick={submit}>提交答案</button>
        ) : (
          <p>得分 {result.correct}/{result.total}，听力画像已更新。</p>
        )}
      </section>
    </main>
  );
}

export default function ListeningPage() {
  return (
    <Suspense fallback={<main style={{ padding: 24 }}>加载中…</main>}>
      <ListeningInner />
    </Suspense>
  );
}

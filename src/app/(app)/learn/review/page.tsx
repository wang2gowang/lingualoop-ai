"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { SpeakButton } from "@/components/SpeakButton";
import { apiGetReview, apiSubmitReview } from "@/lib/local-api";

function ReviewInner() {
  const taskId = useSearchParams().get("taskId") || undefined;
  const [words, setWords] = useState<
    {
      word_id: number;
      word: string;
      phonetic: string;
      meaning_zh: string;
      example: string;
      mastery: number;
    }[]
  >([]);
  const [errors, setErrors] = useState<
    { id: number; original: string; correction: string; explanation: string }[]
  >([]);
  const [dueKnowledge, setDueKnowledge] = useState<
    { skill: string; label: string; count: number }[]
  >([]);
  const [idx, setIdx] = useState(0);
  const [results, setResults] = useState<{ wordId: number; remembered: boolean }[]>([]);
  const [done, setDone] = useState(false);

  useEffect(() => {
    apiGetReview()
      .then((d) => {
        setWords(d.words || []);
        setErrors(d.errors || []);
        setDueKnowledge(d.dueKnowledge || []);
      })
      .catch(() => undefined);
  }, []);

  const current = words[idx];

  async function finish(extraResults?: typeof results) {
    const wordResults = extraResults || results;
    await apiSubmitReview({
      wordResults,
      errorIds: errors.map((e) => e.id),
      taskId,
    });
    setDone(true);
  }

  async function mark(remembered: boolean) {
    if (!current) {
      await finish();
      return;
    }
    const next = [...results, { wordId: current.word_id, remembered }];
    setResults(next);
    if (idx + 1 >= words.length) await finish(next);
    else setIdx((i) => i + 1);
  }

  if (done) {
    return (
      <main style={{ padding: 24 }} className="anim-rise">
        <h1 className="display">复习完成</h1>
        <p>下次复习时间已按记忆表现重新安排。</p>
      </main>
    );
  }

  return (
    <main style={{ padding: 20 }} className="anim-rise">
      <h1 className="display" style={{ fontSize: 30 }}>复习</h1>
      <p style={{ color: "var(--muted)" }}>
        到期单词 {words.length} · 待复习错误 {errors.length}
      </p>

      {dueKnowledge.length > 0 && (
        <section className="panel" style={{ padding: 16, marginBottom: 12 }}>
          <h2 style={{ marginTop: 0, fontSize: 16 }}>未掌握知识点到期复习</h2>
          <p style={{ color: "var(--muted)", fontSize: 13, marginTop: 0 }}>
            这些知识点会一直安排复习，直到完全掌握。
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {dueKnowledge.map((k) => (
              <Link
                key={k.skill}
                href={`/practice?skill=${k.skill}&mode=review`}
                className="chip"
              >
                {k.label} · {k.count} 个 →
              </Link>
            ))}
          </div>
        </section>
      )}

      {errors.length > 0 && (
        <section className="panel" style={{ padding: 16, marginBottom: 12 }}>
          <h2 style={{ marginTop: 0, fontSize: 16 }}>典型错误回顾</h2>
          {errors.map((e) => (
            <div key={e.id} style={{ marginBottom: 10, fontSize: 14 }}>
              <div style={{ textDecoration: "line-through", color: "#c4473a" }}>
                {e.original}
              </div>
              <div style={{ color: "var(--brand-deep)" }}>{e.correction}</div>
              <div style={{ color: "var(--muted)" }}>{e.explanation}</div>
            </div>
          ))}
        </section>
      )}

      {!current ? (
        <section className="panel" style={{ padding: 18 }}>
          <p>今天没有到期单词。可以先完成口语练习积累错误，或继续学新词。</p>
          <button className="btn btn-primary" type="button" onClick={() => finish([])}>
            完成复习任务
          </button>
        </section>
      ) : (
        <section className="panel" style={{ padding: 18 }}>
          <p style={{ color: "var(--muted)", marginTop: 0 }}>
            {idx + 1}/{words.length} · 掌握度 {current.mastery}/5
          </p>
          <h2 className="display" style={{ fontSize: 36, margin: "0 0 8px" }}>
            {current.word}
          </h2>
          <p style={{ color: "var(--muted)" }}>{current.phonetic}</p>
          <p>{current.meaning_zh}</p>
          <p style={{ lineHeight: 1.5 }}>{current.example}</p>
          <SpeakButton text={current.word} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 14 }}>
            <button className="btn btn-secondary" type="button" onClick={() => mark(false)}>
              忘记了
            </button>
            <button className="btn btn-primary" type="button" onClick={() => mark(true)}>
              记得
            </button>
          </div>
        </section>
      )}
    </main>
  );
}

export default function ReviewPage() {
  return (
    <Suspense fallback={<main style={{ padding: 24 }}>加载中…</main>}>
      <ReviewInner />
    </Suspense>
  );
}

"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { SpeakButton } from "@/components/SpeakButton";
import { apiGetVocab, apiVocabAction, apiVocabFinish } from "@/lib/local-api";

interface Word {
  id: number;
  word: string;
  phonetic: string;
  meaning_zh: string;
  meaning_en: string;
  example: string;
  collocations: string;
  cefr_level: string;
}

function VocabInner() {
  const taskId = useSearchParams().get("taskId") || undefined;
  const [words, setWords] = useState<Word[]>([]);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [results, setResults] = useState<{ wordId: number; remembered: boolean }[]>([]);
  const [done, setDone] = useState(false);

  useEffect(() => {
    apiGetVocab("learn")
      .then((d) => setWords(d.words || []))
      .catch(() => setWords([]));
  }, []);

  const current = words[idx];

  async function mark(remembered: boolean) {
    if (!current) return;
    await apiVocabAction({
      wordId: current.id,
      action: "review",
      remembered,
    });
    const nextResults = [...results, { wordId: current.id, remembered }];
    setResults(nextResults);
    setFlipped(false);
    if (idx + 1 >= Math.min(10, words.length)) {
      await apiVocabFinish({ results: nextResults, taskId });
      setDone(true);
    } else {
      setIdx((i) => i + 1);
    }
  }

  async function favorite() {
    if (!current) return;
    await apiVocabAction({ wordId: current.id, action: "favorite" });
    alert("已加入收藏 / 复习库");
  }

  if (!current && !done) {
    return <main style={{ padding: 24 }}><p>加载词汇…</p></main>;
  }

  if (done) {
    const ok = results.filter((r) => r.remembered).length;
    return (
      <main style={{ padding: 24 }} className="anim-rise">
        <h1 className="display">词汇练习完成</h1>
        <p>
          记住 {ok}/{results.length}。间隔复习已安排，能力画像已更新。
        </p>
      </main>
    );
  }

  return (
    <main style={{ padding: 20 }} className="anim-rise">
      <p style={{ color: "var(--muted)" }}>
        词汇卡片 {idx + 1}/{Math.min(10, words.length)} · {current.cefr_level}
      </p>
      <button
        type="button"
        className="panel"
        style={{
          width: "100%",
          padding: 28,
          minHeight: 220,
          textAlign: "left",
          border: "1px solid var(--line)",
          cursor: "pointer",
        }}
        onClick={() => setFlipped((f) => !f)}
      >
        {!flipped ? (
          <>
            <h1 className="display" style={{ fontSize: 40, margin: 0 }}>
              {current.word}
            </h1>
            <p style={{ color: "var(--muted)" }}>{current.phonetic}</p>
            <p style={{ marginBottom: 0 }}>点击查看释义与例句</p>
          </>
        ) : (
          <>
            <h2 style={{ marginTop: 0 }}>{current.meaning_zh}</h2>
            <p style={{ color: "var(--muted)" }}>{current.meaning_en}</p>
            <p style={{ lineHeight: 1.5 }}>{current.example}</p>
            {current.collocations && (
              <p style={{ fontSize: 13, color: "var(--muted)" }}>
                搭配：{current.collocations}
              </p>
            )}
          </>
        )}
      </button>

      <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
        <SpeakButton text={current.word} label="单词发音" />
        <SpeakButton text={current.example || current.word} label="例句发音" />
        <button className="btn btn-ghost" type="button" onClick={favorite}>
          ★ 收藏
        </button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 16 }}>
        <button className="btn btn-secondary" type="button" onClick={() => mark(false)}>
          不熟
        </button>
        <button className="btn btn-primary" type="button" onClick={() => mark(true)}>
          记住了
        </button>
      </div>
    </main>
  );
}

export default function VocabPage() {
  return (
    <Suspense fallback={<main style={{ padding: 24 }}>加载中…</main>}>
      <VocabInner />
    </Suspense>
  );
}

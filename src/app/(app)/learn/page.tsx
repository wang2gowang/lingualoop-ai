"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ExtraGroupButton } from "@/components/ExtraGroupButton";
import { apiGetPlan } from "@/lib/local-api";
import { taskHref } from "@/lib/task-href";
import type { DailyTask } from "@/lib/types";

const PRACTICE = [
  { skill: "vocabulary", label: "词汇" },
  { skill: "grammar", label: "语法" },
  { skill: "reading", label: "阅读" },
  { skill: "listening", label: "听力" },
  { skill: "writing", label: "写作" },
  { skill: "speaking", label: "口语" },
];

export default function LearnPage() {
  const [tasks, setTasks] = useState<DailyTask[]>([]);

  useEffect(() => {
    apiGetPlan()
      .then((d) => setTasks(d.tasks || []))
      .catch(() => setTasks([]));
  }, []);

  const allDone = tasks.length > 0 && tasks.every((t) => t.status === "completed");

  return (
    <main style={{ padding: 20 }} className="anim-rise">
      <h1 className="display" style={{ fontSize: 32 }}>学习</h1>
      <p style={{ color: "var(--muted)" }}>
        今日计划按你的最新掌握情况安排，薄弱项占比更高。
      </p>

      <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
        {tasks.map((t) => (
          <Link
            key={t.id}
            href={taskHref(t)}
            className="panel"
            style={{ padding: 16, display: "block", opacity: t.status === "completed" ? 0.65 : 1 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <strong>{t.title}</strong>
              <span style={{ fontSize: 12 }}>
                {t.status === "completed" ? "✓ 完成" : "开始"}
              </span>
            </div>
            <p style={{ margin: "6px 0 0", color: "var(--muted)", fontSize: 13 }}>
              {t.description}
            </p>
          </Link>
        ))}
      </div>

      {tasks.length > 0 && (
        <div style={{ marginTop: 12 }}>
          {allDone && (
            <p style={{ fontSize: 13, color: "var(--brand-deep)" }}>今日任务全部完成！还想练可以再来一组。</p>
          )}
          <ExtraGroupButton primary={allDone} onAdded={setTasks} />
        </div>
      )}

      <h2 style={{ marginTop: 24, fontSize: 18 }}>自适应练习</h2>
      <p style={{ color: "var(--muted)", fontSize: 13, marginTop: -6 }}>
        每答一题都会实时调整难度，错题和没掌握的知识点会反复出现，直到完全掌握。
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
        {PRACTICE.map((p) => (
          <Link key={p.skill} href={`/practice?skill=${p.skill}`} className="panel" style={{ padding: 14, textAlign: "center" }}>
            {p.label}
          </Link>
        ))}
      </div>

      <h2 style={{ marginTop: 24, fontSize: 18 }}>自由练习</h2>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <Link href="/learn/reading" className="panel" style={{ padding: 16 }}>阅读文章</Link>
        <Link href="/learn/listening" className="panel" style={{ padding: 16 }}>听力材料</Link>
        <Link href="/learn/vocab" className="panel" style={{ padding: 16 }}>单词卡片</Link>
        <Link href="/learn/review" className="panel" style={{ padding: 16 }}>复习</Link>
      </div>
    </main>
  );
}

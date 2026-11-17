"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiGetPlan } from "@/lib/local-api";
import type { DailyTask } from "@/lib/types";

export default function LearnPage() {
  const [tasks, setTasks] = useState<DailyTask[]>([]);

  useEffect(() => {
    apiGetPlan()
      .then((d) => setTasks(d.tasks || []))
      .catch(() => setTasks([]));
  }, []);

  return (
    <main style={{ padding: 20 }} className="anim-rise">
      <h1 className="display" style={{ fontSize: 32 }}>学习</h1>
      <p style={{ color: "var(--muted)" }}>按今日计划推进，也可自由进入单项训练。</p>

      <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
        {tasks.map((t) => (
          <Link
            key={t.id}
            href={hrefFor(t)}
            className="panel"
            style={{ padding: 16, display: "block" }}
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

      <h2 style={{ marginTop: 24, fontSize: 18 }}>自由练习</h2>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <Link href="/learn/reading" className="panel" style={{ padding: 16 }}>阅读</Link>
        <Link href="/learn/listening" className="panel" style={{ padding: 16 }}>听力</Link>
        <Link href="/learn/vocab" className="panel" style={{ padding: 16 }}>词汇</Link>
        <Link href="/learn/review" className="panel" style={{ padding: 16 }}>复习</Link>
      </div>
    </main>
  );
}

function hrefFor(t: DailyTask) {
  const q = `?taskId=${t.id}`;
  if (t.type === "speaking") return `/speaking${q}`;
  return `/learn/${t.type === "vocabulary" ? "vocab" : t.type}${q}`;
}

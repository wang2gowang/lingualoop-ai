"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ExtraGroupButton } from "@/components/ExtraGroupButton";
import { apiGetPlan } from "@/lib/local-api";
import { taskHref } from "@/lib/task-href";
import type { DailyTask, UserProfile } from "@/lib/types";

export default function HomePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [tasks, setTasks] = useState<DailyTask[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const data = await apiGetPlan();
      if (data.needsPlacement) {
        window.location.href = "/placement";
        return;
      }
      setProfile(data.profile);
      setTasks(data.tasks || []);
      setLoading(false);
    })();
  }, []);

  if (loading || !profile) {
    return (
      <main style={{ padding: 24 }}>
        <p>加载今日计划…</p>
      </main>
    );
  }

  const done = tasks.filter((t) => t.status === "completed").length;
  const totalMin = tasks.reduce((a, t) => a + t.estimatedMinutes, 0);
  const doneMin = tasks
    .filter((t) => t.status === "completed")
    .reduce((a, t) => a + t.estimatedMinutes, 0);
  const pct = totalMin ? Math.round((doneMin / totalMin) * 100) : 0;

  return (
    <main style={{ padding: 20 }} className="anim-rise">
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <p style={{ margin: 0, color: "var(--muted)" }}>你好，{profile.displayName}</p>
          <h1 className="display" style={{ margin: "4px 0 0", fontSize: 30 }}>
            今日学习
          </h1>
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="chip">{profile.overallLevel}</div>
          <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 6 }}>
            连续 {profile.streakDays} 天
          </div>
        </div>
      </header>

      <section className="panel" style={{ padding: 18, marginTop: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
          <strong>今日目标：{profile.dailyMinutes} 分钟</strong>
          <span style={{ color: "var(--muted)" }}>
            已完成约 {doneMin} / {totalMin} 分钟
          </span>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <p style={{ margin: "10px 0 0", fontSize: 13, color: "var(--muted)" }}>
          任务进度 {done}/{tasks.length}
        </p>
      </section>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 12,
          marginTop: 16,
        }}
      >
        {[
          { href: "/learn", title: "今日学习", desc: "按计划完成任务" },
          { href: "/speaking", title: "AI 口语", desc: "场景对话纠错" },
          { href: "/learn/reading", title: "阅读听力", desc: "理解输入训练" },
          { href: "/report", title: "掌握情况", desc: "各项能力与知识点进度" },
        ].map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="panel"
            style={{ padding: 16, display: "block" }}
          >
            <strong style={{ display: "block", marginBottom: 6 }}>{item.title}</strong>
            <span style={{ color: "var(--muted)", fontSize: 13 }}>{item.desc}</span>
          </Link>
        ))}
      </div>

      <section style={{ marginTop: 20 }}>
        <h2 style={{ fontSize: 18 }}>今日任务</h2>
        <div style={{ display: "grid", gap: 10 }}>
          {tasks.map((t) => (
            <Link
              key={t.id}
              href={taskHref(t)}
              className="panel"
              style={{
                padding: "14px 16px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                opacity: t.status === "completed" ? 0.65 : 1,
              }}
            >
              <div>
                <strong>{t.title}</strong>
                <div style={{ fontSize: 13, color: "var(--muted)" }}>{t.description}</div>
              </div>
              <span style={{ fontSize: 12, color: "var(--brand-deep)" }}>
                {t.status === "completed" ? "已完成" : `${t.estimatedMinutes} 分钟`}
              </span>
            </Link>
          ))}
        </div>
        <div style={{ marginTop: 12 }}>
          {done === tasks.length && tasks.length > 0 && (
            <p style={{ fontSize: 13, color: "var(--brand-deep)" }}>
              今日任务全部完成！还想继续练，可以再来一组。
            </p>
          )}
          <ExtraGroupButton primary={done === tasks.length && tasks.length > 0} onAdded={setTasks} />
        </div>
      </section>
    </main>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiGetMastery } from "@/lib/local-api";

type Overview = Awaited<ReturnType<typeof apiGetMastery>>["skills"];

const STATUS: Record<string, { label: string; color: string }> = {
  new: { label: "未学", color: "#9aa0a6" },
  learning: { label: "学习中", color: "#e07a3d" },
  familiar: { label: "基本掌握", color: "#3a8dde" },
  mastered: { label: "完全掌握", color: "#1f8a5b" },
};

/** 能力画像：每项能力的进度 + 各知识点掌握情况 */
export function MasteryPanel() {
  const [skills, setSkills] = useState<Overview | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiGetMastery()
      .then((d) => setSkills(d.skills))
      .catch((e) => setError(e instanceof Error ? e.message : "加载失败"));
  }, []);

  if (error) return <p style={{ color: "#c4473a" }}>{error}</p>;
  if (!skills) return <p style={{ color: "var(--muted)" }}>加载掌握情况…</p>;

  return (
    <div style={{ display: "grid", gap: 12 }}>
      {skills.map((s) => {
        const totalKp = s.points.length;
        const isOpen = open === s.skill;
        return (
          <div key={s.skill} className="panel" style={{ padding: 14 }}>
            <button
              type="button"
              onClick={() => setOpen(isOpen ? null : s.skill)}
              style={{ all: "unset", cursor: "pointer", display: "block", width: "100%" }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
                <strong>{s.label}</strong>
                <span>
                  {s.levelLabel}
                  {s.accuracy != null ? ` · 近期正确率 ${Math.round(s.accuracy * 100)}%` : ""}
                </span>
              </div>
              <div className="progress-track" style={{ marginTop: 6 }}>
                <div className="progress-fill" style={{ width: `${Math.max(4, s.progressInLevel)}%` }} />
              </div>
              <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 6 }}>
                本级进度 {s.progressInLevel}% · 已答 {s.answered} 题 · 知识点 {totalKp} 个：
                {(["mastered", "familiar", "learning"] as const).map((k) => (
                  <span key={k} style={{ color: STATUS[k].color, marginLeft: 6 }}>
                    {STATUS[k].label} {s.counts[k]}
                  </span>
                ))}
                {s.dueCount > 0 && <span style={{ marginLeft: 6 }}>· 待复习 {s.dueCount}</span>}
                <span style={{ marginLeft: 6 }}>{isOpen ? "收起 ▲" : "展开 ▼"}</span>
              </div>
            </button>
            {isOpen && (
              <div style={{ marginTop: 10 }}>
                {totalKp === 0 ? (
                  <p style={{ fontSize: 13, color: "var(--muted)" }}>还没有练习记录。</p>
                ) : (
                  <div style={{ display: "grid", gap: 6, maxHeight: 320, overflowY: "auto" }}>
                    {s.points.slice(0, 60).map((p) => (
                      <div
                        key={p.kpId}
                        style={{ display: "flex", justifyContent: "space-between", fontSize: 13, gap: 8 }}
                      >
                        <span>{p.label}</span>
                        <span style={{ color: STATUS[p.status].color, whiteSpace: "nowrap" }}>
                          {STATUS[p.status].label}
                          {p.accuracy != null ? ` · ${Math.round(p.accuracy * 100)}%` : ""}
                          {p.status !== "mastered" && p.nextReviewAt ? ` · ${p.nextReviewAt.slice(5)} 复习` : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <Link
                  href={`/practice?skill=${s.skill}`}
                  className="btn btn-secondary"
                  style={{ width: "100%", marginTop: 10 }}
                >
                  练习{s.label}
                </Link>
              </div>
            )}
          </div>
        );
      })}
      <p style={{ fontSize: 12, color: "var(--muted)", margin: 0 }}>
        「完全掌握」= 在当前难度连续答对 3 次以上，且通过了 1/3/7 天的间隔复习。
      </p>
    </div>
  );
}

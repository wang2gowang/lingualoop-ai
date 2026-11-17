"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SkillBars } from "@/components/SkillBars";
import { apiGetProfile } from "@/lib/local-api";
import type { SkillScores } from "@/lib/types";

export default function ReportPage() {
  const [skills, setSkills] = useState<SkillScores | null>(null);
  const [overall, setOverall] = useState("A1");
  const [report, setReport] = useState("");
  const [weak, setWeak] = useState<string[]>([]);

  useEffect(() => {
    const raw = sessionStorage.getItem("ll_report");
    if (raw) {
      const data = JSON.parse(raw);
      setSkills(data.skills);
      setOverall(data.overallLevel);
      setReport(data.report);
      setWeak(data.weakGrammar || []);
      return;
    }
    apiGetProfile()
      .then((d) => {
        if (d.profile) {
          setSkills(d.profile.skills);
          setOverall(d.profile.overallLevel);
          setReport(d.profile.reportSummary || "");
          setWeak(d.profile.weakGrammar || []);
        }
      })
      .catch(() => undefined);
  }, []);

  if (!skills) {
    return (
      <main style={{ padding: 24 }}>
        <p>加载报告中…</p>
      </main>
    );
  }

  return (
    <main style={{ padding: 20 }} className="anim-rise">
      <p style={{ color: "var(--muted)", marginBottom: 4 }}>个人英语能力画像</p>
      <h1 className="display" style={{ fontSize: 34, marginTop: 0 }}>
        综合水平 {overall}
      </h1>
      <p style={{ color: "var(--muted)", fontSize: 13 }}>
        以下为系统估计值，非正式 CEFR 认证。
      </p>

      <section className="panel" style={{ padding: 20, marginTop: 16 }}>
        <SkillBars skills={skills} />
      </section>

      {weak.length > 0 && (
        <section className="panel" style={{ padding: 20, marginTop: 14 }}>
          <h2 style={{ marginTop: 0, fontSize: 18 }}>薄弱语法</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {weak.map((w) => (
              <span key={w} className="chip">
                {w}
              </span>
            ))}
          </div>
        </section>
      )}

      <section className="panel" style={{ padding: 20, marginTop: 14 }}>
        <h2 style={{ marginTop: 0, fontSize: 18 }}>学习建议</h2>
        <pre
          style={{
            whiteSpace: "pre-wrap",
            fontFamily: "inherit",
            margin: 0,
            color: "var(--muted)",
            lineHeight: 1.6,
          }}
        >
          {report}
        </pre>
      </section>

      <Link href="/home" className="btn btn-primary" style={{ width: "100%", marginTop: 18 }}>
        查看今日学习计划
      </Link>
    </main>
  );
}

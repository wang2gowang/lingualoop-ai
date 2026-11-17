"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiMe } from "@/lib/local-api";

export default function LandingPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const me = await apiMe();
        if (me.user) {
          if (!me.profile?.placementCompleted) router.replace("/placement");
          else router.replace("/home");
          return;
        }
      } catch {
        /* ignore */
      }
      setReady(true);
    })();
  }, [router]);

  if (!ready) {
    return (
      <main style={{ padding: 24 }}>
        <p>加载中…</p>
      </main>
    );
  }

  return (
    <main style={{ padding: "28px 20px 40px" }} className="anim-rise">
      <div
        style={{
          minHeight: "72dvh",
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          gap: 18,
          position: "relative",
          overflow: "hidden",
          borderRadius: 28,
          padding: 24,
          background:
            "linear-gradient(160deg, rgba(15,122,95,0.92), rgba(10,90,70,0.88)), url('data:image/svg+xml;utf8,<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"800\" height=\"1000\"><defs><linearGradient id=\"g\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop stop-color=\"%23ffffff\" stop-opacity=\"0.08\"/><stop offset=\"1\" stop-color=\"%23ffffff\" stop-opacity=\"0\"/></linearGradient></defs><circle cx=\"650\" cy=\"180\" r=\"160\" fill=\"url(%23g)\"/><circle cx=\"120\" cy=\"780\" r=\"220\" fill=\"url(%23g)\"/></svg>') center/cover",
          color: "#fff",
          boxShadow: "var(--shadow)",
        }}
      >
        <p style={{ opacity: 0.85, letterSpacing: "0.08em", fontSize: 13 }}>
          AI-NATIVE ENGLISH
        </p>
        <h1
          className="display"
          style={{ fontSize: "clamp(40px, 11vw, 56px)", lineHeight: 1.05, margin: 0 }}
        >
          LinguaLoop
        </h1>
        <p style={{ margin: 0, fontSize: 17, lineHeight: 1.55, maxWidth: 320 }}>
          让教材适应你。测试水平、生成今日计划，在听说读写闭环中持续进步。
        </p>
        <div style={{ display: "flex", gap: 10, marginTop: 8, flexWrap: "wrap" }}>
          <Link href="/register" className="btn" style={{ background: "#fff", color: "var(--brand-deep)" }}>
            开始学习
          </Link>
          <Link href="/login" className="btn" style={{ background: "rgba(255,255,255,0.16)", color: "#fff" }}>
            已有账号
          </Link>
        </div>
      </div>
      <p style={{ color: "var(--muted)", fontSize: 13, marginTop: 18, textAlign: "center" }}>
        无 API Key 也可完整体验 · 数据保存在本机
      </p>
    </main>
  );
}

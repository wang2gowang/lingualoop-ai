"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { apiRegister } from "@/lib/local-api";

export default function RegisterPage() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await apiRegister({ email, password, displayName });
      router.push("/placement");
    } catch (err) {
      setError(err instanceof Error ? err.message : "注册失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ padding: 24 }} className="anim-rise">
      <p style={{ color: "var(--muted)", marginBottom: 8 }}>创建本机账号</p>
      <h1 className="display" style={{ fontSize: 36, marginTop: 0 }}>
        注册并开始测试
      </h1>
      <form onSubmit={onSubmit} className="panel" style={{ padding: 20, display: "grid", gap: 12 }}>
        <label>
          <div style={{ marginBottom: 6, fontSize: 13 }}>昵称</div>
          <input className="field" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
        </label>
        <label>
          <div style={{ marginBottom: 6, fontSize: 13 }}>邮箱</div>
          <input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          <div style={{ marginBottom: 6, fontSize: 13 }}>密码（至少 6 位）</div>
          <input className="field" type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required />
        </label>
        {error && <p style={{ color: "#c4473a", margin: 0 }}>{error}</p>}
        <button className="btn btn-primary" disabled={loading}>
          {loading ? "创建中…" : "注册并进入入学测试"}
        </button>
      </form>
      <p style={{ textAlign: "center", marginTop: 16 }}>
        已有账号？ <Link href="/login" style={{ color: "var(--brand)" }}>登录</Link>
      </p>
    </main>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { listLocalAccounts } from "@/lib/auth";
import { apiLogin, apiMe } from "@/lib/local-api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [accounts, setAccounts] = useState<{ email: string; displayName: string }[]>([]);

  useEffect(() => {
    listLocalAccounts().then(setAccounts).catch(() => undefined);
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await apiLogin({ email, password });
      const me = await apiMe();
      if (!me.profile?.placementCompleted) router.push("/placement");
      else router.push("/home");
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ padding: 24 }} className="anim-rise">
      <p style={{ color: "var(--muted)", marginBottom: 8 }}>欢迎回来</p>
      <h1 className="display" style={{ fontSize: 36, marginTop: 0 }}>
        登录 LinguaLoop
      </h1>
      <form onSubmit={onSubmit} className="panel" style={{ padding: 20, display: "grid", gap: 12 }}>
        <label>
          <div style={{ marginBottom: 6, fontSize: 13 }}>邮箱</div>
          <input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          <div style={{ marginBottom: 6, fontSize: 13 }}>密码</div>
          <input className="field" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {accounts.length > 0 && (
          <div>
            <div style={{ marginBottom: 6, fontSize: 13, color: "var(--muted)" }}>本机已有账号</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {accounts.map((a) => (
                <button
                  key={a.email}
                  type="button"
                  className="btn btn-secondary"
                  style={{ fontSize: 13 }}
                  onClick={() => setEmail(a.email)}
                >
                  {a.displayName}
                </button>
              ))}
            </div>
          </div>
        )}
        {error && <p style={{ color: "#c4473a", margin: 0 }}>{error}</p>}
        <button className="btn btn-primary" disabled={loading}>
          {loading ? "登录中…" : "登录"}
        </button>
      </form>
      <p style={{ textAlign: "center", marginTop: 16 }}>
        还没有账号？ <Link href="/register" style={{ color: "var(--brand)" }}>注册</Link>
      </p>
    </main>
  );
}

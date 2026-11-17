"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SkillBars } from "@/components/SkillBars";
import {
  apiGetProfile,
  apiLogout,
  apiPatchProfile,
  getAiSettings,
  saveAiSettings,
  apiTestAi,
} from "@/lib/local-api";
import type { UserProfile } from "@/lib/types";

const INTERESTS = ["科技", "商业", "游戏", "历史", "生活", "科学", "娱乐", "新闻"];

export default function ProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [saving, setSaving] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("https://api.openai.com/v1");
  const [model, setModel] = useState("gpt-4o-mini");
  const [aiSaved, setAiSaved] = useState("");

  async function load() {
    const d = await apiGetProfile();
    setProfile(d.profile);
  }

  useEffect(() => {
    load();
    const s = getAiSettings();
    setApiKey(s.apiKey);
    setBaseUrl(s.baseUrl);
    setModel(s.model);
  }, []);

  async function save(patch: Partial<{ interests: string[]; dailyMinutes: 15 | 30 | 60 }>) {
    setSaving(true);
    await apiPatchProfile(patch);
    await load();
    setSaving(false);
  }

  async function testAi() {
    saveAiSettings({ apiKey, baseUrl, model });
    setAiSaved("正在测试连接…");
    try {
      const r = await apiTestAi();
      setAiSaved(r.message);
    } catch {
      setAiSaved("测试失败，请检查设置");
    }
  }

  function saveAi() {
    saveAiSettings({ apiKey, baseUrl, model });
    setAiSaved(apiKey.trim() ? "已保存，将优先调用 AI" : "已清空，将使用本地内容与规则评分");
  }

  async function logout() {
    await apiLogout();
    router.push("/login");
  }

  if (!profile) {
    return <main style={{ padding: 24 }}><p>加载中…</p></main>;
  }

  return (
    <main style={{ padding: 20 }} className="anim-rise">
      <h1 className="display" style={{ fontSize: 32, marginBottom: 4 }}>
        {profile.displayName}
      </h1>
      <p style={{ color: "var(--muted)", marginTop: 0 }}>
        {profile.email} · 连续学习 {profile.streakDays} 天
      </p>

      <section className="panel" style={{ padding: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>能力画像 {profile.overallLevel}</h2>
          <span className="chip">约 {profile.masteredWordsEstimate} 词</span>
        </div>
        <div style={{ marginTop: 14 }}>
          <SkillBars skills={profile.skills} />
        </div>
        {profile.weakGrammar?.length > 0 && (
          <p style={{ fontSize: 13, color: "var(--muted)" }}>
            薄弱语法：{profile.weakGrammar.join("、")}
          </p>
        )}
      </section>

      <section className="panel" style={{ padding: 18, marginTop: 12 }}>
        <h2 style={{ marginTop: 0, fontSize: 18 }}>每日学习时长</h2>
        <div style={{ display: "flex", gap: 8 }}>
          {([15, 30, 60] as const).map((m) => (
            <button
              key={m}
              type="button"
              className={`btn ${profile.dailyMinutes === m ? "btn-primary" : "btn-secondary"}`}
              disabled={saving}
              onClick={() => save({ dailyMinutes: m })}
            >
              {m} 分钟
            </button>
          ))}
        </div>
      </section>

      <section className="panel" style={{ padding: 18, marginTop: 12 }}>
        <h2 style={{ marginTop: 0, fontSize: 18 }}>兴趣主题</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {INTERESTS.map((item) => {
            const on = profile.interests.includes(item);
            return (
              <button
                key={item}
                type="button"
                className={`btn ${on ? "btn-primary" : "btn-secondary"}`}
                disabled={saving}
                onClick={() => {
                  const interests = on
                    ? profile.interests.filter((x) => x !== item)
                    : [...profile.interests, item];
                  if (interests.length === 0) return;
                  save({ interests });
                }}
              >
                {item}
              </button>
            );
          })}
        </div>
      </section>

      <section className="panel" style={{ padding: 18, marginTop: 12 }}>
        <h2 style={{ marginTop: 0, fontSize: 18 }}>AI 接口（可选）</h2>
        <p style={{ marginTop: 0, color: "var(--muted)", fontSize: 13 }}>
          填写 OpenAI 兼容地址与 Key 后，词汇、语法、阅读、听力、写作、口语六类题都会按你的水平和薄弱知识点实时生成新题，并用 AI 批改写作和口语回答；失败时自动改用本地题库。留空则完全走本地题库与规则评分。密钥仅保存在本机，不会写进日志。
        </p>
        <label style={{ display: "grid", gap: 6, marginBottom: 10 }}>
          <span style={{ fontSize: 13 }}>API Base URL</span>
          <input className="field" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
        </label>
        <label style={{ display: "grid", gap: 6, marginBottom: 10 }}>
          <span style={{ fontSize: 13 }}>API Key</span>
          <input
            className="field"
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="sk-..."
          />
        </label>
        <label style={{ display: "grid", gap: 6, marginBottom: 10 }}>
          <span style={{ fontSize: 13 }}>模型</span>
          <input className="field" value={model} onChange={(e) => setModel(e.target.value)} />
        </label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn btn-primary" type="button" onClick={saveAi}>
            保存 AI 设置
          </button>
          <button className="btn btn-secondary" type="button" onClick={testAi} disabled={!apiKey.trim()}>
            测试连接
          </button>
        </div>
        {aiSaved && (
          <p style={{ marginBottom: 0, marginTop: 10, fontSize: 13, color: "var(--brand-deep)" }}>
            {aiSaved}
          </p>
        )}
      </section>

      {profile.reportSummary && (
        <section className="panel" style={{ padding: 18, marginTop: 12 }}>
          <h2 style={{ marginTop: 0, fontSize: 18 }}>最近评估报告</h2>
          <pre
            style={{
              whiteSpace: "pre-wrap",
              fontFamily: "inherit",
              margin: 0,
              color: "var(--muted)",
              fontSize: 13,
              lineHeight: 1.55,
            }}
          >
            {profile.reportSummary}
          </pre>
        </section>
      )}

      <button className="btn btn-ghost" style={{ width: "100%", marginTop: 16 }} onClick={logout}>
        退出登录
      </button>
    </main>
  );
}

/**
 * OpenAI-compatible AI client. Reads API key / base URL / model from
 * local settings (「我的」页面). Falls back to seeded content when unset.
 *
 * 安全：任何日志和错误信息都不会包含 API Key（会做脱敏处理）。
 */

import { getAiSettings } from "./ai-settings";

export const AI_TIMEOUT_MS = 25000;

export function isAiConfigured(): boolean {
  return Boolean(getAiSettings().apiKey?.trim());
}

export function getAiConfig() {
  const s = getAiSettings();
  return {
    apiKey: s.apiKey.trim(),
    baseUrl: (s.baseUrl || "https://api.openai.com/v1").replace(/\/$/, ""),
    model: s.model || "gpt-4o-mini",
  };
}

/** 去掉文本中的 Key / Bearer token，防止写进日志或界面 */
export function redactSecrets(text: string, apiKey?: string): string {
  let out = String(text ?? "");
  if (apiKey && apiKey.length >= 4) out = out.split(apiKey).join("***");
  out = out.replace(/sk-[A-Za-z0-9_\-]{6,}/g, "sk-***");
  out = out.replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, "Bearer ***");
  return out.slice(0, 300);
}

export type AiResult =
  | { ok: true; content: string }
  | { ok: false; error: string; status?: number };

function httpErrorZh(status: number): string {
  if (status === 401 || status === 403) return `AI Key 无效或没有权限（${status}），请到「我的」页面检查 Key。`;
  if (status === 404) return "AI 接口地址或模型名称不存在（404），请检查 API 地址和模型。";
  if (status === 429) return "AI 请求过于频繁或额度不足（429），请稍后再试。";
  if (status >= 500) return `AI 服务暂时不可用（${status}），请稍后再试。`;
  return `AI 请求失败（${status}）。`;
}

/** 底层请求：带超时、中文错误、Key 脱敏 */
export async function requestChat(
  messages: { role: "system" | "user"; content: string }[],
  opts: { json?: boolean; temperature?: number; timeoutMs?: number } = {}
): Promise<AiResult> {
  if (!isAiConfigured()) return { ok: false, error: "未配置 AI Key，已使用本地题库。" };
  const { apiKey, baseUrl, model } = getAiConfig();
  const timeoutMs = opts.timeoutMs ?? AI_TIMEOUT_MS;
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  // 双保险：abort 信号 + Promise 超时（原生网络层可能忽略 abort 信号）
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller?.abort();
      const e = new Error("timeout");
      e.name = "AbortError";
      reject(e);
    }, timeoutMs);
  });
  try {
    const res = await Promise.race([timeout, fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: opts.temperature ?? 0.4,
        ...(opts.json ? { response_format: { type: "json_object" } } : {}),
        messages,
      }),
      signal: controller?.signal,
    })]);
    if (!res.ok) {
      let detail = "";
      try {
        detail = redactSecrets(await res.text(), apiKey);
      } catch {
        // ignore
      }
      console.warn("AI request failed:", res.status, detail);
      return { ok: false, error: httpErrorZh(res.status), status: res.status };
    }
    const json = await Promise.race([timeout, res.json()]);
    const content = json?.choices?.[0]?.message?.content;
    if (!content || typeof content !== "string") return { ok: false, error: "AI 返回内容为空。" };
    return { ok: true, content };
  } catch (err) {
    const name = (err as { name?: string })?.name;
    if (name === "AbortError") {
      console.warn("AI request timeout");
      return { ok: false, error: `AI 请求超时（${Math.round(timeoutMs / 1000)} 秒），已改用本地题库。` };
    }
    console.warn("AI network error:", redactSecrets(String((err as Error)?.message || err), apiKey));
    return { ok: false, error: "无法连接 AI 接口，请检查网络或 API 地址。" };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** 从模型输出中解析 JSON（兼容 ```json 代码块包裹） */
export function parseJsonLoose(content: string): unknown {
  const trimmed = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new Error("invalid json");
  }
}

export async function chatJsonStrict(
  system: string,
  user: string,
  opts: { temperature?: number; timeoutMs?: number } = {}
): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  const r = await requestChat(
    [
      { role: "system", content: system + "\nRespond with valid JSON only." },
      { role: "user", content: user },
    ],
    { json: true, ...opts }
  );
  if (!r.ok) return r;
  try {
    return { ok: true, data: parseJsonLoose(r.content) };
  } catch {
    return { ok: false, error: "AI 返回的内容不是有效的 JSON，已改用本地题库。" };
  }
}

export async function chatJson<T>(
  system: string,
  user: string,
  fallback: () => T
): Promise<{ data: T; source: "ai" | "fallback" }> {
  if (!isAiConfigured()) {
    return { data: fallback(), source: "fallback" };
  }
  const r = await chatJsonStrict(system, user);
  if (!r.ok || !r.data || typeof r.data !== "object") {
    return { data: fallback(), source: "fallback" };
  }
  return { data: r.data as T, source: "ai" };
}

export async function chatText(
  system: string,
  user: string,
  fallback: () => string
): Promise<{ text: string; source: "ai" | "fallback" }> {
  if (!isAiConfigured()) {
    return { text: fallback(), source: "fallback" };
  }
  const r = await requestChat(
    [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    { temperature: 0.5 }
  );
  if (!r.ok) return { text: fallback(), source: "fallback" };
  return { text: r.content, source: "ai" };
}

/**
 * OpenAI-compatible AI client. Reads API key / base URL / model from
 * local settings (profile page). Falls back to seeded content when unset.
 */

import { getAiSettings } from "./ai-settings";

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

export async function chatJson<T>(
  system: string,
  user: string,
  fallback: () => T
): Promise<{ data: T; source: "ai" | "fallback" }> {
  if (!isAiConfigured()) {
    return { data: fallback(), source: "fallback" };
  }

  const { apiKey, baseUrl, model } = getAiConfig();
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system + "\nRespond with valid JSON only." },
          { role: "user", content: user },
        ],
      }),
    });

    if (!res.ok) {
      console.warn("AI request failed:", res.status, await res.text());
      return { data: fallback(), source: "fallback" };
    }

    const json = await res.json();
    const content = json.choices?.[0]?.message?.content;
    if (!content) return { data: fallback(), source: "fallback" };
    return { data: JSON.parse(content) as T, source: "ai" };
  } catch (err) {
    console.warn("AI error, using fallback:", err);
    return { data: fallback(), source: "fallback" };
  }
}

export async function chatText(
  system: string,
  user: string,
  fallback: () => string
): Promise<{ text: string; source: "ai" | "fallback" }> {
  if (!isAiConfigured()) {
    return { text: fallback(), source: "fallback" };
  }

  const { apiKey, baseUrl, model } = getAiConfig();
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.5,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    if (!res.ok) return { text: fallback(), source: "fallback" };
    const json = await res.json();
    const content = json.choices?.[0]?.message?.content;
    if (!content) return { text: fallback(), source: "fallback" };
    return { text: content, source: "ai" };
  } catch {
    return { text: fallback(), source: "fallback" };
  }
}

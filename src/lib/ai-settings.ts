const AI_SETTINGS_KEY = "ll_ai_settings";

export interface AiSettings {
  apiKey: string;
  baseUrl: string;
  model: string;
}

const DEFAULTS: AiSettings = {
  apiKey: "",
  baseUrl: "https://api.openai.com/v1",
  model: "gpt-4o-mini",
};

export function getAiSettings(): AiSettings {
  if (typeof window === "undefined") return { ...DEFAULTS };
  try {
    const raw = localStorage.getItem(AI_SETTINGS_KEY);
    if (!raw) return { ...DEFAULTS };
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveAiSettings(settings: Partial<AiSettings>) {
  const next = { ...getAiSettings(), ...settings };
  localStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(next));
  return next;
}

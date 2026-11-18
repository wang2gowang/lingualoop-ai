"use client";

import { Capacitor } from "@capacitor/core";

const LANG = "en-US";

const MISSING_TTS_HINT =
  "当前设备缺少英文语音包，无法朗读。请到系统设置安装「Google 文字转语音」引擎，并下载 English (US) 语音包后重试。";

function isNative(): boolean {
  return typeof window !== "undefined" && Capacitor.isNativePlatform();
}

type TtsPlugin = {
  isLanguageSupported: (o: {
    lang: string;
  }) => Promise<{ supported: boolean }>;
  getSupportedLanguages: () => Promise<{ languages: string[] }>;
};

async function hasEnglishTts(tts: TtsPlugin): Promise<boolean> {
  try {
    const direct = await tts.isLanguageSupported({ lang: LANG });
    if (direct.supported) return true;
  } catch {
    // fall through
  }
  try {
    const { languages } = await tts.getSupportedLanguages();
    return (languages || []).some((l) =>
      String(l).toLowerCase().replace("_", "-").startsWith("en"),
    );
  } catch {
    // If we cannot probe, attempt speak and let caller handle failure.
    return true;
  }
}

export type SpeakResult =
  | { ok: true }
  | { ok: false; message: string };

export async function speakEnglish(
  text: string,
  rate = 0.9,
): Promise<SpeakResult> {
  const trimmed = text?.trim();
  if (!trimmed) return { ok: true };

  if (isNative()) {
    try {
      const { TextToSpeech } = await import(
        "@capacitor-community/text-to-speech"
      );
      const langOk = await hasEnglishTts(TextToSpeech);
      if (!langOk) {
        return { ok: false, message: MISSING_TTS_HINT };
      }
      await TextToSpeech.stop();
      await TextToSpeech.speak({
        text: trimmed,
        lang: LANG,
        rate,
        pitch: 1.0,
        volume: 1.0,
      });
      return { ok: true };
    } catch {
      return {
        ok: false,
        message:
          "朗读失败。若仍无声音，请检查是否已安装 Google 文字转语音 / 英文语音包。",
      };
    }
  }

  if (typeof window === "undefined" || !window.speechSynthesis) {
    return {
      ok: false,
      message: "当前环境不支持语音朗读。",
    };
  }

  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(trimmed);
  u.lang = LANG;
  u.rate = rate;
  window.speechSynthesis.speak(u);
  return { ok: true };
}

export async function stopSpeaking(): Promise<void> {
  if (isNative()) {
    try {
      const { TextToSpeech } = await import(
        "@capacitor-community/text-to-speech"
      );
      await TextToSpeech.stop();
    } catch {
      // ignore
    }
    return;
  }
  if (typeof window !== "undefined" && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
}

// ============================================================== 语音识别
// 全应用所有“说话”按钮都经过这里 → SpeechController（src/lib/speech-session.ts）。

import {
  SpeechController,
  type ListenerHandle,
  type SpeechCallbacks,
  type SpeechOptions,
  type SpeechPluginLike,
} from "./speech-session";

export { SPEECH_HINTS, type ListenState } from "./speech-session";

type WebRecognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
};

/** 浏览器 Web Speech API 适配成与原生插件相同的接口（仅网页版开发调试用） */
function createWebSpeechPlugin(): SpeechPluginLike | null {
  if (typeof window === "undefined") return null;
  const SR =
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!SR) return null;
  const listeners = { partialResults: new Set<(d: { matches: string[] }) => void>(), listeningState: new Set<(d: { status: "started" | "stopped" }) => void>() };
  let rec: WebRecognition | null = null;
  const plugin = {
    available: async () => ({ available: true }),
    checkPermissions: async () => ({ speechRecognition: "granted" }),
    requestPermissions: async () => ({ speechRecognition: "granted" }),
    start: async () => {
      try {
        rec?.abort();
      } catch {
        // ignore
      }
      const r = new SR() as WebRecognition;
      r.lang = LANG;
      r.interimResults = true;
      r.continuous = false;
      r.maxAlternatives = 1;
      r.onstart = () => listeners.listeningState.forEach((f) => f({ status: "started" }));
      r.onresult = (ev) => {
        let t = "";
        for (let i = 0; i < ev.results.length; i++) t += ev.results[i]?.[0]?.transcript || "";
        listeners.partialResults.forEach((f) => f({ matches: [t] }));
      };
      r.onerror = () => listeners.listeningState.forEach((f) => f({ status: "stopped" }));
      r.onend = () => listeners.listeningState.forEach((f) => f({ status: "stopped" }));
      rec = r;
      r.start();
    },
    stop: async () => {
      try {
        rec?.stop();
      } catch {
        // ignore
      }
    },
    addListener: async (name: "partialResults" | "listeningState", fn: (d: never) => void): Promise<ListenerHandle> => {
      const set = listeners[name] as Set<unknown>;
      set.add(fn);
      return { remove: () => void set.delete(fn) };
    },
  };
  return plugin as unknown as SpeechPluginLike;
}

let pluginPromise: Promise<SpeechPluginLike | null> | null = null;

/** 原生插件是否可用：isNativePlatform() 之外再看插件是否已注册（个别 WebView 下前者判断不准） */
function hasNativeSpeech(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (Capacitor.isNativePlatform()) return true;
    return Capacitor.getPlatform() === "android" || Capacitor.isPluginAvailable("SpeechRecognition");
  } catch {
    return false;
  }
}

/**
 * 原生用 @capacitor-community/speech-recognition，网页用 Web Speech API；都没有返回 null。
 * 只在用户点按钮时调用；拿不到插件不缓存（下次点击会重试）。按钮本身永远显示，不依赖这里的结果。
 */
export function getSpeechPlugin(): Promise<SpeechPluginLike | null> {
  if (!pluginPromise) {
    const p = (async () => {
      if (hasNativeSpeech()) {
        try {
          const { SpeechRecognition } = await import("@capacitor-community/speech-recognition");
          return SpeechRecognition as unknown as SpeechPluginLike;
        } catch {
          return null;
        }
      }
      return createWebSpeechPlugin();
    })();
    pluginPromise = p;
    void p.then((r) => {
      if (!r && pluginPromise === p) pluginPromise = null;
    });
  }
  return pluginPromise;
}

/** 仅测试用：注入一个假的插件（传 undefined 恢复默认行为） */
export function __setSpeechPluginForTests(p: SpeechPluginLike | null | undefined): void {
  pluginPromise = p === undefined ? null : Promise.resolve(p);
}

/** 唯一的语音识别入口：每个说话按钮创建一个控制器 */
export function createSpeechController(cb: SpeechCallbacks, opts?: SpeechOptions): SpeechController {
  return new SpeechController(getSpeechPlugin, cb, { language: LANG, ...opts });
}

export function isNativePlatform(): boolean {
  return isNative();
}

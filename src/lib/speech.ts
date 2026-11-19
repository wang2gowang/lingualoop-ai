"use client";

import { Capacitor } from "@capacitor/core";
import type { HoldToTalkBridge } from "@/lib/hold-to-talk";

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

type RecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort?: () => void;
  onresult: ((ev: { results: SpeechRecognitionResultList }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function getSpeechRecognitionCtor(): (new () => RecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const SR =
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).SpeechRecognition ||
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).webkitSpeechRecognition;
  return SR || null;
}

/** Web Speech API recognizer (browser only). */
export function createRecognizer(): RecognitionLike | null {
  const SR = getSpeechRecognitionCtor();
  if (!SR) return null;
  const rec = new SR();
  rec.lang = LANG;
  rec.interimResults = false;
  rec.continuous = false;
  return rec;
}

function createHoldRecognizer(): RecognitionLike | null {
  const SR = getSpeechRecognitionCtor();
  if (!SR) return null;
  const rec = new SR();
  rec.lang = LANG;
  rec.interimResults = true;
  rec.continuous = true;
  return rec;
}

export async function isNativeSpeechAvailable(): Promise<boolean> {
  if (!isNative()) return false;
  try {
    const { SpeechRecognition } = await import(
      "@capacitor-community/speech-recognition"
    );
    const { available } = await SpeechRecognition.available();
    return !!available;
  } catch {
    return false;
  }
}

export async function ensureMicPermission(): Promise<boolean> {
  if (!isNative()) return true;
  try {
    const { SpeechRecognition } = await import(
      "@capacitor-community/speech-recognition"
    );
    let status = await SpeechRecognition.checkPermissions();
    if (status.speechRecognition !== "granted") {
      status = await SpeechRecognition.requestPermissions();
    }
    return status.speechRecognition === "granted";
  } catch {
    return false;
  }
}

/**
 * Fire-and-forget native stop. Never await the plugin Promise — older
 * plugin builds never resolve stop(), which used to freeze the UI.
 */
export function stopNativeRecognition(): void {
  if (!isNative()) return;
  void (async () => {
    try {
      const { SpeechRecognition } = await import(
        "@capacitor-community/speech-recognition"
      );
      const p = SpeechRecognition.stop();
      void Promise.resolve(p).catch(() => undefined);
    } catch {
      // ignore
    }
  })();
}

export function isNativePlatform(): boolean {
  return isNative();
}

export async function createNativeSpeechBridge(): Promise<HoldToTalkBridge> {
  const { SpeechRecognition } = await import(
    "@capacitor-community/speech-recognition"
  );
  return {
    async start(opts) {
      await SpeechRecognition.start({
        language: opts.language,
        maxResults: opts.maxResults,
        prompt: opts.prompt,
        partialResults: true,
        popup: false,
      });
    },
    stop() {
      try {
        return SpeechRecognition.stop();
      } catch {
        // ignore
      }
    },
    async addPartialListener(cb) {
      const handle = await SpeechRecognition.addListener(
        "partialResults",
        (data) => {
          cb((data?.matches || []).map((m) => String(m)));
        },
      );
      return () => {
        void handle.remove();
      };
    },
    ensurePermission: ensureMicPermission,
  };
}

export function createWebSpeechBridge(): HoldToTalkBridge | null {
  const rec = createHoldRecognizer();
  if (!rec) return null;

  return {
    async start() {
      rec.start();
    },
    stop() {
      try {
        rec.stop();
      } catch {
        try {
          rec.abort?.();
        } catch {
          // ignore
        }
      }
    },
    addPartialListener(cb) {
      rec.onresult = (ev) => {
        const results = ev.results;
        let text = "";
        for (let i = 0; i < results.length; i++) {
          text += results[i]?.[0]?.transcript || "";
        }
        const trimmed = text.trim();
        if (trimmed) cb([trimmed]);
      };
      return () => {
        rec.onresult = null;
      };
    },
    addErrorListener(cb) {
      rec.onerror = (ev) => {
        cb(ev?.error || "");
      };
      return () => {
        rec.onerror = null;
      };
    },
  };
}


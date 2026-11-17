"use client";

import { useEffect, useRef, useState } from "react";
import {
  createRecognizer,
  isNativePlatform,
  isNativeSpeechAvailable,
  recognizeOnceNative,
  stopNativeRecognition,
} from "@/lib/speech";

export function MicButton({
  onResult,
  disabled,
}: {
  onResult: (text: string) => void;
  disabled?: boolean;
}) {
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(true);
  const [hint, setHint] = useState("");
  const [mode, setMode] = useState<"pending" | "native" | "web" | "none">(
    "pending",
  );
  const recRef = useRef<ReturnType<typeof createRecognizer>>(null);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      if (isNativePlatform()) {
        const ok = await isNativeSpeechAvailable();
        if (cancelled) return;
        if (ok) {
          setMode("native");
          setSupported(true);
          return;
        }
        setMode("none");
        setSupported(false);
        setHint(
          "当前环境不支持语音识别（常见于部分 Android 设备），请直接打字输入。",
        );
        return;
      }

      const rec = createRecognizer();
      if (!rec) {
        if (cancelled) return;
        setMode("none");
        setSupported(false);
        setHint(
          "当前环境不支持语音识别（常见于部分 Android WebView），请直接打字输入。",
        );
        return;
      }

      rec.onresult = (ev) => {
        const text = ev.results?.[0]?.[0]?.transcript || "";
        if (text) onResultRef.current(text);
        setListening(false);
        setHint("");
      };
      rec.onerror = (ev) => {
        setListening(false);
        const code = ev?.error || "";
        if (code === "not-allowed" || code === "service-not-allowed") {
          setHint("麦克风权限被拒绝，请在系统设置中允许，或改用文字输入。");
        } else if (code === "network") {
          setHint("语音识别暂时不可用，请改用文字输入。");
        } else {
          setHint("语音识别失败，请改用文字输入。");
        }
      };
      rec.onend = () => setListening(false);
      recRef.current = rec;
      if (cancelled) return;
      setMode("web");
      setSupported(true);
    })();

    return () => {
      cancelled = true;
      void stopNativeRecognition();
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  if (mode === "pending") {
    return (
      <p style={{ color: "var(--muted)", fontSize: 13, margin: 0 }}>
        正在检测语音识别…
      </p>
    );
  }

  if (!supported) {
    return (
      <p style={{ color: "var(--muted)", fontSize: 13, margin: 0 }}>
        {hint || "当前浏览器不支持语音识别，请直接打字输入。"}
      </p>
    );
  }

  return (
    <div style={{ display: "grid", gap: 6 }}>
      <button
        type="button"
        className={`btn ${listening ? "btn-primary anim-pulse" : "btn-secondary"}`}
        disabled={disabled}
        onClick={() => {
          void (async () => {
            if (mode === "native") {
              if (listening) {
                await stopNativeRecognition();
                setListening(false);
                return;
              }
              setHint("");
              setListening(true);
              try {
                const text = await recognizeOnceNative();
                if (text) onResultRef.current(text);
                setHint("");
              } catch (e) {
                const msg =
                  e instanceof Error
                    ? e.message
                    : "语音识别失败，请改用文字输入。";
                setHint(msg);
              } finally {
                setListening(false);
              }
              return;
            }

            const rec = recRef.current;
            if (!rec) return;
            try {
              if (listening) {
                rec.stop();
                setListening(false);
                return;
              }
              setHint("");
              setListening(true);
              rec.start();
            } catch {
              setListening(false);
              setHint("无法启动语音识别，请改用文字输入。");
            }
          })();
        }}
      >
        {listening ? "聆听中… 点击停止" : "🎤 点击开始说话"}
      </button>
      {hint && (
        <p style={{ color: "var(--muted)", fontSize: 13, margin: 0 }}>{hint}</p>
      )}
    </div>
  );
}

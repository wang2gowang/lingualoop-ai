"use client";

import { useEffect, useRef, useState } from "react";
import { createSpeechController, stopSpeaking, type ListenState } from "@/lib/speech";
import type { SpeechController } from "@/lib/speech-session";

/**
 * 全应用唯一的语音输入按钮（口语陪练、分级测评口语题、练习里的跟读 / 口语题都用它）。
 * 状态由 SpeechController 管理：点“停止”一定会退出聆听状态，并把已识别的文字交给 onResult。
 */
export function MicButton({
  onResult,
  disabled,
}: {
  onResult: (text: string) => void;
  disabled?: boolean;
}) {
  const [state, setState] = useState<ListenState>("idle");
  const [live, setLive] = useState("");
  const [hint, setHint] = useState("");
  const [support, setSupport] = useState<"pending" | "yes" | "no">("pending");
  const ctrlRef = useRef<SpeechController | null>(null);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  useEffect(() => {
    let alive = true;
    const ctrl = createSpeechController({
      onState: (st, text) => {
        if (!alive) return;
        setState(st);
        setLive(st === "idle" ? "" : text);
      },
      onResult: (text) => {
        if (alive) onResultRef.current(text);
      },
      onHint: (h) => {
        if (alive) setHint(h);
      },
    });
    ctrlRef.current = ctrl;
    void ctrl.probe().then((r) => {
      if (!alive) return;
      setSupport(r.supported ? "yes" : "no");
      if (!r.supported && r.hint) setHint(r.hint);
    });
    return () => {
      alive = false;
      ctrl.dispose(); // 卸载时停止识别、移除监听
      ctrlRef.current = null;
    };
  }, []);

  // 父组件禁用按钮（如正在提交）时，确保不会停在聆听状态
  useEffect(() => {
    if (disabled) ctrlRef.current?.stop();
  }, [disabled]);

  if (support === "pending") {
    return <p style={{ color: "var(--muted)", fontSize: 13, margin: 0 }}>正在检测语音识别…</p>;
  }

  if (support === "no") {
    return (
      <p style={{ color: "var(--muted)", fontSize: 13, margin: 0 }}>
        {hint || "当前环境不支持语音识别，请直接打字输入。"}
      </p>
    );
  }

  const active = state !== "idle";
  const label =
    state === "starting"
      ? "准备中… 点击取消"
      : state === "listening"
        ? "聆听中… 点击停止"
        : state === "processing"
          ? "识别中… 点击结束"
          : "🎤 点击开始说话";

  return (
    <div style={{ display: "grid", gap: 6 }}>
      <button
        type="button"
        className={`btn ${active ? "btn-primary anim-pulse" : "btn-secondary"}`}
        disabled={disabled && !active}
        onClick={() => {
          const c = ctrlRef.current;
          if (!c) return;
          if (c.isActive()) {
            c.stop();
            return;
          }
          setHint("");
          void stopSpeaking();
          void c.start();
        }}
      >
        {label}
      </button>
      {active && live && <p style={{ color: "var(--brand-deep)", fontSize: 14, margin: 0 }}>{live}</p>}
      {active && !live && state === "listening" && (
        <p style={{ color: "var(--muted)", fontSize: 13, margin: 0 }}>
          请用英语说，说完停顿一下会自动结束；最长 30 秒。
        </p>
      )}
      {!active && hint && <p style={{ color: "var(--muted)", fontSize: 13, margin: 0 }}>{hint}</p>}
    </div>
  );
}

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
  const ctrlRef = useRef<SpeechController | null>(null);
  const aliveRef = useRef(true);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  // 按钮永远显示：不做 available() / 权限 / 平台的预检查，也不等待挂载完成（SSR 输出里就有按钮）。
  // 控制器在首次点击或挂载时按需创建；能不能识别只在点了之后才知道，失败就在按钮下方提示打字。
  const ensureCtrl = (): SpeechController => {
    if (!ctrlRef.current) {
      ctrlRef.current = createSpeechController({
        onState: (st, text) => {
          if (!aliveRef.current) return;
          setState(st);
          setLive(st === "idle" ? "" : text);
        },
        onResult: (text) => {
          if (aliveRef.current) onResultRef.current(text);
        },
        onHint: (h) => {
          if (aliveRef.current) setHint(h);
        },
      });
    }
    return ctrlRef.current;
  };

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      ctrlRef.current?.dispose(); // 卸载时停止识别、移除监听
      ctrlRef.current = null;
    };
  }, []);

  // 父组件禁用按钮（如正在提交）时，确保不会停在聆听状态
  useEffect(() => {
    if (disabled) ctrlRef.current?.stop();
  }, [disabled]);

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
          const c = ensureCtrl();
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

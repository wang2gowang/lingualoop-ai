"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  createHoldToTalkSession,
  type HoldToTalkSession,
  UNSUPPORTED_HINT,
} from "@/lib/hold-to-talk";
import {
  createNativeSpeechBridge,
  createWebSpeechBridge,
  isNativePlatform,
} from "@/lib/speech";

export const MIC_IDLE_LABEL = "🎤 按住说话";
export const MIC_HOLD_LABEL = "松开结束";

export function MicButton({
  onResult,
  disabled,
}: {
  onResult: (text: string) => void;
  disabled?: boolean;
}) {
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState("");
  const [hint, setHint] = useState("");
  const sessionRef = useRef<HoldToTalkSession | null>(null);
  const creatingRef = useRef<Promise<HoldToTalkSession | null> | null>(null);
  const onResultRef = useRef(onResult);
  const releasedRef = useRef(true);
  onResultRef.current = onResult;

  useEffect(() => {
    return () => {
      sessionRef.current?.destroy();
      sessionRef.current = null;
    };
  }, []);

  async function ensureSession(): Promise<HoldToTalkSession | null> {
    if (sessionRef.current) return sessionRef.current;
    if (creatingRef.current) return creatingRef.current;

    const task = (async () => {
      const options = {
        graceMs: 500,
        onState: (s: {
          listening: boolean;
          holding: boolean;
          partialText: string;
          hint: string;
        }) => {
          setListening(s.listening || s.holding);
          setPartial(s.partialText);
          setHint(s.hint);
        },
        onResult: (text: string) => onResultRef.current(text),
      };

      if (isNativePlatform()) {
        try {
          const bridge = await createNativeSpeechBridge();
          const session = createHoldToTalkSession(bridge, options);
          sessionRef.current = session;
          return session;
        } catch {
          setHint(UNSUPPORTED_HINT);
          return null;
        }
      }

      const web = createWebSpeechBridge();
      if (!web) {
        setHint(UNSUPPORTED_HINT);
        return null;
      }
      const session = createHoldToTalkSession(web, options);
      sessionRef.current = session;
      return session;
    })();

    creatingRef.current = task;
    try {
      return await task;
    } finally {
      creatingRef.current = null;
    }
  }

  function handlePointerDown(e: PointerEvent<HTMLButtonElement>) {
    if (disabled || e.button !== 0) return;
    e.preventDefault();
    releasedRef.current = false;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Some environments do not support pointer capture.
    }
    void (async () => {
      const session = await ensureSession();
      if (releasedRef.current) {
        session?.release();
        return;
      }
      if (!session) return;
      await session.press();
      if (releasedRef.current) session.release();
    })();
  }

  function handleRelease() {
    releasedRef.current = true;
    sessionRef.current?.release();
  }

  const label = listening
    ? partial
      ? `${MIC_HOLD_LABEL} · ${partial}`
      : MIC_HOLD_LABEL
    : MIC_IDLE_LABEL;

  return (
    <div style={{ display: "grid", gap: 6 }}>
      <button
        type="button"
        className={`btn ${listening ? "btn-primary anim-pulse" : "btn-secondary"}`}
        disabled={disabled}
        style={{
          touchAction: "none",
          userSelect: "none",
          WebkitUserSelect: "none",
        }}
        onPointerDown={handlePointerDown}
        onPointerUp={handleRelease}
        onPointerCancel={handleRelease}
        onLostPointerCapture={handleRelease}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {label}
      </button>
      {hint && (
        <p style={{ color: "var(--muted)", fontSize: 13, margin: 0 }}>{hint}</p>
      )}
    </div>
  );
}

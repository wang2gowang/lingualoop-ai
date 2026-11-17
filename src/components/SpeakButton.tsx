"use client";

import { useState } from "react";
import { speakEnglish, stopSpeaking } from "@/lib/speech";

export function SpeakButton({
  text,
  label = "播放发音",
  rate = 0.9,
}: {
  text: string;
  label?: string;
  rate?: number;
}) {
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");

  return (
    <div style={{ display: "grid", gap: 6 }}>
      <button
        type="button"
        className="btn btn-secondary"
        disabled={busy || !text?.trim()}
        onClick={() => {
          void (async () => {
            setHint("");
            setBusy(true);
            try {
              await stopSpeaking();
              const result = await speakEnglish(text, rate);
              if (!result.ok) setHint(result.message);
            } catch {
              setHint("朗读失败，请稍后重试。");
            } finally {
              setBusy(false);
            }
          })();
        }}
      >
        ♪ {busy ? "播放中…" : label}
      </button>
      {hint && (
        <p style={{ color: "var(--muted)", fontSize: 13, margin: 0 }}>{hint}</p>
      )}
    </div>
  );
}

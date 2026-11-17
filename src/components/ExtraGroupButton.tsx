"use client";

import { useState } from "react";
import { apiAddExtraGroup } from "@/lib/local-api";
import type { DailyTask } from "@/lib/types";

/** 「再来一组」：按最新掌握度追加薄弱项练习 */
export function ExtraGroupButton({
  onAdded,
  primary,
}: {
  onAdded: (tasks: DailyTask[]) => void;
  primary?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <button
        type="button"
        className={primary ? "btn btn-primary" : "btn btn-secondary"}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setMsg("");
          try {
            const d = await apiAddExtraGroup();
            onAdded(d.tasks || []);
            setMsg("已按最新掌握情况追加 2 项薄弱练习。");
          } catch (e) {
            setMsg(e instanceof Error ? e.message : "追加失败，请重试");
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "正在安排…" : "再来一组"}
      </button>
      {msg && <span style={{ fontSize: 12, color: "var(--muted)" }}>{msg}</span>}
    </div>
  );
}

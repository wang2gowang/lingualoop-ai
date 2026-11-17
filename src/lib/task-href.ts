import type { DailyTask } from "./types";

/** 今日任务 → 页面地址 */
export function taskHref(t: DailyTask): string {
  const q = `?taskId=${t.id}`;
  switch (t.type) {
    case "vocabulary":
      return `/learn/vocab${q}`;
    case "reading":
      return `/learn/reading${q}`;
    case "listening":
      return `/learn/listening${q}`;
    case "speaking":
      return `/speaking${q}`;
    case "review":
      return `/learn/review${q}`;
    case "practice":
    case "writing": {
      const skill = String(t.payload?.skill || (t.type === "writing" ? "writing" : "vocabulary"));
      const count = t.payload?.count ? `&count=${t.payload.count}` : "";
      return `/practice?skill=${skill}${count}&taskId=${t.id}`;
    }
    default:
      return "/learn";
  }
}

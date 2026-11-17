import { addDays, todayStr } from "./db";

/** Default intervals in days by mastery stage 0..5 */
export const SRS_INTERVALS = [0, 1, 3, 7, 14, 30];

export function nextReviewDate(mastery: number, remembered: boolean): {
  mastery: number;
  nextReviewAt: string;
  stability: number;
} {
  let m = mastery;
  if (remembered) {
    m = Math.min(5, m + 1);
  } else {
    m = Math.max(0, m - 1);
  }
  const days = SRS_INTERVALS[m] ?? 30;
  return {
    mastery: m,
    nextReviewAt: addDays(todayStr(), days),
    stability: m / 5,
  };
}

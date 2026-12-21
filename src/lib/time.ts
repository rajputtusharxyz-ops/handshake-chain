const IST_OFFSET_MINUTES = 330; // UTC+05:30
const IST_OFFSET_MS = IST_OFFSET_MINUTES * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Launch epoch used to compute human-friendly Puzzle #1, #2, ... */
export const PUZZLE_EPOCH_IST = "2026-12-21";

export function parseResetTimeMinutes(resetTimeIST: string = "00:00"): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(resetTimeIST.trim());
  if (!match) return 0;
  const hh = Math.min(23, Math.max(0, Number(match[1])));
  const mm = Math.min(59, Math.max(0, Number(match[2])));
  return hh * 60 + mm;
}

export function getISTDateString(
  now: Date = new Date(),
  resetTimeIST: string = "00:00"
): string {
  const resetOffsetMs = parseResetTimeMinutes(resetTimeIST) * 60 * 1000;
  const shiftedMs = now.getTime() + IST_OFFSET_MS - resetOffsetMs;
  const istTime = new Date(shiftedMs);
  const year = istTime.getUTCFullYear();
  const month = String(istTime.getUTCMonth() + 1).padStart(2, "0");
  const day = String(istTime.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getMsUntilNextMidnightIST(
  now: Date = new Date(),
  resetTimeIST: string = "00:00"
): number {
  const resetOffsetMs = parseResetTimeMinutes(resetTimeIST) * 60 * 1000;
  const shiftedMs = now.getTime() + IST_OFFSET_MS - resetOffsetMs;
  const elapsedToday = ((shiftedMs % DAY_MS) + DAY_MS) % DAY_MS;
  const remaining = DAY_MS - elapsedToday;
  return remaining === 0 ? DAY_MS : remaining;
}

export function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

export function formatElapsedTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatDecimalTimer(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function addDaysToDateString(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utc = Date.UTC(y, m - 1, d) + deltaDays * DAY_MS;
  const dt = new Date(utc);
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dt.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function diffDaysBetweenDates(fromDateStr: string, toDateStr: string): number {
  const [y1, m1, d1] = fromDateStr.split("-").map(Number);
  const [y2, m2, d2] = toDateStr.split("-").map(Number);
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / DAY_MS);
}

export function getPuzzleNumber(
  dateStr: string,
  epochStr: string = PUZZLE_EPOCH_IST
): number {
  const diff = diffDaysBetweenDates(epochStr, dateStr);
  return Math.max(1, diff + 1);
}

/**
 * Snaps any YYYY-MM-DD date string to the Monday of that ISO week (Mon-Sun).
 */
export function getMondayOfWeek(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
  const offsetFromMonday = (utcDay + 6) % 7;
  return addDaysToDateString(dateStr, -offsetFromMonday);
}

export function getWeekDatesFromMonday(mondayDateStr: string): string[] {
  const mon = getMondayOfWeek(mondayDateStr);
  return Array.from({ length: 7 }, (_, i) => addDaysToDateString(mon, i));
}

export function formatShortDateLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function getShortWeekdayLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
}

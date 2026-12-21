import {
  diffDaysBetweenDates,
  getISTDateString,
  getWeekDatesFromMonday,
  PUZZLE_EPOCH_IST,
} from "./time";
import type { StoredDayProgress, WeekStripDayItem } from "./types";

const STORAGE_KEY = "hc_progress_v2";
const LEGACY_STORAGE_KEY = "hc_progress_v1";

export type ProgressMap = Record<string, StoredDayProgress>;

export const WEEKLY_TITLES = [
  "Chain Architect",
  "Handshake Legend",
  "Certified Connection Freak",
  "The Human LinkedIn",
  "Six Degrees Demon",
  "Ultimate Networker",
] as const;

export type WeeklyTitle = (typeof WEEKLY_TITLES)[number];

export function loadAllProgress(): ProgressMap {
  if (typeof window === "undefined") return {};
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as ProgressMap;
    for (const key of Object.keys(parsed)) {
      const item = parsed[key];
      if (typeof item.elapsedSeconds !== "number") item.elapsedSeconds = 0;
      if (item.dayNumber === undefined) item.dayNumber = null;
      item.steps = (item.steps ?? []).map((s) => ({
        ...s,
        nature: s.nature ?? "Documented connection",
      }));
    }
    return parsed;
  } catch {
    return {};
  }
}

export function saveDayProgress(progress: StoredDayProgress): ProgressMap {
  const all = loadAllProgress();
  all[progress.date] = progress;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore quota errors
  }
  return all;
}

export function isOnTimeSolve(
  entry: StoredDayProgress,
  resetTimeIST: string = "00:00"
): boolean {
  if (!entry.completed || entry.score === null) return false;
  if (typeof entry.solvedOnDate === "boolean") {
    return entry.solvedOnDate;
  }
  if (!entry.completedAt) return false;
  const completedDateIST = getISTDateString(
    new Date(entry.completedAt),
    resetTimeIST
  );
  return completedDateIST === entry.date;
}

export function determineWeeklyTitle(
  completedDays: StoredDayProgress[]
): WeeklyTitle {
  if (completedDays.length === 0) return "Chain Architect";
  const avgScore =
    completedDays.reduce((sum, d) => sum + (d.score ?? 0), 0) /
    completedDays.length;
  const totalWrongs = completedDays.reduce((sum, d) => sum + d.wrongTries, 0);
  const avgTime =
    completedDays.reduce((sum, d) => sum + (d.elapsedSeconds ?? 0), 0) /
    completedDays.length;

  if (avgScore >= 96 && totalWrongs <= 1) return "Chain Architect";
  if (avgTime <= 90 && avgScore >= 88) return "Six Degrees Demon";
  if (avgScore >= 90) return "Handshake Legend";
  if (avgScore >= 80) return "The Human LinkedIn";
  if (totalWrongs >= 6) return "Certified Connection Freak";
  return "Ultimate Networker";
}

export interface PlayerStats {
  gamesStarted: number;
  gamesWon: number;
  winRate: number;
  currentStreak: number;
  maxStreak: number;
  hasStartedStreak: boolean;
  firstOnTimeDate: string | null;
  averageScore: number;
  bestScore: number;
  averageTimeSeconds: number;
  weeklyCompleted: number;
  weeklyTotal: number;
  weeklyTitle: WeeklyTitle | null;
  recentDays: StoredDayProgress[];
}

export function computeStats(
  map: ProgressMap,
  todayIST: string,
  weekDates: string[] | WeekStripDayItem[] = [],
  options: { firstPuzzleDateIST?: string; resetTimeIST?: string } = {}
): PlayerStats {
  const firstPuzzleDateIST = options.firstPuzzleDateIST ?? PUZZLE_EPOCH_IST;
  const resetTimeIST = options.resetTimeIST ?? "00:00";

  const entries = Object.values(map).sort((a, b) =>
    b.date.localeCompare(a.date)
  );
  const gamesStarted = entries.length;
  const completed = entries.filter((e) => e.completed && e.score !== null);
  const gamesWon = completed.length;
  const winRate =
    gamesStarted > 0 ? Math.round((gamesWon / gamesStarted) * 100) : 0;

  const averageScore =
    gamesWon > 0
      ? Math.round(
          completed.reduce((sum, e) => sum + (e.score ?? 0), 0) / gamesWon
        )
      : 0;

  const bestScore =
    gamesWon > 0
      ? Math.max(...completed.map((e) => e.score ?? 0))
      : 0;

  const averageTimeSeconds =
    gamesWon > 0
      ? Math.round(
          completed.reduce((sum, e) => sum + (e.elapsedSeconds ?? 0), 0) /
            gamesWon
        )
      : 0;

  // Streak ONLY counts puzzles >= firstPuzzleDateIST that were solved on their own IST date.
  // Archive solves do NOT extend streaks, and days before the player's first on-time solve never count as missed.
  const onTimeDatesAsc = completed
    .filter(
      (e) =>
        e.date >= firstPuzzleDateIST && isOnTimeSolve(e, resetTimeIST)
    )
    .map((e) => e.date)
    .sort();

  const firstOnTimeDate = onTimeDatesAsc[0] ?? null;
  const hasStartedStreak = firstOnTimeDate !== null;

  let maxStreak = 0;
  let run = 0;
  let prevDate: string | null = null;

  for (const d of onTimeDatesAsc) {
    if (prevDate && diffDaysBetweenDates(prevDate, d) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > maxStreak) maxStreak = run;
    prevDate = d;
  }

  let currentStreak = 0;
  if (onTimeDatesAsc.length > 0) {
    const latestOnTime = onTimeDatesAsc[onTimeDatesAsc.length - 1];
    const gapToToday = diffDaysBetweenDates(latestOnTime, todayIST);
    if (gapToToday >= 0 && gapToToday <= 1) {
      currentStreak = 1;
      for (let i = onTimeDatesAsc.length - 2; i >= 0; i--) {
        if (diffDaysBetweenDates(onTimeDatesAsc[i], onTimeDatesAsc[i + 1]) === 1) {
          currentStreak += 1;
        } else {
          break;
        }
      }
    }
  }

  const resolvedWeekDates: string[] =
    weekDates.length > 0
      ? weekDates.map((w) => (typeof w === "string" ? w : w.date))
      : getWeekDatesFromMonday(todayIST);

  const onTimeSet = new Set(onTimeDatesAsc);
  const weeklyOnTimeCompleted = completed.filter(
    (c) => resolvedWeekDates.includes(c.date) && onTimeSet.has(c.date)
  );
  const weeklyTotal = 7;
  const weeklyCompleted = Math.min(weeklyTotal, weeklyOnTimeCompleted.length);
  const weeklyTitle =
    weeklyCompleted >= weeklyTotal
      ? determineWeeklyTitle(weeklyOnTimeCompleted)
      : null;

  return {
    gamesStarted,
    gamesWon,
    winRate,
    currentStreak,
    maxStreak,
    hasStartedStreak,
    firstOnTimeDate,
    averageScore,
    bestScore,
    averageTimeSeconds,
    weeklyCompleted,
    weeklyTotal,
    weeklyTitle,
    recentDays: entries.slice(0, 14),
  };
}

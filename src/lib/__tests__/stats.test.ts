import { describe, expect, it } from "vitest";
import { computeStats, WEEKLY_TITLES, type ProgressMap } from "@/lib/stats";
import { addDaysToDateString } from "@/lib/time";
import type { StoredDayProgress } from "@/lib/types";

function makeWeekDates(start = "2026-12-21"): string[] {
  return Array.from({ length: 7 }, (_, idx) => addDaysToDateString(start, idx));
}

function makeCompletedDay(
  date: string,
  dayNumber: number,
  score: number,
  options: { elapsedSeconds?: number; solvedOnDate?: boolean } = {}
): StoredDayProgress {
  const solvedOnDate = options.solvedOnDate ?? true;
  return {
    date,
    puzzleNumber: dayNumber,
    dayNumber,
    personAId: `a${dayNumber}`,
    personBId: `b${dayNumber}`,
    par: 6,
    chainIds: ["1", "2", "3", "4", "5", "6", "7"],
    steps: Array.from({ length: 6 }, () => ({
      fromId: "1",
      toId: "2",
      note: "Met",
      nature: "In-person meeting",
      year: 2024,
      sourceUrl: "https://example.com",
      verified: true,
    })),
    wrongTries: 0,
    undos: 0,
    events: ["link", "link", "link", "link", "link", "link", "finish"],
    elapsedSeconds: options.elapsedSeconds ?? 80,
    completed: true,
    score,
    completedAt: solvedOnDate
      ? `${date}T12:00:00+05:30`
      : `${addDaysToDateString(date, 2)}T12:00:00+05:30`,
    solvedOnDate,
  };
}

describe("Streak tracking and weekly titles", () => {
  it("breaks currentStreak on a missed day while preserving maxStreak, and does not penalize days before first solve", () => {
    const map: ProgressMap = {
      // Player starts on Day 2 (2026-12-22); Day 1 (2026-12-21) does not count against streak
      "2026-12-22": makeCompletedDay("2026-12-22", 2, 95),
      "2026-12-23": makeCompletedDay("2026-12-23", 3, 92),
      "2026-12-24": makeCompletedDay("2026-12-24", 4, 90),
      // Missed 2026-12-25
      "2026-12-26": makeCompletedDay("2026-12-26", 6, 88),
    };
    const stats = computeStats(map, "2026-12-26", makeWeekDates(), {
      firstPuzzleDateIST: "2026-12-21",
    });
    expect(stats.hasStartedStreak).toBe(true);
    expect(stats.firstOnTimeDate).toBe("2026-12-22");
    expect(stats.maxStreak).toBe(3);
    expect(stats.currentStreak).toBe(1);
    expect(stats.gamesWon).toBe(4);
    expect(stats.weeklyTitle).toBeNull();
  });

  it("ignores archive solves when computing streaks and weekly titles", () => {
    const week = makeWeekDates();
    const map: ProgressMap = {};
    for (let i = 0; i < week.length; i++) {
      // Day 1 solved late from archive; Days 2-7 solved on time
      map[week[i]] = makeCompletedDay(week[i], i + 1, 96, {
        solvedOnDate: i !== 0,
      });
    }
    const stats = computeStats(map, "2026-12-27", week, {
      firstPuzzleDateIST: "2026-12-21",
    });
    expect(stats.currentStreak).toBe(6);
    expect(stats.weeklyCompleted).toBe(6);
    expect(stats.weeklyTitle).toBeNull();
  });

  it("awards a weekly title only when all 7 days of the week are solved on time", () => {
    const week = makeWeekDates();
    const map: ProgressMap = {};
    for (let i = 0; i < week.length; i++) {
      map[week[i]] = makeCompletedDay(week[i], i + 1, 100, {
        elapsedSeconds: 65,
        solvedOnDate: true,
      });
    }
    const stats = computeStats(map, "2026-12-27", week, {
      firstPuzzleDateIST: "2026-12-21",
    });
    expect(stats.currentStreak).toBe(7);
    expect(stats.maxStreak).toBe(7);
    expect(stats.weeklyCompleted).toBe(7);
    expect(stats.weeklyTitle).not.toBeNull();
    expect(WEEKLY_TITLES).toContain(stats.weeklyTitle);
  });
});

"use client";

import { Check, ChevronLeft, ChevronRight, Lock } from "lucide-react";
import { computeStats, type ProgressMap } from "@/lib/stats";
import { addDaysToDateString, formatShortDateLabel } from "@/lib/time";
import type { WeekStripPayload } from "@/lib/types";

interface ChallengeCalendarProps {
  weekStrip: WeekStripPayload;
  selectedDate: string;
  todayIST: string;
  firstPuzzleDateIST: string;
  resetTimeIST: string;
  progressMap: ProgressMap;
  loadingWeek?: boolean;
  onSelectDate: (date: string) => void;
  onChangeWeek: (weekStart: string) => void;
}

export function ChallengeCalendar({
  weekStrip,
  selectedDate,
  todayIST,
  firstPuzzleDateIST,
  resetTimeIST,
  progressMap,
  loadingWeek = false,
  onSelectDate,
  onChangeWeek,
}: ChallengeCalendarProps) {
  const stats = computeStats(progressMap, todayIST, weekStrip.days, {
    firstPuzzleDateIST,
    resetTimeIST,
  });

  const canGoNextWeek =
    addDaysToDateString(weekStrip.weekStart, 7) <=
    addDaysToDateString(todayIST, 7);

  return (
    <section
      id="schedule-section"
      aria-label="Current week strip"
      className="studio-card rounded-3xl px-3 py-4 sm:px-6 sm:py-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center justify-between gap-2 sm:justify-start">
          <button
            type="button"
            disabled={loadingWeek}
            onClick={() =>
              onChangeWeek(addDaysToDateString(weekStrip.weekStart, -7))
            }
            aria-label="Previous week"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--ticket-edge)] bg-[var(--velvet-900)] text-[var(--foreground)] transition hover:border-[var(--accent)] disabled:opacity-40 sm:h-9 sm:w-9"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <span className="font-mono text-xs font-semibold text-[var(--muted)]">
            {formatShortDateLabel(weekStrip.weekStart)} –{" "}
            {formatShortDateLabel(weekStrip.weekEnd)}
          </span>

          <button
            type="button"
            disabled={loadingWeek || !canGoNextWeek}
            onClick={() =>
              onChangeWeek(addDaysToDateString(weekStrip.weekStart, 7))
            }
            aria-label="Next week"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--ticket-edge)] bg-[var(--velvet-900)] text-[var(--foreground)] transition hover:border-[var(--accent)] disabled:opacity-35 sm:h-9 sm:w-9"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* One Row of 7 Monday-Sunday Circles sharing full width */}
        <div className="grid w-full grid-cols-7 items-center gap-1 sm:flex sm:w-auto sm:flex-1 sm:justify-end sm:gap-2.5">
          {weekStrip.days.map((item) => {
            const prog = progressMap[item.date];
            const isSolved = Boolean(prog?.completed);
            const isSelected = item.date === selectedDate;
            const isPast = item.date < todayIST;
            const isClickable = !item.isLocked && item.hasPuzzle;

            // Dimmed circle with slash ONLY after player has started a streak & unplayed past day after first solve
            const showSlashed =
              !isSolved &&
              isPast &&
              item.hasPuzzle &&
              stats.hasStartedStreak &&
              stats.firstOnTimeDate !== null &&
              item.date > stats.firstOnTimeDate;

            return (
              <div
                key={item.date}
                className="flex items-center justify-center"
              >
                <button
                  type="button"
                  disabled={!isClickable}
                  onClick={() => {
                    if (isClickable) onSelectDate(item.date);
                  }}
                  title={
                    item.isLocked
                      ? `${item.date} · Locked`
                      : item.chainTitle
                      ? `${item.date} · ${item.chainTitle}`
                      : item.date
                  }
                  aria-label={
                    item.isLocked
                      ? `${item.weekdayShort} locked`
                      : `${item.weekdayShort} ${item.date}`
                  }
                  style={
                    isSolved
                      ? {
                          backgroundColor: item.accentColor,
                          color: item.accentFg,
                          borderColor: item.accentColor,
                        }
                      : item.isToday
                      ? {
                          borderColor: item.accentColor,
                          color: "var(--foreground)",
                        }
                      : undefined
                  }
                  className={`relative flex h-9 w-9 items-center justify-center rounded-full border-2 font-mono text-xs font-bold transition sm:h-11 sm:w-11 ${
                    item.isLocked
                      ? "cursor-not-allowed border-[var(--velvet-800)] bg-[var(--velvet-900)]/60 text-[var(--muted)] opacity-55"
                      : isSolved
                      ? "shadow-sm"
                      : item.isToday
                      ? "bg-[var(--velvet-925)] ring-2 ring-offset-2 ring-offset-[var(--ticket-paper)]"
                      : showSlashed
                      ? "border-[var(--velvet-700)] bg-[var(--velvet-900)]/60 text-[var(--muted)] opacity-55 hover:opacity-85"
                      : isClickable
                      ? "border-[var(--velvet-700)] bg-transparent text-[var(--foreground)] hover:border-[var(--accent)]"
                      : "cursor-default border-[var(--velvet-800)] bg-transparent text-[var(--muted)] opacity-45"
                  } ${
                    isSelected && !item.isLocked
                      ? "outline-2 outline-offset-1 outline-[var(--foreground)]"
                      : ""
                  }`}
                >
                  {item.isLocked ? (
                    <Lock className="h-3.5 w-3.5" />
                  ) : isSolved ? (
                    <Check className="h-4 w-4 stroke-[2.75]" />
                  ) : (
                    <span>{item.weekdayShort}</span>
                  )}

                  {showSlashed && (
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 36 36"
                      className="pointer-events-none absolute inset-0 h-full w-full text-[var(--muted)]"
                    >
                      <line
                        x1="7"
                        y1="29"
                        x2="29"
                        y2="7"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </svg>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

"use client";

import { Award, Clock, Flame, Trophy, X } from "lucide-react";
import { computeStats, type ProgressMap } from "@/lib/stats";
import { formatElapsedTime } from "@/lib/time";
import type { WeekStripDayItem } from "@/lib/types";

interface StatsModalProps {
  open: boolean;
  onClose: () => void;
  progressMap: ProgressMap;
  todayIST: string;
  firstPuzzleDateIST: string;
  resetTimeIST: string;
  weekDays: WeekStripDayItem[];
}

export function StatsModal({
  open,
  onClose,
  progressMap,
  todayIST,
  firstPuzzleDateIST,
  resetTimeIST,
  weekDays,
}: StatsModalProps) {
  if (!open) return null;
  const stats = computeStats(progressMap, todayIST, weekDays, {
    firstPuzzleDateIST,
    resetTimeIST,
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--scrim)] p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stats-title"
      onClick={onClose}
    >
      <div
        className="studio-card max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-3xl p-6 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-[var(--accent)]" />
            <h2 id="stats-title" className="marquee-text text-2xl leading-none">
              Stats &amp; Streaks
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close statistics"
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--ticket-edge)] hover:bg-[var(--velvet-900)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Weekly Title Banner */}
        <div
          className={`mb-4 rounded-2xl border p-4 ${
            stats.weeklyTitle
              ? "border-[var(--accent)] bg-[var(--accent)]/10"
              : "border-[var(--velvet-800)] bg-[var(--velvet-900)]"
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[var(--foreground)] uppercase">
              <Award className="h-4 w-4 text-[var(--accent)]" />
              Weekly Title
            </span>
            <span className="font-mono text-[var(--muted)]">
              {stats.weeklyCompleted}/{stats.weeklyTotal} on time
            </span>
          </div>
          {stats.weeklyTitle ? (
            <div className="marquee-text mt-1 text-2xl text-[var(--accent)]">
              {stats.weeklyTitle}
            </div>
          ) : (
            <p className="mt-1 text-xs text-[var(--muted)]">
              Solve all 7 days on their release date to unlock your weekly title.
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile label="Completed" value={String(stats.gamesWon)} />
          <StatTile label="Solved %" value={`${stats.winRate}%`} />
          <StatTile
            label="Streak"
            value={String(stats.currentStreak)}
            icon={<Flame className="h-4 w-4 text-[var(--accent)]" />}
          />
          <StatTile label="Best Streak" value={String(stats.maxStreak)} />
        </div>

        <div className="mt-3 grid grid-cols-3 gap-3">
          <StatTile label="Avg Score" value={`${stats.averageScore}/100`} />
          <StatTile
            label="Avg Time"
            value={formatElapsedTime(stats.averageTimeSeconds)}
            icon={<Clock className="h-3.5 w-3.5 text-[var(--muted)]" />}
          />
          <StatTile label="High Score" value={`${stats.bestScore}/100`} />
        </div>

        <div className="mt-6">
          <h3 className="mb-2 font-mono text-xs font-bold tracking-wider text-[var(--muted)] uppercase">
            Recent Records
          </h3>
          {stats.recentDays.length === 0 ? (
            <p className="rounded-xl border-2 border-dashed border-[var(--velvet-800)] p-4 text-center text-sm text-[var(--muted)]">
              No puzzles recorded yet. Complete today&apos;s chain to start your
              streak.
            </p>
          ) : (
            <ul className="space-y-2">
              {stats.recentDays.map((day) => (
                <li
                  key={day.date}
                  className="flex items-center justify-between rounded-xl border-2 border-[var(--velvet-800)] bg-[var(--velvet-900)] px-4 py-2.5 text-sm"
                >
                  <div>
                    <span className="font-mono text-xs text-[var(--muted)]">
                      #{day.puzzleNumber} · {day.date}
                    </span>
                    <div className="font-semibold">
                      {day.completed
                        ? `${day.steps.length} links · ${formatElapsedTime(day.elapsedSeconds)}`
                        : `In progress · ${day.steps.length} links · ${formatElapsedTime(day.elapsedSeconds)}`}
                    </div>
                  </div>
                  <span
                    className={`rounded-md px-2.5 py-1 font-mono text-xs font-bold ${
                      day.completed
                        ? "bg-[var(--reel)] text-white"
                        : "bg-[var(--velvet-800)] text-[var(--muted)]"
                    }`}
                  >
                    {day.completed && day.score !== null
                      ? `${day.score}/100`
                      : "Active"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function StatTile({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border-2 border-[var(--velvet-800)] bg-[var(--velvet-900)] p-3 text-center">
      <div className="flex items-center justify-center gap-1 font-mono text-xl font-bold">
        {icon}
        <span>{value}</span>
      </div>
      <div className="mt-0.5 text-[11px] font-medium text-[var(--muted)]">
        {label}
      </div>
    </div>
  );
}

"use client";

import { CheckCircle2, Clock, RotateCcw, X, XCircle } from "lucide-react";

interface HowToPlayModalProps {
  open: boolean;
  onClose: () => void;
}

export function HowToPlayModal({ open, onClose }: HowToPlayModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--scrim)] p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-title"
      onClick={onClose}
    >
      <div
        className="studio-card w-full max-w-md rounded-t-3xl p-6 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 id="how-to-title" className="marquee-text text-2xl">
            How to Play
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close instructions"
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--ticket-edge)] hover:bg-[var(--velvet-900)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="space-y-3.5 text-sm leading-relaxed text-[var(--muted)]">
          <li className="flex gap-3">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--reel)]" />
            <span>
              Hit <strong className="text-[var(--foreground)]">Play</strong> to
              reveal today&apos;s target icon, then bridge Start to Target one
              person at a time.
            </span>
          </li>
          <li className="flex gap-3">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
            <span>
              Only real, documented meetings, collaborations, or co-stars count.
              Social follows do not.
            </span>
          </li>
          <li className="flex gap-3">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--lobby)]" />
            <span>
              Wrong guesses cost 8 points.{" "}
              <RotateCcw className="inline h-3.5 w-3.5" /> Undo steps back for 5
              points.
            </span>
          </li>
          <li className="flex gap-3">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--foreground)]" />
            <span>
              Fewer links, zero mistakes, and playing on today&apos;s date build
              your score and streak.
            </span>
          </li>
        </ul>

        <button
          type="button"
          onClick={onClose}
          className="btn-primary mt-6 w-full rounded-full py-3 text-sm font-semibold"
        >
          Back to Puzzle
        </button>
      </div>
    </div>
  );
}

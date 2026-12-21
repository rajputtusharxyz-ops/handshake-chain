"use client";

import {
  AlertTriangle,
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  Flame,
  MessageCircle,
  Play,
  Share2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { calculateScore } from "@/lib/scoring";
import type { WeeklyTitle } from "@/lib/stats";
import {
  formatCountdown,
  formatElapsedTime,
  getMsUntilNextMidnightIST,
} from "@/lib/time";
import type {
  ChainStepRecord,
  Person,
  PuzzleDifficulty,
  StoredDayProgress,
  TomorrowMysteryPreview,
} from "@/lib/types";
import { PortraitAvatar } from "./PortraitAvatar";
import { RopeConnector } from "./RopeConnector";

interface WinPanelProps {
  progress: StoredDayProgress;
  peopleById: Map<string, Person>;
  completionMessage: string;
  difficulty: PuzzleDifficulty;
  currentStreak: number;
  weeklyTitle: WeeklyTitle | null;
  resetTimeIST: string;
  tomorrowPreview?: TomorrowMysteryPreview | null;
}

export function WinPanel({
  progress,
  peopleById,
  completionMessage,
  difficulty,
  currentStreak,
  weeklyTitle,
  resetTimeIST,
  tomorrowPreview,
}: WinPanelProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedShareText, setCopiedShareText] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [waveStep, setWaveStep] = useState(0);
  const [countdown, setCountdown] = useState("--:--:--");
  const [selectedStep, setSelectedStep] = useState<ChainStepRecord | null>(null);

  const breakdown = calculateScore({
    par: progress.par,
    linksUsed: progress.steps.length,
    wrongTries: progress.wrongTries,
    undos: progress.undos,
    elapsedSeconds: progress.elapsedSeconds,
  });

  const [displayScore, setDisplayScore] = useState(0);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      setDisplayScore(breakdown.score);
      return;
    }

    let frame = 0;
    const duration = 950;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayScore(Math.round(eased * breakdown.score));
      if (t < 1) {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [breakdown.score]);

  useEffect(() => {
    const update = () =>
      setCountdown(
        formatCountdown(getMsUntilNextMidnightIST(new Date(), resetTimeIST))
      );
    const t = setTimeout(update, 0);
    const id = setInterval(update, 1000);
    return () => {
      clearTimeout(t);
      clearInterval(id);
    };
  }, [resetTimeIST]);

  useEffect(() => {
    const total = progress.chainIds.length;
    let current = 0;
    const interval = setInterval(() => {
      current += 1;
      setWaveStep(current);
      if (current >= total) {
        clearInterval(interval);
      }
    }, 160);
    return () => clearInterval(interval);
  }, [progress.chainIds.length]);

  const startName = peopleById.get(progress.personAId)?.name ?? progress.personAId;
  const targetName = peopleById.get(progress.personBId)?.name ?? progress.personBId;
  const tomorrowStart = tomorrowPreview?.startPerson ?? null;
  const destinationLit = waveStep >= progress.chainIds.length - 1;

  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (typeof window !== "undefined"
      ? window.location.origin
      : "https://handshakechain.app");
  const challengeUrl = `${siteUrl.replace(/\/$/, "")}/c?d=${encodeURIComponent(
    progress.date
  )}&s=${breakdown.score}`;
  const timeText = formatElapsedTime(progress.elapsedSeconds);
  const shareText = `HANDSHAKECHAIN\n${startName} → ${targetName}\nTime: ${timeText} | Connections: ${breakdown.linksUsed}\n\nCAN YOU BEAT ME?\n${siteUrl}`;

  async function copyTextWithFallback(value: string): Promise<boolean> {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(value);
        return true;
      } catch {
        // Fall through to execCommand fallback for non-HTTPS LAN origins
      }
    }
    if (typeof document !== "undefined") {
      try {
        const ta = document.createElement("textarea");
        ta.value = value;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        return ok;
      } catch {
        return false;
      }
    }
    return false;
  }

  async function handleShare() {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "Handshake Chain",
          text: shareText,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        // Fall through to in-app share chooser
      }
    }
    setShowShareModal(true);
  }

  async function handleCopyLink() {
    const ok = await copyTextWithFallback(challengeUrl);
    if (ok) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  }

  async function handleCopyResultText() {
    const ok = await copyTextWithFallback(shareText);
    if (ok) {
      setCopiedShareText(true);
      setTimeout(() => setCopiedShareText(false), 2500);
    }
  }

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const telegramHref = `https://t.me/share/url?url=${encodeURIComponent(
    challengeUrl
  )}&text=${encodeURIComponent(shareText)}`;
  const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    shareText
  )}`;
  const smsHref = `sms:?body=${encodeURIComponent(shareText)}`;

  return (
    <section
      aria-label="Puzzle Scorecard"
      className="studio-card animate-hc-reveal relative rounded-3xl p-4 sm:p-6"
    >
      {/* Single subtle accent confetti burst */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-4 flex justify-center gap-3 overflow-hidden"
      >
        <span className="animate-hc-confetti h-2 w-2 rounded-full bg-[var(--accent)]" />
        <span className="animate-hc-confetti h-2.5 w-1.5 rounded-sm bg-[var(--accent)]" />
        <span className="animate-hc-confetti h-2 w-2 rounded-full bg-[var(--accent)]" />
      </div>

      {/* Rank title, tagline, streak & score */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="animate-hc-rank flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--reel)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white">
              <Award className="h-3 w-3" />
              {breakdown.ratingLabel}
            </span>
            <span className="rounded-full border border-[var(--ticket-edge)] bg-[var(--velvet-900)] px-2 py-0.5 font-mono text-[11px] font-semibold">
              {difficulty}
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ticket-edge)] bg-[var(--velvet-900)] px-3 py-1 font-mono text-xs font-bold">
            <Flame className="h-3.5 w-3.5 text-[var(--accent)]" />
            Streak {currentStreak}
          </div>
        </div>

        <div className="flex items-baseline justify-between gap-3">
          <h2 className="marquee-text text-4xl leading-none sm:text-5xl">
            {displayScore}
            <span className="text-lg text-[var(--muted)]"> / 100</span>
          </h2>
          <p className="text-right text-xs font-medium text-[var(--muted)]">
            {completionMessage}
          </p>
        </div>

        {/* Single chip row: time, links, and misses/undos only when > 0 */}
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <span className="rounded-full border border-[var(--velvet-800)] bg-[var(--velvet-900)] px-3 py-1.5 font-bold text-[var(--ticket-accent)]">
            {timeText}
          </span>
          <span className="rounded-full border border-[var(--velvet-800)] bg-[var(--velvet-900)] px-3 py-1.5 font-bold">
            {breakdown.linksUsed} links
          </span>
          {breakdown.wrongTries > 0 && (
            <span className="rounded-full border border-[var(--velvet-800)] bg-[var(--velvet-900)] px-3 py-1.5 font-semibold text-[var(--lobby)]">
              {breakdown.wrongTries} misses
            </span>
          )}
          {breakdown.undos > 0 && (
            <span className="rounded-full border border-[var(--velvet-800)] bg-[var(--velvet-900)] px-3 py-1.5 font-semibold text-[var(--muted)]">
              {breakdown.undos} undos
            </span>
          )}
        </div>
      </div>

      {/* Share & Bonus CTA (Sticky on mobile so Share is always visible without scrolling) */}
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 mt-4 rounded-2xl border border-[var(--velvet-800)] bg-[var(--velvet-950)]/95 p-3 backdrop-blur sm:static sm:bg-transparent sm:p-0 sm:border-0">
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex min-h-[44px] w-full flex-1 items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-6 py-2.5 text-sm font-bold text-[#181410] transition hover:brightness-95"
          >
            <Share2 className="h-4 w-4" />
            Share Result
          </button>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[var(--velvet-800)] bg-[var(--velvet-900)] px-5 py-2.5 text-xs font-bold text-[var(--foreground)] transition hover:border-[var(--accent)]"
          >
            <Play className="h-3.5 w-3.5" />
            Play a bonus chain
          </Link>
        </div>

        <div className="mt-2 flex items-center justify-center gap-2">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[var(--velvet-800)] bg-[var(--velvet-900)] px-4 py-1.5 font-mono text-xs font-semibold hover:border-[var(--accent)]"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            WhatsApp
          </a>
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[var(--velvet-800)] bg-[var(--velvet-900)] px-4 py-1.5 font-mono text-xs font-semibold hover:border-[var(--accent)]"
          >
            {copiedLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-[var(--reel)]" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy link
              </>
            )}
          </button>
        </div>
      </div>

      {/* Weekly Title Unlocked Banner */}
      {weeklyTitle && (
        <div className="mt-4 flex items-center justify-between rounded-xl border-2 border-[var(--ticket-edge)] bg-[var(--accent)]/20 px-4 py-3">
          <div>
            <div className="font-mono text-[10px] font-bold tracking-wider text-[var(--ticket-accent)] uppercase">
              Weekly Title Unlocked
            </div>
            <div className="marquee-text text-2xl text-[var(--foreground)]">
              {weeklyTitle}
            </div>
          </div>
          <Award className="h-6 w-6 text-[var(--ticket-accent)]" />
        </div>
      )}

      {/* Tomorrow Teaser */}
      <div className="mt-4 rounded-2xl border border-[var(--velvet-800)] bg-[var(--velvet-900)]/70 p-5">
        <div className="flex items-center justify-between">
          <span className="font-mono text-xs font-bold tracking-wider text-[var(--muted)] uppercase">
            Tomorrow&apos;s Puzzle
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-[var(--ticket-accent)]">
            <Clock className="h-4 w-4" />
            {countdown}
          </span>
        </div>
        <div className="mt-4 flex items-center justify-center gap-6">
          {tomorrowStart ? (
            <div className="flex flex-col items-center gap-2">
              <PortraitAvatar
                person={tomorrowStart}
                size="lg"
                ringTone="accent"
              />
              <span className="text-xs font-semibold">
                {tomorrowStart.name}
              </span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <div className="grid h-[clamp(6.25rem,26vw,8rem)] w-[clamp(5.25rem,22vw,7rem)] place-items-center rounded-2xl border-2 border-dashed border-[var(--velvet-800)] bg-[var(--velvet-950)] font-display text-2xl font-bold text-[var(--muted)]">
                ?
              </div>
              <span className="text-xs font-semibold text-[var(--muted)]">
                Mystery
              </span>
            </div>
          )}
          <span className="font-mono text-sm text-[var(--muted)]">→</span>
          <div className="flex flex-col items-center gap-2">
            <div className="grid h-[clamp(6.25rem,26vw,8rem)] w-[clamp(5.25rem,22vw,7rem)] place-items-center rounded-2xl border-2 border-dashed border-[var(--velvet-800)] bg-[var(--velvet-950)] font-display text-2xl font-bold text-[var(--muted)]">
              ?
            </div>
            <span className="text-xs font-semibold text-[var(--muted)]">
              Mystery
            </span>
          </div>
        </div>
      </div>

      {/* Photo Strip (no truncated text; tap a link for full note & source) */}
      <div className="mt-4">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-mono text-xs font-bold tracking-wider text-[var(--muted)] uppercase">
            Your Handshake Photo Strip
          </h3>
          <span className="font-mono text-[11px] text-[var(--muted)]">
            Tap a link for details
          </span>
        </div>

        <div
          className="flex items-center gap-1 overflow-x-auto rounded-xl border-2 border-[var(--velvet-800)] bg-[var(--velvet-900)]/70 p-4"
          tabIndex={0}
          aria-label="Completed handshake photo strip"
        >
          {progress.chainIds.map((personId, idx) => {
            const person = peopleById.get(personId);
            if (!person) return null;
            const isEnd = idx === progress.chainIds.length - 1;
            const lit = idx <= waveStep;
            const stepAfter = progress.steps[idx];

            return (
              <div key={personId} className="flex shrink-0 items-center gap-1">
                <div
                  className={`flex w-24 flex-col items-center text-center transition-all duration-300 ${
                    lit ? "opacity-100" : "opacity-35"
                  } ${isEnd && destinationLit ? "animate-hc-destination" : ""}`}
                >
                  <PortraitAvatar
                    person={person}
                    size="md"
                    ringTone={
                      idx === 0 || isEnd ? "accent" : lit ? "success" : "default"
                    }
                    ripple={lit && !isEnd}
                  />
                  <span className="mt-1.5 text-xs font-semibold leading-tight text-[var(--foreground)]">
                    {person.name}
                  </span>
                </div>

                {stepAfter && (
                  <button
                    type="button"
                    onClick={() => setSelectedStep(stepAfter)}
                    className="flex min-h-[44px] w-32 shrink-0 flex-col items-center justify-center rounded-xl px-1.5 py-1 text-center transition hover:bg-[var(--velvet-850)]/60"
                  >
                    <RopeConnector
                      orientation="horizontal"
                      tone={idx + 1 <= waveStep ? "success" : "default"}
                      animateDraw={idx + 1 <= waveStep}
                      glow={idx + 1 === waveStep}
                      className="w-14"
                    />
                    <span className="mt-1 text-[11px] leading-tight text-[var(--muted)]">
                      {stepAfter.note || "Met"}
                      {stepAfter.year ? ` (${stepAfter.year})` : ""}
                    </span>
                    {!stepAfter.verified && (
                      <span className="mt-1 inline-flex items-center gap-0.5 rounded bg-[var(--lobby-soft)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--lobby)]">
                        <AlertTriangle className="h-2.5 w-2.5" />
                        Unverified
                      </span>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Collapsed Sources (N) */}
      <div className="mt-4 rounded-xl border-2 border-[var(--velvet-800)] bg-[var(--velvet-900)]">
        <button
          type="button"
          onClick={() => setSourcesOpen((v) => !v)}
          className="flex min-h-[44px] w-full items-center justify-between px-4 py-3 text-left font-mono text-xs font-bold uppercase hover:bg-[var(--velvet-850)]"
        >
          <span>Sources ({progress.steps.length})</span>
          {sourcesOpen ? (
            <ChevronUp className="h-4 w-4 text-[var(--muted)]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[var(--muted)]" />
          )}
        </button>
        {sourcesOpen && (
          <ul className="space-y-2 border-t-2 border-[var(--velvet-800)] p-3">
            {progress.steps.map((step, i) => {
              const a = peopleById.get(step.fromId)?.name ?? step.fromId;
              const b = peopleById.get(step.toId)?.name ?? step.toId;
              return (
                <li
                  key={`${step.fromId}-${step.toId}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--velvet-800)] bg-[var(--velvet-950)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold">
                      {i + 1}. {a} → {b}
                    </div>
                    <div className="text-[var(--muted)]">
                      {step.nature} · {step.note}
                      {step.year ? ` (${step.year})` : ""}
                    </div>
                  </div>
                  <a
                    href={step.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1 font-mono font-bold text-[var(--ticket-accent)] underline underline-offset-2"
                  >
                    Source
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Share App Chooser Modal (when native navigator.share is unavailable, e.g. HTTP LAN) */}
      {showShareModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share Result"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setShowShareModal(false)}
        >
          <div
            className="studio-card w-full max-w-sm rounded-3xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-display text-lg font-bold">Share Result</div>
              <button
                type="button"
                aria-label="Close share options"
                onClick={() => setShowShareModal(false)}
                className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full border border-[var(--velvet-800)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <pre className="mt-3 whitespace-pre-wrap rounded-2xl border border-[var(--velvet-800)] bg-[var(--velvet-900)]/80 p-3 font-mono text-xs text-[var(--foreground)]">
              {shareText}
            </pre>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-4 py-2.5 text-xs font-bold text-[#0b1f12]"
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp
              </a>
              <a
                href={telegramHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-[var(--velvet-800)] bg-[var(--velvet-900)] px-4 py-2.5 text-xs font-bold text-[var(--foreground)] hover:border-[var(--accent)]"
              >
                Telegram
              </a>
              <a
                href={xHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-[var(--velvet-800)] bg-[var(--velvet-900)] px-4 py-2.5 text-xs font-bold text-[var(--foreground)] hover:border-[var(--accent)]"
              >
                X / Twitter
              </a>
              <a
                href={smsHref}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-[var(--velvet-800)] bg-[var(--velvet-900)] px-4 py-2.5 text-xs font-bold text-[var(--foreground)] hover:border-[var(--accent)]"
              >
                Messages
              </a>
            </div>

            <button
              type="button"
              onClick={handleCopyResultText}
              className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2.5 text-xs font-bold text-[#181410]"
            >
              {copiedShareText ? (
                <>
                  <Check className="h-4 w-4" />
                  Copied Result
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy Result Text
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Link Detail Sheet */}
      {selectedStep && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
          onClick={() => setSelectedStep(null)}
        >
          <div
            className="studio-card w-full max-w-md rounded-2xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="font-display text-lg font-bold">
                {peopleById.get(selectedStep.fromId)?.name ??
                  selectedStep.fromId}{" "}
                →{" "}
                {peopleById.get(selectedStep.toId)?.name ?? selectedStep.toId}
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setSelectedStep(null)}
                className="grid min-h-[44px] min-w-[44px] place-items-center rounded-full border border-[var(--velvet-800)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-sm text-[var(--muted)]">
              {selectedStep.nature} · {selectedStep.note}
              {selectedStep.year ? ` (${selectedStep.year})` : ""}
            </p>
            <a
              href={selectedStep.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2.5 text-xs font-bold text-[#181410]"
            >
              Open Source
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      )}
    </section>
  );
}

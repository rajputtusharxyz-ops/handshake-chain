"use client";

import { AlertTriangle, CheckCircle2, ExternalLink, Link2 } from "lucide-react";
import { useRef, useState, type CSSProperties } from "react";
import type { VerifiedLinkDetail } from "@/lib/types";
import { PortraitAvatar } from "./PortraitAvatar";
import { RopeConnector } from "./RopeConnector";

interface LinkRevealModalProps {
  reveal: VerifiedLinkDetail | null;
  won: boolean;
  onContinue: () => void;
}

function HandshakeClaspMark({ won }: { won: boolean }) {
  return (
    <div className="relative flex h-11 w-11 items-center justify-center">
      <span
        aria-hidden="true"
        className={`animate-hc-clasp-ring pointer-events-none absolute inset-0 rounded-full border ${
          won ? "border-[#fbbf24]" : "border-[#14b8a6]"
        }`}
      />
      <div
        className={`relative flex h-11 w-11 items-center justify-center rounded-full border bg-[var(--velvet-925)] shadow-md ${
          won
            ? "border-[var(--accent)]/60 text-[var(--ticket-accent)]"
            : "border-[var(--reel)]/60 text-[var(--reel)]"
        }`}
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 36 36"
          fill="none"
          aria-hidden="true"
          className="animate-hc-handshake-nod"
        >
          {/* Left incoming arm & clasp */}
          <g className="animate-hc-hand-left">
            <path
              d="M3 16.5H8.5L13.5 12.2C14.7 11.2 16.4 11.2 17.5 12.2L19.8 14.3"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M8.5 16.5L12.5 22.8C13.3 24 14.9 24.3 16.1 23.5L19.2 21.3"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
          {/* Right incoming arm & clasp */}
          <g className="animate-hc-hand-right">
            <path
              d="M33 16.5H27.5L22.5 12.2C21.3 11.2 19.6 11.2 18.5 12.2L14.8 15.6C14 16.3 14.2 17.6 15.1 18.1L17.2 19.1"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M27.5 16.5L23.5 22.8C22.7 24 21.1 24.3 19.9 23.5L16.5 21"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </svg>
      </div>
    </div>
  );
}

const LEFT_CORNER_BURST = [
  { tx: "110px", ty: "-280px", rot: "160deg", color: "#fbbf24", delay: "0ms", w: "w-2.5 h-1.5" },
  { tx: "180px", ty: "-340px", rot: "-200deg", color: "#14b8a6", delay: "40ms", w: "w-2 h-2 rounded-full" },
  { tx: "240px", ty: "-260px", rot: "220deg", color: "#faf7f0", delay: "70ms", w: "w-3 h-1" },
  { tx: "90px", ty: "-390px", rot: "-150deg", color: "#fbbf24", delay: "90ms", w: "w-2 h-2 rounded-full" },
  { tx: "290px", ty: "-310px", rot: "190deg", color: "#14b8a6", delay: "30ms", w: "w-2.5 h-1.5" },
  { tx: "150px", ty: "-210px", rot: "-240deg", color: "#faf7f0", delay: "110ms", w: "w-2.5 h-1" },
  { tx: "220px", ty: "-390px", rot: "175deg", color: "#fbbf24", delay: "55ms", w: "w-2 h-2 rounded-full" },
];

const RIGHT_CORNER_BURST = [
  { tx: "-110px", ty: "-280px", rot: "-160deg", color: "#fbbf24", delay: "20ms", w: "w-2.5 h-1.5" },
  { tx: "-180px", ty: "-340px", rot: "200deg", color: "#14b8a6", delay: "60ms", w: "w-2 h-2 rounded-full" },
  { tx: "-240px", ty: "-260px", rot: "-220deg", color: "#faf7f0", delay: "85ms", w: "w-3 h-1" },
  { tx: "-90px", ty: "-390px", rot: "150deg", color: "#fbbf24", delay: "100ms", w: "w-2 h-2 rounded-full" },
  { tx: "-290px", ty: "-310px", rot: "-190deg", color: "#14b8a6", delay: "40ms", w: "w-2.5 h-1.5" },
  { tx: "-150px", ty: "-210px", rot: "240deg", color: "#faf7f0", delay: "120ms", w: "w-2.5 h-1" },
  { tx: "-220px", ty: "-390px", rot: "-175deg", color: "#fbbf24", delay: "70ms", w: "w-2 h-2 rounded-full" },
];

export function LinkRevealModal({
  reveal,
  won,
  onContinue,
}: LinkRevealModalProps) {
  const touchStartY = useRef<number | null>(null);
  const [dragOffset, setDragOffset] = useState(0);

  if (!reveal) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim)] p-5 backdrop-blur-sm md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reveal-heading"
    >
      {won && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden"
        >
          <div className="absolute bottom-2 left-2">
            {LEFT_CORNER_BURST.map((p, idx) => (
              <span
                key={`l-${idx}`}
                className={`animate-hc-party absolute rounded-sm ${p.w}`}
                style={
                  {
                    backgroundColor: p.color,
                    animationDelay: p.delay,
                    "--tx": p.tx,
                    "--ty": p.ty,
                    "--rot": p.rot,
                  } as CSSProperties
                }
              />
            ))}
          </div>
          <div className="absolute right-2 bottom-2">
            {RIGHT_CORNER_BURST.map((p, idx) => (
              <span
                key={`r-${idx}`}
                className={`animate-hc-party absolute rounded-sm ${p.w}`}
                style={
                  {
                    backgroundColor: p.color,
                    animationDelay: p.delay,
                    "--tx": p.tx,
                    "--ty": p.ty,
                    "--rot": p.rot,
                  } as CSSProperties
                }
              />
            ))}
          </div>
        </div>
      )}

      {/* Mobile Centered Popup (<= 767px) */}
      <div
        onTouchStart={(e) => {
          touchStartY.current = e.touches[0]?.clientY ?? null;
        }}
        onTouchMove={(e) => {
          if (touchStartY.current === null) return;
          const dy = (e.touches[0]?.clientY ?? 0) - touchStartY.current;
          if (dy > 0) setDragOffset(dy);
        }}
        onTouchEnd={() => {
          if (dragOffset > 72) {
            setDragOffset(0);
            onContinue();
          } else {
            setDragOffset(0);
          }
          touchStartY.current = null;
        }}
        style={
          dragOffset > 0
            ? { transform: `translateY(${dragOffset}px)` }
            : undefined
        }
        className={`studio-card animate-hc-reveal relative flex max-h-[82dvh] w-full max-w-sm flex-col rounded-3xl p-5 transition-transform md:hidden ${
          won ? "animate-hc-win-glow ring-2 ring-[var(--accent)]/60" : ""
        }`}
      >

        <div className="flex-1 overflow-y-auto text-center">
          <div className="mb-3 flex justify-center">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-semibold ${
                won
                  ? "bg-[var(--accent)]/18 text-[var(--ticket-accent)]"
                  : "bg-[var(--reel-soft)] text-[var(--reel)]"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {won ? "Destination Reached" : "Handshake confirmed"}
            </span>
          </div>

          <div className="flex items-center justify-center gap-3">
            <div className="flex flex-col items-center">
              <PortraitAvatar
                person={reveal.fromPerson}
                size="lg"
                ringTone="success"
                className="!h-[116px] !w-[100px] !rounded-2xl"
                eager
              />
              <span className="mt-1.5 max-w-[108px] truncate text-xs font-semibold text-[var(--foreground)]">
                {reveal.fromPerson.name}
              </span>
            </div>

            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--accent)]/40 bg-[var(--velvet-900)] text-[var(--accent)]">
              <Link2 className="h-5 w-5" />
            </div>

            <div className="flex flex-col items-center">
              <PortraitAvatar
                person={reveal.toPerson}
                size="lg"
                ringTone={won ? "accent" : "success"}
                className="!h-[116px] !w-[100px] !rounded-2xl"
                eager
              />
              <span className="mt-1.5 max-w-[108px] truncate text-xs font-semibold text-[var(--foreground)]">
                {reveal.toPerson.name}
              </span>
            </div>
          </div>

          <h3 className="marquee-text mt-4 line-clamp-2 text-[20px] font-bold leading-snug">
            {reveal.note}
          </h3>
          <p className="mt-1 font-mono text-xs text-[var(--muted)]">
            Documented connection{reveal.year ? ` · ${reveal.year}` : ""}
          </p>
          {reveal.sourceUrl && (
            <a
              href={reveal.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex min-h-[44px] items-center gap-1 font-mono text-xs font-medium text-[var(--ticket-accent)] hover:underline"
            >
              View source receipt
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        <button
          type="button"
          onClick={onContinue}
          className="mt-3 h-14 w-full shrink-0 rounded-[28px] bg-[var(--accent)] text-sm font-bold text-[#181410] transition active:scale-[0.98]"
        >
          {won ? "Show Scorecard" : "Continue Chain"}
        </button>
      </div>

      {/* Desktop Modal (>= 768px) - Unchanged */}
      <div
        className={`studio-card animate-hc-reveal relative hidden w-full max-w-md rounded-3xl p-6 md:block ${
          won ? "animate-hc-win-glow ring-2 ring-[var(--accent)]/60" : ""
        }`}
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-semibold ${
              won
                ? "bg-[var(--accent)]/18 text-[var(--ticket-accent)]"
                : "bg-[var(--reel-soft)] text-[var(--reel)]"
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {won ? "Destination Reached" : "Handshake Confirmed"}
          </span>
          {!reveal.verified && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--lobby-soft)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--lobby)]">
              <AlertTriangle className="h-3 w-3" />
              Unverified
            </span>
          )}
        </div>

        <div className="flex items-center justify-center gap-2 rounded-2xl border border-[var(--velvet-800)] bg-[var(--velvet-900)]/70 p-4">
          <div className="flex flex-1 flex-col items-center text-center">
            <PortraitAvatar
              person={reveal.fromPerson}
              size="lg"
              ringTone="success"
              ripple
              eager
            />
            <span className="mt-2 text-xs font-semibold leading-tight text-[var(--foreground)]">
              {reveal.fromPerson.name}
            </span>
          </div>

          <div className="flex flex-col items-center gap-1.5 px-1">
            <HandshakeClaspMark won={won} />
            <RopeConnector
              orientation="horizontal"
              tone={won ? "accent" : "success"}
              animateDraw
              glow
              className="w-12"
            />
          </div>

          <div className="flex flex-1 flex-col items-center text-center">
            <PortraitAvatar
              person={reveal.toPerson}
              size="lg"
              ringTone={won ? "accent" : "success"}
              ripple
              eager
            />
            <span className="mt-2 text-xs font-semibold leading-tight text-[var(--foreground)]">
              {reveal.toPerson.name}
            </span>
          </div>
        </div>

        <div className="mt-4 text-center">
          <h3 id="reveal-heading" className="marquee-text text-xl">
            {reveal.note}
          </h3>
          <p className="mt-1 font-mono text-xs text-[var(--muted)]">
            {reveal.nature}
            {reveal.year ? ` · ${reveal.year}` : ""}
          </p>
          {reveal.sourceUrl && (
            <a
              href={reveal.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 font-mono text-xs font-medium text-[var(--ticket-accent)] hover:underline"
            >
              View source receipt
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        <button
          type="button"
          onClick={onContinue}
          className="btn-primary mt-5 w-full rounded-2xl py-3 text-sm font-bold"
        >
          {won ? "Show Scorecard" : "Continue Chain"}
        </button>
      </div>
    </div>
  );
}

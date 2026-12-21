import type { GuessEvent } from "./types";

export interface ScoreInput {
  par: number;
  linksUsed: number;
  wrongTries: number;
  undos: number;
  elapsedSeconds?: number;
}

export interface ScoreBreakdown {
  score: number;
  par: number;
  linksUsed: number;
  extraLinks: number;
  wrongTries: number;
  undos: number;
  penalties: {
    extraLinks: number;
    wrongTries: number;
    undos: number;
  };
  ratingLabel: string;
}

export const EXTRA_LINK_PENALTY = 12;
export const WRONG_TRY_PENALTY = 8;
export const UNDO_PENALTY = 5;

export function calculateScore({
  par,
  linksUsed,
  wrongTries,
  undos,
}: ScoreInput): ScoreBreakdown {
  const safePar = Math.max(1, par);
  const safeLinks = Math.max(safePar, linksUsed);
  const safeWrong = Math.max(0, wrongTries);
  const safeUndos = Math.max(0, undos);

  const extraLinks = Math.max(0, safeLinks - safePar);
  const extraLinkPenalty = extraLinks * EXTRA_LINK_PENALTY;
  const wrongPenalty = safeWrong * WRONG_TRY_PENALTY;
  const undoPenalty = safeUndos * UNDO_PENALTY;

  const raw = 100 - extraLinkPenalty - wrongPenalty - undoPenalty;
  const score = Math.max(0, Math.min(100, raw));

  let ratingLabel = "Survived the Chaos";
  if (score === 100) ratingLabel = "Surgical";
  else if (score >= 85) ratingLabel = "Locked In";
  else if (score >= 65) ratingLabel = "Clean Route";
  else if (score >= 40) ratingLabel = "Scrappy";

  return {
    score,
    par: safePar,
    linksUsed: safeLinks,
    extraLinks,
    wrongTries: safeWrong,
    undos: safeUndos,
    penalties: {
      extraLinks: extraLinkPenalty,
      wrongTries: wrongPenalty,
      undos: undoPenalty,
    },
    ratingLabel,
  };
}

/**
 * Clean, emoji-free typographic trace for display inside UI.
 * Uses geometric markers: ● (verified link), × (wrong try), ↺ (undo), ◆ (destination reached).
 */
const EVENT_SYMBOL: Record<GuessEvent, string> = {
  link: "●",
  wrong: "×",
  undo: "↺",
  finish: "◆",
};

export function eventsToTraceStrip(events: GuessEvent[]): string {
  return events.map((ev) => EVENT_SYMBOL[ev]).join(" ");
}

export interface ShareTextInput {
  startName: string;
  targetName: string;
  elapsedSeconds: number;
  linksUsed: number;
  url: string;
}

/**
 * Simplified share text:
 * HANDSHAKECHAIN
 * Start -> Target
 * Time MM:SS | Connections N
 *
 * CAN YOU BEAT ME?
 * <url>
 */
export function buildShareText({
  startName,
  targetName,
  elapsedSeconds,
  linksUsed,
  url,
}: ShareTextInput): string {
  const mins = Math.floor(Math.max(0, elapsedSeconds) / 60);
  const secs = Math.floor(Math.max(0, elapsedSeconds) % 60);
  const timeStr = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return [
    "HANDSHAKECHAIN",
    `${startName} → ${targetName}`,
    `Time: ${timeStr} | Connections: ${linksUsed}`,
    "",
    "CAN YOU BEAT ME?",
    url,
  ].join("\n");
}

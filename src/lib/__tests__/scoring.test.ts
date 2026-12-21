import { describe, expect, it } from "vitest";
import {
  buildShareText,
  calculateScore,
  eventsToTraceStrip,
} from "@/lib/scoring";

describe("calculateScore", () => {
  it("awards 100/100 (Surgical) when matching par with 0 mistakes and 0 undos", () => {
    const res = calculateScore({
      par: 6,
      linksUsed: 6,
      wrongTries: 0,
      undos: 0,
      elapsedSeconds: 75,
    });
    expect(res.score).toBe(100);
    expect(res.ratingLabel).toBe("Surgical");
    expect(res.extraLinks).toBe(0);
  });

  it("deducts 12 pts per extra link, 8 pts per wrong try, and 5 pts per undo", () => {
    const res = calculateScore({
      par: 6,
      linksUsed: 8, // +2 extra -> -24
      wrongTries: 2, // -16
      undos: 1, // -5
    });
    expect(res.score).toBe(55);
    expect(res.penalties).toEqual({
      extraLinks: 24,
      wrongTries: 16,
      undos: 5,
    });
    expect(res.ratingLabel).toBe("Scrappy");
  });

  it("clamps minimum score at 0", () => {
    const res = calculateScore({
      par: 6,
      linksUsed: 12,
      wrongTries: 10,
      undos: 5,
    });
    expect(res.score).toBe(0);
    expect(res.ratingLabel).toBe("Survived the Chaos");
  });
});

describe("Emoji-free typographic trace share card", () => {
  it("maps link, wrong, undo, and finish events to clean geometric symbols without emojis", () => {
    const strip = eventsToTraceStrip([
      "link",
      "wrong",
      "undo",
      "link",
      "link",
      "finish",
    ]);
    expect(strip).toBe("● × ↺ ● ● ◆");
    // Ensure no emoji codepoints appear
    expect(/[\u{1F300}-\u{1FAFF}]/u.test(strip)).toBe(false);
  });

  it("formats simplified share text with only branding, challenge, time, connections, CTA, and URL", () => {
    const text = buildShareText({
      startName: "MC Stan",
      targetName: "Donald Trump",
      elapsedSeconds: 84,
      linksUsed: 4,
      url: "https://handshakechain.app",
    });
    expect(text).toBe(
      "HANDSHAKECHAIN\nMC Stan → Donald Trump\nTime: 01:24 | Connections: 4\n\nCAN YOU BEAT ME?\nhttps://handshakechain.app"
    );
    expect(text.toLowerCase()).not.toContain("score");
    expect(text.toLowerCase()).not.toContain("streak");
    expect(text.toLowerCase()).not.toContain("par");
    expect(/[\u{1F300}-\u{1FAFF}]/u.test(text)).toBe(false);
  });
});

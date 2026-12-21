import { describe, expect, it } from "vitest";
import launchWeekJson from "@/data/launch-week.json";
import seedLinksJson from "@/data/seed-links.json";
import seedPeopleJson from "@/data/seed-people.json";
import {
  buildCastForNode,
  findAllValidPairs,
  findLinkBetween,
  findShortestPath,
  selectDailyPair,
} from "@/lib/graph";
import {
  getISTDateString,
  getMsUntilNextMidnightIST,
  getPuzzleNumber,
} from "@/lib/time";
import type { DailyPuzzleRecord, LinkRecord, Person } from "@/lib/types";

const people = seedPeopleJson as Person[];
const links = seedLinksJson as LinkRecord[];

describe("BFS shortest path & Launch Week varied-step multi-chain guarantees", () => {
  it("verifies all 7 Launch Week puzzles have unique par values (3-9) and >= 3 different-length routes", () => {
    expect(launchWeekJson.days).toHaveLength(7);
    const pars = new Set<number>();
    for (const day of launchWeekJson.days) {
      const result = findShortestPath(day.person_a, day.person_b, links, {
        includeUnverified: false,
        allowedPersonIds: new Set(day.castIds),
      });
      expect(result).not.toBeNull();
      expect(result!.distance).toBeGreaterThanOrEqual(3);
      expect(result!.distance).toBe(day.minLinks);
      pars.add(result!.distance);

      // Verify >= 3 distinct valid chain lengths exist inside castIds
      const allowed = new Set(day.castIds);
      const adj = new Map<string, string[]>();
      for (const l of links) {
        if (!l.verified || !allowed.has(l.person_a) || !allowed.has(l.person_b)) continue;
        adj.set(l.person_a, [...(adj.get(l.person_a) ?? []), l.person_b]);
        adj.set(l.person_b, [...(adj.get(l.person_b) ?? []), l.person_a]);
      }
      const routeLengths = new Set<number>();
      const queue: string[][] = [[day.person_a]];
      let explored = 0;
      while (queue.length > 0 && explored < 6000 && routeLengths.size < 4) {
        const path = queue.shift()!;
        explored += 1;
        if (path.length - 1 >= 14) continue;
        const tail = path[path.length - 1];
        for (const next of adj.get(tail) ?? []) {
          if (path.includes(next)) continue;
          if (next === day.person_b) routeLengths.add(path.length);
          else queue.push([...path, next]);
        }
      }
      expect(routeLengths.size).toBeGreaterThanOrEqual(3);
    }
    expect(pars.size).toBe(7);
  });

  it("flags Magnus Carlsen -> MS Dhoni as too short (< 6 verified links)", () => {
    const flagged = launchWeekJson.flaggedPairs.find(
      (f) => f.person_a === "magnus-carlsen" && f.person_b === "ms-dhoni"
    );
    expect(flagged).toBeDefined();
    const result = findShortestPath("magnus-carlsen", "ms-dhoni", links, {
      includeUnverified: false,
    });
    expect(result).not.toBeNull();
    expect(result!.distance).toBe(2);
  });

  it("respects allowedPersonIds scoping in findLinkBetween", () => {
    const match = findLinkBetween("mc-stan", "ishowspeed", links, {
      includeUnverified: false,
      allowedPersonIds: new Set(["mc-stan", "badshah"]),
    });
    expect(match).toBeNull();
  });

  it("prefers verified links over unverified links in findLinkBetween", () => {
    const customLinks: LinkRecord[] = [
      {
        id: "l1",
        person_a: "a",
        person_b: "b",
        note: "unverified",
        year: 2020,
        source_url: "https://example.com/1",
        verified: false,
      },
      {
        id: "l2",
        person_a: "b",
        person_b: "a",
        note: "verified",
        year: 2020,
        source_url: "https://example.com/2",
        verified: true,
      },
    ];
    const match = findLinkBetween("a", "b", customLinks, {
      includeUnverified: true,
    });
    expect(match?.id).toBe("l2");
  });

  it("ignores broken links in findLinkBetween and findShortestPath", () => {
    const customLinks: LinkRecord[] = [
      {
        id: "l1",
        person_a: "a",
        person_b: "b",
        note: "direct broken bridge",
        year: 2021,
        source_url: "https://example.com/1",
        verified: true,
        broken: true,
      },
      {
        id: "l2",
        person_a: "a",
        person_b: "c",
        note: "active leg 1",
        year: 2022,
        source_url: "https://example.com/2",
        verified: true,
      },
      {
        id: "l3",
        person_a: "c",
        person_b: "b",
        note: "active leg 2",
        year: 2022,
        source_url: "https://example.com/3",
        verified: true,
      },
    ];
    expect(
      findLinkBetween("a", "b", customLinks, { includeUnverified: false })
    ).toBeNull();
    const path = findShortestPath("a", "b", customLinks, {
      includeUnverified: false,
    });
    expect(path).not.toBeNull();
    expect(path!.distance).toBe(2);
    expect(path!.path).toEqual(["a", "c", "b"]);
  });
});

describe("Daily pair selection", () => {
  it("finds valid pairs with par between 6 and 8 in the verified dataset", () => {
    const pairs = findAllValidPairs(people, links, {
      includeUnverified: false,
      minPar: 6,
      maxPar: 8,
    });
    expect(pairs.length).toBeGreaterThan(10);
    for (const pair of pairs) {
      expect(pair.par).toBeGreaterThanOrEqual(6);
      expect(pair.par).toBeLessThanOrEqual(8);
    }
  });

  it("returns scheduled puzzle if the date already exists", () => {
    const scheduled: DailyPuzzleRecord[] = [
      {
        date: "2026-12-18",
        person_a: "mc-stan",
        person_b: "donald-trump",
        cast_ids: launchWeekJson.days[0].castIds,
      },
    ];
    const picked = selectDailyPair("2026-12-18", people, links, scheduled, {
      includeUnverified: false,
    });
    expect(picked).not.toBeNull();
    expect(picked!.source).toBe("scheduled");
    expect(picked!.par).toBe(4);
  });

  it("is deterministic for the same empty date", () => {
    const a = selectDailyPair("2027-01-15", people, links, [], {
      includeUnverified: false,
      minPar: 6,
      maxPar: 8,
    });
    const b = selectDailyPair("2027-01-15", people, links, [], {
      includeUnverified: false,
      minPar: 6,
      maxPar: 8,
    });
    expect(a).toEqual(b);
  });
});

describe("IST time helpers", () => {
  it("builds a <=12 person shuffled cast including shortest-path next step(s) and excludes visited chain members", () => {
    const day = launchWeekJson.days[2]; // Samay Raina -> Cristiano Ronaldo
    const chain = [day.person_a];
    const cast = buildCastForNode(day.person_a, day.person_b, chain, people, links, {
      includeUnverified: false,
      maxCast: 12,
    });
    expect(cast.length).toBeLessThanOrEqual(12);
    expect(cast.some((p) => p.id === day.person_a)).toBe(false);
    // Must contain at least one direct shortest-path step from Samay toward Ronaldo
    const shortest = findShortestPath(day.person_a, day.person_b, links, {
      includeUnverified: false,
    });
    expect(shortest).not.toBeNull();
    expect(cast.some((p) => p.id === shortest!.path[1])).toBe(true);
    // No validity flags exposed on Person objects
    expect("isValid" in cast[0]).toBe(false);
  });

  it("always places targetPersonId at index 0 of buildCastForNode", () => {
    const day = launchWeekJson.days[0];
    const cast = buildCastForNode(
      day.person_a,
      day.person_b,
      [day.person_a],
      people,
      links,
      { includeUnverified: false, maxCast: 12 }
    );
    expect(cast[0]?.id).toBe(day.person_b);
  });

  it("supports MC Stan -> MS Dhoni -> Narendra Modi -> Donald Trump in buildCastForNode", () => {
    const step1Cast = buildCastForNode(
      "mc-stan",
      "donald-trump",
      ["mc-stan"],
      people,
      links,
      { includeUnverified: false, maxCast: 12 }
    );
    expect(step1Cast.some((p) => p.id === "ms-dhoni")).toBe(true);

    const step2Cast = buildCastForNode(
      "ms-dhoni",
      "donald-trump",
      ["mc-stan", "ms-dhoni"],
      people,
      links,
      { includeUnverified: false, maxCast: 12 }
    );
    expect(step2Cast.some((p) => p.id === "narendra-modi")).toBe(true);

    const step3Cast = buildCastForNode(
      "narendra-modi",
      "donald-trump",
      ["mc-stan", "ms-dhoni", "narendra-modi"],
      people,
      links,
      { includeUnverified: false, maxCast: 12 }
    );
    expect(step3Cast.some((p) => p.id === "donald-trump")).toBe(true);
  });

  it("computes IST date correctly across UTC midnight boundary", () => {
    // 2026-12-20 19:00:00 UTC === 2026-12-21 00:30:00 IST
    const dt = new Date("2026-12-20T19:00:00.000Z");
    expect(getISTDateString(dt)).toBe("2026-12-21");
    expect(getPuzzleNumber("2026-12-21")).toBe(1);
  });

  it("computes exact milliseconds remaining until next midnight IST", () => {
    // 2026-12-18 18:00:00 UTC === 2026-12-18 23:30:00 IST -> 30 minutes left
    const dt = new Date("2026-12-18T18:00:00.000Z");
    expect(getMsUntilNextMidnightIST(dt)).toBe(30 * 60 * 1000);
  });

  it("supports custom resetTimeIST in getISTDateString and countdown", () => {
    // 2026-12-18 05:30:00 IST (00:00:00 UTC) with resetTimeIST = "06:00":
    // still belongs to puzzle day 2026-12-17, with 30 minutes left until 06:00 IST reset.
    const dt = new Date("2026-12-18T00:00:00.000Z");
    expect(getISTDateString(dt, "06:00")).toBe("2026-12-17");
    expect(getMsUntilNextMidnightIST(dt, "06:00")).toBe(30 * 60 * 1000);
  });
});

import { describe, expect, it } from "vitest";
import pairingProposalsJson from "@/data/pairing-proposals.json";
import seedLinksJson from "@/data/seed-links.json";
import seedPeopleJson from "@/data/seed-people.json";
import { buildLaunchWeekPuzzleRecords } from "@/lib/db";
import { searchPeople } from "@/lib/search";
import type { LinkRecord, PairingProposal, Person } from "@/lib/types";
import { validateDataset } from "@/lib/validator";

const people = seedPeopleJson as Person[];
const links = seedLinksJson as LinkRecord[];
const launchPuzzles = buildLaunchWeekPuzzleRecords();
const proposals = pairingProposalsJson as PairingProposal[];

describe("Fuzzy search & alias support", () => {
  it("finds Shah Rukh Khan via alias SRK", () => {
    const results = searchPeople("SRK", people);
    expect(results[0]?.person.id).toBe("shah-rukh-khan");
    expect(results[0]?.matchedAlias).toBe("SRK");
  });

  it("handles typos with Levenshtein matching (Ronalod -> Cristiano Ronaldo)", () => {
    const results = searchPeople("Ronalod", people);
    expect(results[0]?.person.id).toBe("cristiano-ronaldo");
  });

  it("excludes people already in the chain", () => {
    const results = searchPeople("MC Stan", people, {
      excludeIds: new Set(["mc-stan"]),
    });
    expect(results.some((r) => r.person.id === "mc-stan")).toBe(false);
  });
});

describe("Dataset validator & Pairing proposals", () => {
  it("passes cleanly on the 48-person, 71-link verified Gen Z dataset and 7 launch puzzles", () => {
    const report = validateDataset(people, links, launchPuzzles, {
      includeUnverified: false,
      minPuzzlePar: 3,
    });
    expect(report.ok).toBe(true);
    expect(report.totalPeople).toBe(48);
    expect(report.totalLinks).toBe(71);
    expect(report.verifiedLinks).toBe(71);
    expect(report.issues).toEqual([]);
  });

  it("contains 20 pending pairing proposals for manual approval", () => {
    expect(proposals).toHaveLength(20);
    for (const p of proposals) {
      expect(p.status).toBe("pending");
      expect(p.person_a.length).toBeGreaterThan(0);
      expect(p.person_b.length).toBeGreaterThan(0);
      expect(p.explanation.length).toBeGreaterThan(0);
    }
  });

  it("reports duplicate links, isolated people, no-path puzzles, and short puzzles", () => {
    const extraPerson: Person = {
      id: "lonely-person",
      name: "Lonely Person",
      aliases: [],
      short_description: "Isolated",
      image_url: "",
      image_author: "",
      image_license: "",
      image_source_page: "",
    };
    const duplicateLink: LinkRecord = {
      id: "dup-link",
      person_a: "badshah",
      person_b: "mc-stan",
      note: "dup",
      year: 2024,
      source_url: "https://example.com",
      verified: true,
    };

    const report = validateDataset(
      [...people, extraPerson],
      [...links, duplicateLink],
      [
        {
          date: "2026-12-18",
          person_a: "mc-stan",
          person_b: "badshah", // par 1 (< 6)
        },
        {
          date: "2026-12-19",
          person_a: "mc-stan",
          person_b: "lonely-person", // no path
        },
      ],
      { includeUnverified: true, minPuzzlePar: 6 }
    );

    expect(report.ok).toBe(false);
    const categories = report.issues.map((i) => i.category);
    expect(categories).toContain("duplicate_link");
    expect(categories).toContain("isolated_person");
    expect(categories).toContain("short_puzzle");
    expect(categories).toContain("no_path");
  });
});

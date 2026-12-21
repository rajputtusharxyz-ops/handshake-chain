import {
  buildAdjacency,
  canonicalPairKey,
  findAllValidPairs,
  findShortestPath,
} from "./graph";
import { levenshtein, normalizeText } from "./search";
import type {
  DailyPuzzleRecord,
  LinkRecord,
  Person,
  ValidationIssue,
  ValidationReport,
} from "./types";

function findClosestPersonName(
  unknownRef: string,
  people: Person[]
): string | null {
  const normRef = normalizeText(unknownRef.replace(/-/g, " "));
  let bestName: string | null = null;
  let bestDist = Infinity;

  for (const p of people) {
    const candidates = [p.id.replace(/-/g, " "), p.name, ...(p.aliases ?? [])];
    for (const c of candidates) {
      const d = levenshtein(normRef, normalizeText(c));
      if (d < bestDist) {
        bestDist = d;
        bestName = `${p.name} (${p.id})`;
      }
    }
  }

  return bestDist <= 4 ? bestName : null;
}

/**
 * Validates people, links, and scheduled daily puzzles for:
 * - Typos / near-duplicate names and unknown person references
 * - Duplicate links (same unordered pair)
 * - Isolated people (0 links)
 * - Puzzles with no path
 * - Puzzles shorter than 3 links (par < 3)
 * - Missing source URLs
 */
export function validateDataset(
  people: Person[],
  links: LinkRecord[],
  puzzles: DailyPuzzleRecord[],
  options: { includeUnverified?: boolean; minPuzzlePar?: number } = {}
): ValidationReport {
  const includeUnverified = options.includeUnverified ?? true;
  const minPuzzlePar = options.minPuzzlePar ?? 3;
  const issues: ValidationIssue[] = [];
  const peopleById = new Map(people.map((p) => [p.id, p]));

  // 1. Check for near-duplicate / typo person names among people records
  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) {
      const a = normalizeText(people[i].name);
      const b = normalizeText(people[j].name);
      const dist = levenshtein(a, b);
      if (a === b || (dist > 0 && dist <= 2 && Math.min(a.length, b.length) >= 5)) {
        issues.push({
          category: "name_typo",
          severity: "warning",
          message: `Possible name typo or duplicate: "${people[i].name}" vs "${people[j].name}"`,
          details: `IDs: ${people[i].id}, ${people[j].id}`,
        });
      }
    }
  }

  // 2. Check links for unknown person refs, self-links, missing source_url, and duplicates
  const seenPairs = new Map<string, LinkRecord>();
  for (const link of links) {
    if (!peopleById.has(link.person_a)) {
      const suggestion = findClosestPersonName(link.person_a, people);
      issues.push({
        category: "unknown_person",
        severity: "error",
        message: `Link "${link.id}" references unknown person_a "${link.person_a}"`,
        details: suggestion ? `Did you mean ${suggestion}?` : undefined,
      });
    }
    if (!peopleById.has(link.person_b)) {
      const suggestion = findClosestPersonName(link.person_b, people);
      issues.push({
        category: "unknown_person",
        severity: "error",
        message: `Link "${link.id}" references unknown person_b "${link.person_b}"`,
        details: suggestion ? `Did you mean ${suggestion}?` : undefined,
      });
    }
    if (link.person_a === link.person_b) {
      issues.push({
        category: "duplicate_link",
        severity: "error",
        message: `Self-link detected on "${link.person_a}" (${link.id})`,
      });
    }
    if (!link.source_url || !link.source_url.trim()) {
      issues.push({
        category: "missing_source",
        severity: "error",
        message: `Link "${link.id}" (${link.person_a} – ${link.person_b}) is missing a source_url`,
      });
    }

    const pairKey = canonicalPairKey(link.person_a, link.person_b);
    const prev = seenPairs.get(pairKey);
    if (prev) {
      const nameA = peopleById.get(link.person_a)?.name ?? link.person_a;
      const nameB = peopleById.get(link.person_b)?.name ?? link.person_b;
      issues.push({
        category: "duplicate_link",
        severity: "error",
        message: `Duplicate link between ${nameA} and ${nameB}`,
        details: `Link IDs: ${prev.id} and ${link.id}`,
      });
    } else {
      seenPairs.set(pairKey, link);
    }
  }

  // 3. Isolated people (0 links in active graph)
  const adj = buildAdjacency(links, { includeUnverified });
  for (const person of people) {
    if (!adj.has(person.id) || adj.get(person.id)!.length === 0) {
      issues.push({
        category: "isolated_person",
        severity: "warning",
        message: `Isolated person with no active links: ${person.name}`,
        details: `ID: ${person.id}`,
      });
    }
  }

  // 4 & 5. Scheduled puzzles: unknown refs, no path, or par < 3
  for (const puz of puzzles) {
    const hasA = peopleById.has(puz.person_a);
    const hasB = peopleById.has(puz.person_b);
    if (!hasA || !hasB) {
      issues.push({
        category: "unknown_person",
        severity: "error",
        message: `Puzzle ${puz.date} references unknown person (${puz.person_a} -> ${puz.person_b})`,
      });
      continue;
    }

    const allowed = puz.cast_ids?.length ? new Set(puz.cast_ids) : undefined;
    const path = findShortestPath(puz.person_a, puz.person_b, links, {
      includeUnverified,
      allowedPersonIds: allowed,
    });
    const nameA = peopleById.get(puz.person_a)!.name;
    const nameB = peopleById.get(puz.person_b)!.name;

    if (!path) {
      issues.push({
        category: "no_path",
        severity: "error",
        message: `Puzzle ${puz.date} (${nameA} → ${nameB}) has NO valid path`,
      });
    } else if (path.distance < minPuzzlePar) {
      issues.push({
        category: "short_puzzle",
        severity: "error",
        message: `Puzzle ${puz.date} (${nameA} → ${nameB}) is shorter than ${minPuzzlePar} links (par ${path.distance})`,
      });
    }
  }

  const validPairs = findAllValidPairs(people, links, {
    includeUnverified,
    minPar: minPuzzlePar,
    maxPar: 10,
  });

  const hasError = issues.some((i) => i.severity === "error");

  return {
    ok: !hasError,
    totalPeople: people.length,
    totalLinks: links.length,
    verifiedLinks: links.filter((l) => l.verified).length,
    totalPuzzles: puzzles.length,
    validPairCount: validPairs.length,
    issues,
  };
}

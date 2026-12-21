import type { Person } from "./types";

export interface SearchResult {
  person: Person;
  score: number;
  matchedAlias?: string;
}

export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array<number>(b.length + 1);

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }

  return prev[b.length];
}

function scoreCandidate(query: string, candidate: string): number {
  if (!query || !candidate) return 0;
  if (candidate === query) return 1000;
  if (candidate.startsWith(query)) return 850 - (candidate.length - query.length);

  const words = candidate.split(" ");
  for (const w of words) {
    if (w === query) return 800;
    if (w.startsWith(query)) return 720 - (w.length - query.length);
  }

  if (candidate.includes(query)) return 600;

  // Fuzzy Levenshtein on full string and individual tokens
  const maxAllowed = query.length <= 4 ? 1 : query.length <= 8 ? 2 : 3;
  let bestDist = levenshtein(query, candidate);
  for (const w of words) {
    if (Math.abs(w.length - query.length) <= maxAllowed) {
      bestDist = Math.min(bestDist, levenshtein(query, w));
    }
  }

  if (bestDist <= maxAllowed) {
    return 450 - bestDist * 80;
  }

  return 0;
}

/**
 * Searches people by name and aliases with prefix, token, and Levenshtein fuzzy matching.
 */
export function searchPeople(
  rawQuery: string,
  people: Person[],
  options: { excludeIds?: Set<string>; limit?: number } = {}
): SearchResult[] {
  const query = normalizeText(rawQuery);
  const excludeIds = options.excludeIds;
  const limit = options.limit ?? 8;

  const filtered = excludeIds
    ? people.filter((p) => !excludeIds.has(p.id))
    : people;

  if (!query) {
    return filtered
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, limit)
      .map((person) => ({ person, score: 1 }));
  }

  const scored: SearchResult[] = [];
  for (const person of filtered) {
    let bestScore = scoreCandidate(query, normalizeText(person.name));
    let matchedAlias: string | undefined;

    for (const alias of person.aliases ?? []) {
      const aliasScore = scoreCandidate(query, normalizeText(alias));
      if (aliasScore > bestScore) {
        bestScore = aliasScore;
        matchedAlias = alias;
      }
    }

    if (bestScore > 0) {
      scored.push({ person, score: bestScore, matchedAlias });
    }
  }

  scored.sort(
    (a, b) => b.score - a.score || a.person.name.localeCompare(b.person.name)
  );
  return scored.slice(0, limit);
}

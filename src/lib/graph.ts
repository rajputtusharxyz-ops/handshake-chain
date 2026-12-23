import { diffDaysBetweenDates } from "./time";
import type { DailyPuzzleRecord, LinkRecord, Person } from "./types";

export interface GraphOptions {
  includeUnverified?: boolean;
  allowedPersonIds?: Set<string>;
}

export interface NeighborEdge {
  neighborId: string;
  link: LinkRecord;
}

export interface ShortestPathResult {
  distance: number;
  path: string[];
  links: LinkRecord[];
}

export interface CandidatePair {
  personA: string;
  personB: string;
  par: number;
}

export function canonicalPairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

export function buildAdjacency(
  links: LinkRecord[],
  options: GraphOptions = {}
): Map<string, NeighborEdge[]> {
  const includeUnverified = options.includeUnverified ?? true;
  const allowed = options.allowedPersonIds;
  const adj = new Map<string, NeighborEdge[]>();

  for (const link of links) {
    if (link.broken) continue;
    if (!includeUnverified && !link.verified) continue;
    if (link.person_a === link.person_b) continue;
    if (allowed && (!allowed.has(link.person_a) || !allowed.has(link.person_b))) {
      continue;
    }

    if (!adj.has(link.person_a)) adj.set(link.person_a, []);
    if (!adj.has(link.person_b)) adj.set(link.person_b, []);

    adj.get(link.person_a)!.push({ neighborId: link.person_b, link });
    adj.get(link.person_b)!.push({ neighborId: link.person_a, link });
  }

  return adj;
}

/**
 * Finds the direct link between two people (undirected), preferring verified links first.
 */
export function findLinkBetween(
  fromId: string,
  toId: string,
  links: LinkRecord[],
  options: GraphOptions = {}
): LinkRecord | null {
  const includeUnverified = options.includeUnverified ?? true;
  const allowed = options.allowedPersonIds;
  if (allowed && (!allowed.has(fromId) || !allowed.has(toId))) {
    return null;
  }
  let unverifiedMatch: LinkRecord | null = null;

  for (const link of links) {
    if (link.broken) continue;
    if (!includeUnverified && !link.verified) continue;
    const matches =
      (link.person_a === fromId && link.person_b === toId) ||
      (link.person_a === toId && link.person_b === fromId);
    if (!matches) continue;
    if (link.verified) return link;
    unverifiedMatch = unverifiedMatch ?? link;
  }

  return unverifiedMatch;
}

/**
 * Breadth-First Search for the shortest handshake chain (par) between personA and personB.
 */
export function findShortestPath(
  personAId: string,
  personBId: string,
  links: LinkRecord[],
  options: GraphOptions = {}
): ShortestPathResult | null {
  if (personAId === personBId) {
    return { distance: 0, path: [personAId], links: [] };
  }

  const adj = buildAdjacency(links, options);
  if (!adj.has(personAId) || !adj.has(personBId)) {
    return null;
  }

  const visited = new Set<string>([personAId]);
  const parent = new Map<string, { prevId: string; link: LinkRecord }>();
  const queue: string[] = [personAId];
  let head = 0;

  while (head < queue.length) {
    const current = queue[head++];
    const neighbors = adj.get(current) ?? [];

    for (const { neighborId, link } of neighbors) {
      if (visited.has(neighborId)) continue;
      visited.add(neighborId);
      parent.set(neighborId, { prevId: current, link });

      if (neighborId === personBId) {
        const path: string[] = [personBId];
        const pathLinks: LinkRecord[] = [];
        let cursor = personBId;
        while (cursor !== personAId) {
          const step = parent.get(cursor)!;
          path.push(step.prevId);
          pathLinks.push(step.link);
          cursor = step.prevId;
        }
        path.reverse();
        pathLinks.reverse();
        return {
          distance: pathLinks.length,
          path,
          links: pathLinks,
        };
      }

      queue.push(neighborId);
    }
  }

  return null;
}

/**
 * Finds all simple paths from `startId` to `targetId` in increasing order of link count
 * using iterative deepening up to `maxDepth` (default 7) and `maxPaths` (default 25).
 */
export function findAllSimplePaths(
  startId: string,
  targetId: string,
  links: LinkRecord[],
  options: GraphOptions & { maxDepth?: number; maxPaths?: number } = {}
): Array<{ path: string[]; distance: number }> {
  if (startId === targetId) return [{ path: [startId], distance: 0 }];
  const adj = buildAdjacency(links, options);
  if (!adj.has(startId) || !adj.has(targetId)) return [];

  const maxDepth = options.maxDepth ?? 7;
  const maxPaths = options.maxPaths ?? 25;
  const results: Array<{ path: string[]; distance: number }> = [];

  for (let limit = 1; limit <= maxDepth && results.length < maxPaths; limit++) {
    const visited = new Set<string>([startId]);
    const currentPath: string[] = [startId];

    const dfs = (node: string, depth: number) => {
      if (results.length >= maxPaths) return;
      if (depth === limit) {
        if (node === targetId) {
          results.push({ path: [...currentPath], distance: limit });
        }
        return;
      }
      for (const { neighborId } of adj.get(node) ?? []) {
        if (visited.has(neighborId)) continue;
        // Only visit targetId when we reach the exact depth limit
        if (neighborId === targetId && depth + 1 < limit) continue;
        visited.add(neighborId);
        currentPath.push(neighborId);
        dfs(neighborId, depth + 1);
        currentPath.pop();
        visited.delete(neighborId);
        if (results.length >= maxPaths) return;
      }
    };

    dfs(startId, 0);
  }

  return results;
}

/**
 * Computes all unordered pairs of people whose shortest path length lies in [minPar, maxPar].
 */
export function findAllValidPairs(
  people: Person[],
  links: LinkRecord[],
  options: GraphOptions & { minPar?: number; maxPar?: number } = {}
): CandidatePair[] {
  const minPar = options.minPar ?? 3;
  const maxPar = options.maxPar ?? 6;
  const adj = buildAdjacency(links, options);
  const sortedIds = people.map((p) => p.id).sort();
  const pairs: CandidatePair[] = [];

  for (let i = 0; i < sortedIds.length; i++) {
    const start = sortedIds[i];
    if (!adj.has(start)) continue;

    // Single BFS from `start` to compute shortest distance to every reachable node
    const dist = new Map<string, number>([[start, 0]]);
    const queue: string[] = [start];
    let head = 0;

    while (head < queue.length) {
      const current = queue[head++];
      const currentDist = dist.get(current)!;
      if (currentDist >= maxPar) continue;

      for (const { neighborId } of adj.get(current) ?? []) {
        if (!dist.has(neighborId)) {
          dist.set(neighborId, currentDist + 1);
          queue.push(neighborId);
        }
      }
    }

    for (let j = i + 1; j < sortedIds.length; j++) {
      const target = sortedIds[j];
      const d = dist.get(target);
      if (d !== undefined && d >= minPar && d <= maxPar) {
        pairs.push({ personA: start, personB: target, par: d });
      }
    }
  }

  return pairs;
}

function hashDateString(dateStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateStr.length; i++) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Selects a daily puzzle pair for `dateStr`:
 * - Returns an existing scheduled puzzle if present (and valid when `requireValidScheduled` is true).
 * - Otherwise auto-fills from pairs with par in [minPar, maxPar] (default 3..6),
 *   excluding pairs used within `cooldownDays` (default 60).
 * - If all valid pairs were recently used, picks among the least-recently-used pairs.
 * - Uses a deterministic hash of `dateStr` so concurrent calls agree.
 */
export function selectDailyPair(
  dateStr: string,
  people: Person[],
  links: LinkRecord[],
  existingPuzzles: DailyPuzzleRecord[],
  options: GraphOptions & {
    minPar?: number;
    maxPar?: number;
    cooldownDays?: number;
    requireValidScheduled?: boolean;
  } = {}
): (CandidatePair & { source: "scheduled" | "auto" }) | null {
  const minPar = options.minPar ?? 3;
  const maxPar = options.maxPar ?? 6;
  const cooldownDays = options.cooldownDays ?? 60;
  const requireValidScheduled = options.requireValidScheduled ?? true;

  const existing = existingPuzzles.find(
    (p) => p.date === dateStr && p.status !== "draft"
  );
  if (existing) {
    const allowed = existing.cast_ids?.length
      ? new Set(existing.cast_ids)
      : options.allowedPersonIds;
    const shortest = findShortestPath(
      existing.person_a,
      existing.person_b,
      links,
      { ...options, allowedPersonIds: allowed }
    );
    if (shortest && shortest.distance >= 1) {
      return {
        personA: existing.person_a,
        personB: existing.person_b,
        par: shortest.distance,
        source: "scheduled",
      };
    }
    if (!requireValidScheduled) {
      return {
        personA: existing.person_a,
        personB: existing.person_b,
        par: 0,
        source: "scheduled",
      };
    }
  }

  const allPairs = findAllValidPairs(people, links, {
    includeUnverified: options.includeUnverified,
    minPar,
    maxPar,
  });

  if (allPairs.length === 0) return null;

  // Map each unordered pair to its most recent scheduled date prior to (or around) `dateStr`
  const lastUsedDate = new Map<string, string>();
  for (const puz of existingPuzzles) {
    if (puz.date === dateStr) continue;
    const key = canonicalPairKey(puz.person_a, puz.person_b);
    const prev = lastUsedDate.get(key);
    if (!prev || puz.date > prev) {
      lastUsedDate.set(key, puz.date);
    }
  }

  const freshPairs = allPairs.filter((pair) => {
    const key = canonicalPairKey(pair.personA, pair.personB);
    const used = lastUsedDate.get(key);
    if (!used) return true;
    const gap = Math.abs(diffDaysBetweenDates(used, dateStr));
    return gap >= cooldownDays;
  });

  let pool = freshPairs;
  if (pool.length === 0) {
    // Fallback: pick pairs with the largest minimum gap from any scheduled date
    let bestGap = -1;
    for (const pair of allPairs) {
      const key = canonicalPairKey(pair.personA, pair.personB);
      const used = lastUsedDate.get(key);
      const gap = used ? Math.abs(diffDaysBetweenDates(used, dateStr)) : 99999;
      if (gap > bestGap) bestGap = gap;
    }
    pool = allPairs.filter((pair) => {
      const key = canonicalPairKey(pair.personA, pair.personB);
      const used = lastUsedDate.get(key);
      const gap = used ? Math.abs(diffDaysBetweenDates(used, dateStr)) : 99999;
      return gap === bestGap;
    });
  }

  const h = hashDateString(dateStr);
  const chosen = pool[h % pool.length];
  // Deterministically orient A/B so daily puzzles aren't always alphabetically ordered
  const flip = ((h >>> 8) & 1) === 1;
  return {
    personA: flip ? chosen.personB : chosen.personA,
    personB: flip ? chosen.personA : chosen.personB,
    par: chosen.par,
    source: "auto",
  };
}

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Rebuilds up to `maxCast` (18) candidates from `currentPersonId` toward `targetPersonId`:
 * 1. Excludes all people already in `chainIds`.
 * 2. Always includes all correct next person(s) on a shortest path from `currentPersonId`
 *    to `targetPersonId` (recomputed over unused nodes so detours stay winnable).
 * 3. Adds all other people truly linked to `currentPersonId` that fit within `maxCast`.
 * 4. Fills remaining slots with decoys from `people` NOT linked to `currentPersonId`.
 * 5. Shuffles the final list and strips all validity metadata.
 */
export function buildCastForNode(
  currentPersonId: string,
  targetPersonId: string,
  chainIds: string[],
  people: Person[],
  links: LinkRecord[],
  options: GraphOptions & { maxCast?: number } = {}
): Person[] {
  const maxCast = options.maxCast ?? 18;
  if (currentPersonId === targetPersonId) return [];

  const chainSet = new Set(chainIds);
  chainSet.add(currentPersonId);

  const byId = new Map(people.map((p) => [p.id, p]));
  const adj = buildAdjacency(links, { includeUnverified: options.includeUnverified });

  // Reverse BFS from targetPersonId avoiding visited chain nodes (except currentPersonId itself)
  const blocked = new Set(chainIds.filter((id) => id !== currentPersonId && id !== targetPersonId));
  const distToTarget = new Map<string, number>();
  if (!blocked.has(targetPersonId)) {
    distToTarget.set(targetPersonId, 0);
    const queue: string[] = [targetPersonId];
    let head = 0;
    while (head < queue.length) {
      const node = queue[head++];
      const d = distToTarget.get(node)!;
      for (const { neighborId } of adj.get(node) ?? []) {
        if (blocked.has(neighborId) || distToTarget.has(neighborId)) continue;
        distToTarget.set(neighborId, d + 1);
        queue.push(neighborId);
      }
    }
  }

  const allLinkedToCurrent = new Set<string>();
  for (const { neighborId } of adj.get(currentPersonId) ?? []) {
    if (!chainSet.has(neighborId) && byId.has(neighborId)) {
      allLinkedToCurrent.add(neighborId);
    }
  }

  const currentDist = distToTarget.get(currentPersonId);
  const shortestNextIds: string[] = [];
  const otherLinkedIds: string[] = [];

  for (const neighborId of allLinkedToCurrent) {
    const nDist = distToTarget.get(neighborId);
    if (
      currentDist !== undefined &&
      nDist !== undefined &&
      nDist === currentDist - 1
    ) {
      shortestNextIds.push(neighborId);
    } else {
      otherLinkedIds.push(neighborId);
    }
  }

  shuffleInPlace(shortestNextIds);
  shuffleInPlace(otherLinkedIds);

  const selectedIds: string[] = [];
  const selectedSet = new Set<string>();

  for (const id of shortestNextIds) {
    if (selectedIds.length >= maxCast) break;
    selectedIds.push(id);
    selectedSet.add(id);
  }

  for (const id of otherLinkedIds) {
    if (selectedIds.length >= maxCast) break;
    if (selectedSet.has(id)) continue;
    selectedIds.push(id);
    selectedSet.add(id);
  }

  const decoyPool = people
    .filter(
      (p) =>
        !chainSet.has(p.id) &&
        !selectedSet.has(p.id) &&
        !allLinkedToCurrent.has(p.id)
    )
    .map((p) => p.id);
  shuffleInPlace(decoyPool);

  for (const id of decoyPool) {
    if (selectedIds.length >= maxCast) break;
    selectedIds.push(id);
    selectedSet.add(id);
  }

  // Fill any remaining slots up to maxCast with any other roster people not in the chain
  if (selectedIds.length < maxCast) {
    const remainingPool = people
      .filter((p) => !chainSet.has(p.id) && !selectedSet.has(p.id))
      .map((p) => p.id);
    shuffleInPlace(remainingPool);
    for (const id of remainingPool) {
      if (selectedIds.length >= maxCast) break;
      selectedIds.push(id);
      selectedSet.add(id);
    }
  }

  // Always include targetPersonId in the cast and place it at index 0
  if (!chainSet.has(targetPersonId) && byId.has(targetPersonId)) {
    if (!selectedSet.has(targetPersonId)) {
      if (selectedIds.length >= maxCast) {
        selectedIds[selectedIds.length - 1] = targetPersonId;
      } else {
        selectedIds.push(targetPersonId);
      }
      selectedSet.add(targetPersonId);
    }
  }

  const castPeople = selectedIds
    .map((id) => byId.get(id))
    .filter((p): p is Person => Boolean(p));

  shuffleInPlace(castPeople);
  return castPeople;
}

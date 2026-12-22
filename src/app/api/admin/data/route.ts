import { NextRequest, NextResponse } from "next/server";
import { getAdminStartupError, isRequestAdmin } from "@/lib/admin-auth";
import { parseLinksCsv, parsePeopleCsv, slugifyId } from "@/lib/csv";
import {
  deleteDailyPuzzle,
  deleteLink,
  deletePerson,
  getAllDailyPuzzles,
  getAllLinks,
  getAllPairingProposals,
  getAllPeople,
  getGameScheduleSettings,
  getHideUnverifiedSetting,
  getLaunchWeekConfig,
  getStorageMode,
  saveDailyPuzzle,
  setGameScheduleSettings,
  setHideUnverifiedSetting,
  setPairingProposalStatus,
  toggleLinkBroken,
  upsertLink,
  upsertLinksBatch,
  upsertPeopleBatch,
  upsertPerson,
} from "@/lib/db";
import { canonicalPairKey, findShortestPath } from "@/lib/graph";
import { buildMergedPuzzleMap } from "@/lib/puzzle-service";
import { addDaysToDateString, getISTDateString } from "@/lib/time";
import type {
  DailyPuzzleRecord,
  LinkImpactWarning,
  LinkRecord,
  Person,
  ProposalStatus,
  PuzzleDifficulty,
  PuzzleStatus,
} from "@/lib/types";
import { validateDataset } from "@/lib/validator";
import { fetchWikimediaPortrait } from "@/lib/wikimedia";

const NOINDEX_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Cache-Control": "no-store",
};

interface ShortestPreviewMapValue {
  distance: number | null;
  pathNames: string[];
  title: string;
}

function captureScheduleShortestPaths(
  puzzles: DailyPuzzleRecord[],
  people: Person[],
  links: LinkRecord[],
  includeUnverified: boolean
): Map<string, ShortestPreviewMapValue> {
  const byId = new Map(people.map((p) => [p.id, p]));
  const map = new Map<string, ShortestPreviewMapValue>();

  for (const puz of puzzles) {
    const allowed = puz.cast_ids?.length ? new Set(puz.cast_ids) : undefined;
    const res = findShortestPath(puz.person_a, puz.person_b, links, {
      includeUnverified,
      allowedPersonIds: allowed,
    });
    const title =
      puz.chain_title ||
      `${byId.get(puz.person_a)?.name ?? puz.person_a} -> ${
        byId.get(puz.person_b)?.name ?? puz.person_b
      }`;
    map.set(puz.date, {
      distance: res?.distance ?? null,
      pathNames: res
        ? res.path.map((id) => byId.get(id)?.name ?? id)
        : [],
      title,
    });
  }
  return map;
}

function computeImpactWarnings(
  before: Map<string, ShortestPreviewMapValue>,
  after: Map<string, ShortestPreviewMapValue>
): LinkImpactWarning[] {
  const warnings: LinkImpactWarning[] = [];
  for (const [date, nextVal] of after.entries()) {
    const prevVal = before.get(date);
    if (!prevVal) continue;
    const prevDist = prevVal.distance;
    const nextDist = nextVal.distance;

    if (prevDist === nextDist) {
      if (
        prevDist !== null &&
        nextDist !== null &&
        prevVal.pathNames.join("->") !== nextVal.pathNames.join("->")
      ) {
        warnings.push({
          date,
          title: nextVal.title,
          previousLength: prevDist,
          newLength: nextDist,
          kind: "length_changed",
          message: `Puzzle ${date} (${nextVal.title}): shortest route updated (${nextDist} links)`,
          newChainNames: nextVal.pathNames,
        });
      }
      continue;
    }

    if (prevDist !== null && nextDist === null) {
      warnings.push({
        date,
        title: nextVal.title,
        previousLength: prevDist,
        newLength: null,
        kind: "path_broken",
        message: `Puzzle ${date} (${nextVal.title}): NO valid path (was ${prevDist} links)`,
        newChainNames: [],
      });
    } else if (prevDist === null && nextDist !== null) {
      warnings.push({
        date,
        title: nextVal.title,
        previousLength: null,
        newLength: nextDist,
        kind: "path_restored",
        message: `Puzzle ${date} (${nextVal.title}): path restored (${nextDist} links)`,
        newChainNames: nextVal.pathNames,
      });
    } else if (prevDist !== null && nextDist !== null && nextDist < prevDist) {
      warnings.push({
        date,
        title: nextVal.title,
        previousLength: prevDist,
        newLength: nextDist,
        kind: "shorter_route",
        message: `Puzzle ${date} (${nextVal.title}): new shorter route created — shortest chain changed from ${prevDist} to ${nextDist}`,
        newChainNames: nextVal.pathNames,
      });
    } else if (prevDist !== null && nextDist !== null) {
      warnings.push({
        date,
        title: nextVal.title,
        previousLength: prevDist,
        newLength: nextDist,
        kind: "length_changed",
        message: `Puzzle ${date} (${nextVal.title}): shortest chain changed from ${prevDist} to ${nextDist}`,
        newChainNames: nextVal.pathNames,
      });
    }
  }
  return warnings;
}

async function buildAdminSnapshot(
  linkImpactWarnings?: LinkImpactWarning[]
) {
  const runStep = async <T>(label: string, fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[admin/data] step="${label}" failed:`, msg);
      throw err;
    }
  };

  const [people, links, dbPuzzles, hideUnverified, pairingProposals, schedule] =
    await Promise.all([
      runStep("getAllPeople", getAllPeople),
      runStep("getAllLinks", getAllLinks),
      runStep("getAllDailyPuzzles", getAllDailyPuzzles),
      runStep("getHideUnverifiedSetting", getHideUnverifiedSetting),
      runStep("getAllPairingProposals", getAllPairingProposals),
      runStep("getGameScheduleSettings", getGameScheduleSettings),
    ]);

  const realTodayIST = getISTDateString(new Date(), schedule.resetTimeIST);
  const effectiveTodayIST = schedule.activeDateOverride || realTodayIST;

  const launchConfig = getLaunchWeekConfig();
  const mergedMap = buildMergedPuzzleMap(dbPuzzles);
  const puzzles = Array.from(mergedMap.values()).sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  const validationReport = validateDataset(people, links, puzzles, {
    includeUnverified: !hideUnverified,
    minPuzzlePar: 3,
  });

  return {
    people,
    links,
    puzzles,
    hideUnverified,
    resetTimeIST: schedule.resetTimeIST,
    activeDateOverride: schedule.activeDateOverride,
    realTodayIST,
    effectiveTodayIST,
    pairingProposals,
    flaggedPairs: launchConfig.flaggedPairs,
    validationReport,
    storageMode: getStorageMode(),
    linkImpactWarnings: linkImpactWarnings ?? [],
  };
}

export async function GET(request: NextRequest) {
  const startupError = getAdminStartupError();
  if (startupError) {
    return NextResponse.json(
      { error: startupError },
      { status: 503, headers: NOINDEX_HEADERS }
    );
  }
  if (!isRequestAdmin(request)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: NOINDEX_HEADERS }
    );
  }
  try {
    const snapshot = await buildAdminSnapshot();
    return NextResponse.json(snapshot, { headers: NOINDEX_HEADERS });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load admin data";
    console.error("[admin/data] GET 500:", {
      storageMode: getStorageMode(),
      error: message,
    });
    return NextResponse.json(
      { error: message },
      { status: 500, headers: NOINDEX_HEADERS }
    );
  }
}

export async function POST(request: NextRequest) {
  const startupError = getAdminStartupError();
  if (startupError) {
    return NextResponse.json(
      { error: startupError },
      { status: 503, headers: NOINDEX_HEADERS }
    );
  }
  if (!isRequestAdmin(request)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: NOINDEX_HEADERS }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action ?? "");
    const linkMutations = new Set([
      "upsert_link",
      "toggle_verified",
      "toggle_broken",
      "delete_link",
      "import_links_csv",
    ]);

    let beforePaths: Map<string, ShortestPreviewMapValue> | null = null;
    if (linkMutations.has(action)) {
      const [people, links, dbPuzzles, hideUnverified] = await Promise.all([
        getAllPeople(),
        getAllLinks(),
        getAllDailyPuzzles(),
        getHideUnverifiedSetting(),
      ]);
      const puzzles = Array.from(buildMergedPuzzleMap(dbPuzzles).values());
      beforePaths = captureScheduleShortestPaths(
        puzzles,
        people,
        links,
        !hideUnverified
      );
    }

    const [schedule, currentDbPuzzles] = await Promise.all([
      getGameScheduleSettings(),
      getAllDailyPuzzles(),
    ]);
    const realTodayIST = getISTDateString(new Date(), schedule.resetTimeIST);
    const effectiveTodayIST = schedule.activeDateOverride || realTodayIST;

    if (action === "upsert_person") {
      const p = body.person as Partial<Person>;
      if (!p?.name?.trim()) {
        return NextResponse.json(
          { error: "Name is required." },
          { status: 400, headers: NOINDEX_HEADERS }
        );
      }
      const person: Person = {
        id: p.id?.trim() || slugifyId(p.name),
        name: p.name.trim(),
        aliases: Array.isArray(p.aliases) ? p.aliases : [],
        short_description: p.short_description?.trim() ?? "",
        image_url: p.image_url?.trim() ?? "",
        image_author: p.image_author?.trim() ?? "",
        image_license: p.image_license?.trim() ?? "",
        image_source_page: p.image_source_page?.trim() ?? "",
      };
      await upsertPerson(person);
    } else if (action === "delete_person") {
      await deletePerson(String(body.id ?? ""));
    } else if (action === "upsert_link") {
      const l = body.link as Partial<LinkRecord>;
      if (!l?.person_a || !l?.person_b) {
        return NextResponse.json(
          { error: "person_a and person_b are required." },
          { status: 400, headers: NOINDEX_HEADERS }
        );
      }
      if (!l.source_url?.trim()) {
        return NextResponse.json(
          { error: "Every link requires a source_url." },
          { status: 400, headers: NOINDEX_HEADERS }
        );
      }
      const link: LinkRecord = {
        id:
          l.id?.trim() ||
          `link-${[l.person_a, l.person_b].sort().join("--")}`,
        person_a: l.person_a,
        person_b: l.person_b,
        note: l.note?.trim() ?? "",
        nature: l.nature?.trim() || "Documented connection",
        year: typeof l.year === "number" && Number.isFinite(l.year) ? l.year : null,
        source_url: l.source_url.trim(),
        verified: Boolean(l.verified),
      };
      await upsertLink(link);
    } else if (action === "toggle_verified") {
      const links = await getAllLinks();
      const target = links.find((l) => l.id === body.id);
      if (!target) {
        return NextResponse.json(
          { error: "Link not found." },
          { status: 404, headers: NOINDEX_HEADERS }
        );
      }
      await upsertLink({ ...target, verified: !target.verified });
    } else if (action === "toggle_broken") {
      await toggleLinkBroken(String(body.id ?? ""));
    } else if (action === "delete_link") {
      await deleteLink(String(body.id ?? ""));
    } else if (action === "set_schedule_settings") {
      const resetTimeIST =
        typeof body.resetTimeIST === "string" ? body.resetTimeIST.trim() : undefined;
      if (resetTimeIST !== undefined && !/^\d{1,2}:\d{2}$/.test(resetTimeIST)) {
        return NextResponse.json(
          { error: "Reset time must be HH:MM (24-hour IST)." },
          { status: 400, headers: NOINDEX_HEADERS }
        );
      }
      const activeDateOverride =
        body.activeDateOverride === null
          ? null
          : typeof body.activeDateOverride === "string" && body.activeDateOverride.trim()
          ? body.activeDateOverride.trim()
          : undefined;
      await setGameScheduleSettings({ resetTimeIST, activeDateOverride });
    } else if (action === "save_puzzle") {
      const date = String(body.date ?? "");
      if (date <= effectiveTodayIST) {
        return NextResponse.json(
          { error: "Past and live puzzles are read-only." },
          { status: 403, headers: NOINDEX_HEADERS }
        );
      }
      const personA = String(body.person_a ?? "");
      const personB = String(body.person_b ?? "");
      if (!date || !personA || !personB || personA === personB) {
        return NextResponse.json(
          { error: "Provide valid date and two distinct people." },
          { status: 400, headers: NOINDEX_HEADERS }
        );
      }
      const status = (body.status === "draft" ? "draft" : "scheduled") as PuzzleStatus;
      const difficulty = (body.difficulty || "Medium") as PuzzleDifficulty;
      await saveDailyPuzzle({
        date,
        person_a: personA,
        person_b: personB,
        chain_title: typeof body.chain_title === "string" ? body.chain_title.trim() : "",
        difficulty,
        status,
      });
    } else if (action === "save_week_plan") {
      const slots = Array.isArray(body.slots)
        ? (body.slots as Array<{
            date?: string;
            chain_title?: string;
            person_a?: string;
            person_b?: string;
            difficulty?: PuzzleDifficulty;
            status?: PuzzleStatus;
          }>)
        : [];
      for (const slot of slots) {
        if (!slot.date || slot.date <= effectiveTodayIST) continue;
        if (!slot.person_a || !slot.person_b || slot.person_a === slot.person_b) {
          continue;
        }
        await saveDailyPuzzle({
          date: slot.date,
          person_a: slot.person_a,
          person_b: slot.person_b,
          chain_title: slot.chain_title?.trim() ?? "",
          difficulty: slot.difficulty || "Medium",
          status: slot.status === "draft" ? "draft" : "scheduled",
        });
      }
    } else if (action === "move_puzzle") {
      const fromDate = String(body.fromDate ?? "");
      const toDate = String(body.toDate ?? "");
      if (
        !fromDate ||
        !toDate ||
        fromDate <= effectiveTodayIST ||
        toDate <= effectiveTodayIST
      ) {
        return NextResponse.json(
          { error: "Only future puzzles can be moved (past and live dates are read-only)." },
          { status: 403, headers: NOINDEX_HEADERS }
        );
      }
      const mergedMap = buildMergedPuzzleMap(currentDbPuzzles);
      const source = mergedMap.get(fromDate);
      if (!source) {
        return NextResponse.json(
          { error: `No puzzle found on ${fromDate}.` },
          { status: 404, headers: NOINDEX_HEADERS }
        );
      }
      const targetExisting = mergedMap.get(toDate);
      await saveDailyPuzzle({
        ...source,
        date: toDate,
      });
      if (targetExisting && canonicalPairKey(targetExisting.person_a, targetExisting.person_b) !== canonicalPairKey(source.person_a, source.person_b)) {
        await saveDailyPuzzle({
          ...targetExisting,
          date: fromDate,
        });
      } else {
        await deleteDailyPuzzle(fromDate);
      }
    } else if (action === "delete_puzzle") {
      const date = String(body.date ?? "");
      if (date <= effectiveTodayIST) {
        return NextResponse.json(
          { error: "Past and live puzzles are read-only and cannot be deleted." },
          { status: 403, headers: NOINDEX_HEADERS }
        );
      }
      await deleteDailyPuzzle(date);
    } else if (action === "auto_fill_puzzles") {
      const days = Math.min(30, Math.max(1, Number(body.days ?? 7)));
      const [people, links, existing, hideUnverified, proposals] =
        await Promise.all([
          getAllPeople(),
          getAllLinks(),
          getAllDailyPuzzles(),
          getHideUnverifiedSetting(),
          getAllPairingProposals(),
        ]);

      const approved = proposals.filter((p) => p.status === "approved");
      if (approved.length === 0) {
        return NextResponse.json(
          {
            error:
              "No approved pairings in the queue yet. Approve pairings in the Pairing Queue tab before scheduling future puzzles.",
          },
          { status: 400, headers: NOINDEX_HEADERS }
        );
      }

      const byName = new Map(people.map((p) => [p.name.toLowerCase(), p.id]));
      const startDate = String(
        body.startDate || addDaysToDateString(effectiveTodayIST, 1)
      );
      const working = [...existing];

      let propIdx = 0;
      for (let i = 0; i < days && propIdx < approved.length; i++) {
        const d = addDaysToDateString(startDate, i);
        if (d <= effectiveTodayIST) continue;
        if (working.some((p) => p.date === d)) continue;

        while (propIdx < approved.length) {
          const prop = approved[propIdx++];
          const idA = byName.get(prop.person_a.toLowerCase()) || slugifyId(prop.person_a);
          const idB = byName.get(prop.person_b.toLowerCase()) || slugifyId(prop.person_b);
          const path = findShortestPath(idA, idB, links, {
            includeUnverified: !hideUnverified,
          });
          if (path && path.distance >= 3) {
            const rec: DailyPuzzleRecord = {
              date: d,
              person_a: idA,
              person_b: idB,
              chain_title: `${prop.person_a} to ${prop.person_b}`,
              subtitle: prop.explanation,
              status: "scheduled",
            };
            await saveDailyPuzzle(rec);
            working.push(rec);
            break;
          }
        }
      }
    } else if (action === "set_proposal_status") {
      const id = String(body.id ?? "");
      const status = String(body.status ?? "") as ProposalStatus;
      if (!["pending", "approved", "rejected"].includes(status)) {
        return NextResponse.json(
          { error: "Invalid status." },
          { status: 400, headers: NOINDEX_HEADERS }
        );
      }
      await setPairingProposalStatus(id, status);
    } else if (action === "set_hide_unverified") {
      await setHideUnverifiedSetting(Boolean(body.hide));
    } else if (action === "import_people_csv") {
      const parsed = parsePeopleCsv(String(body.csv ?? ""));
      if (parsed.errors.length > 0 && parsed.items.length === 0) {
        return NextResponse.json(
          { error: parsed.errors.join(" ") },
          { status: 400, headers: NOINDEX_HEADERS }
        );
      }
      await upsertPeopleBatch(parsed.items);
      const snapshot = await buildAdminSnapshot();
      return NextResponse.json(
        {
          ...snapshot,
          importSummary: `Imported ${parsed.items.length} people (${parsed.errors.length} warnings).`,
          importErrors: parsed.errors,
        },
        { headers: NOINDEX_HEADERS }
      );
    } else if (action === "import_links_csv") {
      const parsed = parseLinksCsv(String(body.csv ?? ""));
      if (parsed.errors.length > 0 && parsed.items.length === 0) {
        return NextResponse.json(
          { error: parsed.errors.join(" ") },
          { status: 400, headers: NOINDEX_HEADERS }
        );
      }
      await upsertLinksBatch(parsed.items);
    } else if (action === "fetch_wikimedia") {
      const query = String(body.query ?? "").trim();
      if (!query) {
        return NextResponse.json(
          { error: "Provide a Wikipedia/Wikimedia search name." },
          { status: 400, headers: NOINDEX_HEADERS }
        );
      }
      const meta = await fetchWikimediaPortrait(query);
      if (!meta) {
        return NextResponse.json(
          { error: `No Wikimedia portrait found for "${query}".` },
          { status: 404, headers: NOINDEX_HEADERS }
        );
      }
      return NextResponse.json(
        { wikimedia: meta },
        { headers: NOINDEX_HEADERS }
      );
    } else {
      return NextResponse.json(
        { error: "Unknown action." },
        { status: 400, headers: NOINDEX_HEADERS }
      );
    }

    let impactWarnings: LinkImpactWarning[] = [];
    if (beforePaths) {
      const [people, links, dbPuzzles, hideUnverified] = await Promise.all([
        getAllPeople(),
        getAllLinks(),
        getAllDailyPuzzles(),
        getHideUnverifiedSetting(),
      ]);
      const puzzles = Array.from(buildMergedPuzzleMap(dbPuzzles).values());
      const afterPaths = captureScheduleShortestPaths(
        puzzles,
        people,
        links,
        !hideUnverified
      );
      impactWarnings = computeImpactWarnings(beforePaths, afterPaths);
    }

    const snapshot = await buildAdminSnapshot(impactWarnings);
    return NextResponse.json(snapshot, { headers: NOINDEX_HEADERS });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Admin action failed";
    return NextResponse.json(
      { error: message },
      { status: 500, headers: NOINDEX_HEADERS }
    );
  }
}

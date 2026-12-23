import { getDayAccent } from "./day-colors";
import {
  buildLaunchWeekPuzzleRecords,
  getAllDailyPuzzles,
  getAllLinks,
  getAllPeople,
  getGameScheduleSettings,
  getHideUnverifiedSetting,
  getLaunchWeekConfig,
  getStorageMode,
  saveDailyPuzzle,
} from "./db";
import { buildCastForNode, findShortestPath, selectDailyPair } from "./graph";
import {
  addDaysToDateString,
  getISTDateString,
  getMondayOfWeek,
  getPuzzleNumber,
  getShortWeekdayLabel,
  getWeekDatesFromMonday,
} from "./time";
import type {
  DailyPuzzlePayload,
  DailyPuzzleRecord,
  WeekStripDayItem,
  WeekStripPayload,
} from "./types";

export async function getEffectiveTodayIST(): Promise<{
  effectiveTodayIST: string;
  resetTimeIST: string;
  activeDateOverride: string | null;
}> {
  const { resetTimeIST, activeDateOverride } = await getGameScheduleSettings();
  const realIST = getISTDateString(new Date(), resetTimeIST);
  return {
    effectiveTodayIST: activeDateOverride || realIST,
    resetTimeIST,
    activeDateOverride,
  };
}

export function buildMergedPuzzleMap(
  dbPuzzles: DailyPuzzleRecord[]
): Map<string, DailyPuzzleRecord> {
  const launchRecords = buildLaunchWeekPuzzleRecords();
  const mergedMap = new Map<string, DailyPuzzleRecord>();
  for (const r of launchRecords) mergedMap.set(r.date, r);
  for (const r of dbPuzzles) {
    const base = mergedMap.get(r.date);
    const samePair =
      base && base.person_a === r.person_a && base.person_b === r.person_b;
    mergedMap.set(
      r.date,
      base
        ? {
            ...base,
            ...r,
            chain_title: r.chain_title || (samePair ? base.chain_title : ""),
            cast_ids: samePair ? (r.cast_ids ?? base.cast_ids) : r.cast_ids,
            subtitle: r.subtitle || (samePair ? base.subtitle : ""),
            difficulty: r.difficulty || base.difficulty,
            status: r.status ?? base.status ?? "scheduled",
          }
        : {
            ...r,
            status: r.status ?? "scheduled",
          }
    );
  }
  return mergedMap;
}

export function buildWeekStripPayload(
  weekAnchorDate: string,
  effectiveTodayIST: string,
  mergedMap: Map<string, DailyPuzzleRecord>
): WeekStripPayload {
  const weekStart = getMondayOfWeek(weekAnchorDate);
  const weekEnd = addDaysToDateString(weekStart, 6);
  const weekDates = getWeekDatesFromMonday(weekStart);

  const days: WeekStripDayItem[] = weekDates.map((dDate, dayIndex) => {
    const accent = getDayAccent(dDate);
    const isLocked = dDate > effectiveTodayIST;
    const isToday = dDate === effectiveTodayIST;
    const rec = mergedMap.get(dDate);
    const scheduled = Boolean(rec && rec.status !== "draft");

    // Never send target, start, or chain details for locked future puzzles
    if (isLocked) {
      return {
        dayIndex,
        date: dDate,
        weekdayShort: getShortWeekdayLabel(dDate).slice(0, 1),
        accentColor: accent.bg,
        accentFg: accent.fg,
        isLocked: true,
        isToday: false,
        hasPuzzle: scheduled,
      };
    }

    return {
      dayIndex,
      date: dDate,
      weekdayShort: getShortWeekdayLabel(dDate).slice(0, 1),
      accentColor: accent.bg,
      accentFg: accent.fg,
      isLocked: false,
      isToday,
      hasPuzzle: scheduled,
      difficulty: rec?.difficulty,
      chainTitle:
        rec?.chain_title ||
        (scheduled ? `Chain #${getPuzzleNumber(dDate)}` : undefined),
    };
  });

  return { weekStart, weekEnd, days };
}

export async function getWeekStripForDate(
  weekAnchorDate: string
): Promise<WeekStripPayload> {
  const [dbPuzzles, schedule] = await Promise.all([
    getAllDailyPuzzles(),
    getEffectiveTodayIST(),
  ]);
  const mergedMap = buildMergedPuzzleMap(dbPuzzles);
  return buildWeekStripPayload(
    weekAnchorDate,
    schedule.effectiveTodayIST,
    mergedMap
  );
}

export async function getPuzzleForDate(
  requestedDate?: string,
  requestedWeekStart?: string
): Promise<DailyPuzzlePayload | null> {
  const [people, links, dbPuzzles, hideUnverified, schedule] = await Promise.all([
    getAllPeople(),
    getAllLinks(),
    getAllDailyPuzzles(),
    getHideUnverifiedSetting(),
    getEffectiveTodayIST(),
  ]);

  const todayIST = schedule.effectiveTodayIST;
  const dateStr = requestedDate || todayIST;

  // Never serve locked future puzzles
  if (dateStr > todayIST) {
    return null;
  }

  const includeUnverified = !hideUnverified;
  const byId = new Map(people.map((p) => [p.id, p]));
  const launchConfig = getLaunchWeekConfig();
  const mergedMap = buildMergedPuzzleMap(dbPuzzles);

  const scheduledOnly = Array.from(mergedMap.values()).filter(
    (p) => p.status !== "draft"
  );

  const selected = selectDailyPair(dateStr, people, links, scheduledOnly, {
    includeUnverified,
    minPar: 3,
    maxPar: 10,
    cooldownDays: 60,
  });

  if (!selected) return null;

  if (selected.source === "auto") {
    try {
      await saveDailyPuzzle({
        date: dateStr,
        person_a: selected.personA,
        person_b: selected.personB,
        status: "scheduled",
      });
    } catch {
      // Non-fatal in read-only environments
    }
  }

  const personA = byId.get(selected.personA);
  const personB = byId.get(selected.personB);
  if (!personA || !personB) return null;

  const matchedLaunchDay = launchConfig.days.find((d) => {
    const dDate = addDaysToDateString(launchConfig.launchStartDateIST, d.day - 1);
    return dDate === dateStr;
  });

  const dbRecord = mergedMap.get(dateStr);
  const fullShortest = findShortestPath(personA.id, personB.id, links, {
    includeUnverified,
  });
  const internalPar = fullShortest?.distance ?? selected.par;

  const initialCast = buildCastForNode(
    personA.id,
    personB.id,
    [personA.id],
    people,
    links,
    { includeUnverified, maxCast: 18 }
  );

  const weekStrip = buildWeekStripPayload(
    requestedWeekStart || dateStr,
    todayIST,
    mergedMap
  );

  // Tomorrow's Mystery Preview (ONLY startPerson + teaser title, NEVER target person or chain)
  const tomorrowDate = addDaysToDateString(todayIST, 1);
  const tomorrowScheduled = selectDailyPair(tomorrowDate, people, links, scheduledOnly, {
    includeUnverified,
    minPar: 3,
    maxPar: 10,
    cooldownDays: 60,
  });
  const tomorrowMatchedDay = launchConfig.days.find((d) => {
    const dDate = addDaysToDateString(launchConfig.launchStartDateIST, d.day - 1);
    return dDate === tomorrowDate;
  });
  const tomorrowRec = mergedMap.get(tomorrowDate);
  const tomorrowStart = tomorrowScheduled ? byId.get(tomorrowScheduled.personA) : null;
  const tomorrowPreview = tomorrowStart
    ? {
        date: tomorrowDate,
        chainTitle:
          tomorrowRec?.chain_title ||
          tomorrowMatchedDay?.chainTitle ||
          "THE NEXT MYSTERY CHAIN",
        startPerson: tomorrowStart,
        difficulty:
          tomorrowMatchedDay?.difficulty || tomorrowRec?.difficulty || "Hard",
      }
    : null;

  return {
    date: dateStr,
    todayIST,
    firstPuzzleDateIST: launchConfig.launchStartDateIST,
    puzzleNumber: getPuzzleNumber(dateStr, launchConfig.launchStartDateIST),
    dayNumber: matchedLaunchDay?.day ?? null,
    personA,
    personB,
    par: internalPar,
    chainTitle:
      dbRecord?.chain_title ||
      matchedLaunchDay?.chainTitle ||
      `Chain #${getPuzzleNumber(dateStr, launchConfig.launchStartDateIST)}`,
    subtitle:
      matchedLaunchDay?.subtitle ||
      dbRecord?.subtitle ||
      "Connect the unconnectable.",
    difficulty:
      matchedLaunchDay?.difficulty || dbRecord?.difficulty || "Hard",
    difficultyDescription:
      matchedLaunchDay?.difficultyDescription ||
      dbRecord?.difficulty_description ||
      "Multiple documented paths connect them.",
    completionMessage:
      matchedLaunchDay?.completionMessage ||
      dbRecord?.completion_message ||
      `Chain verified from ${personA.name} to ${personB.name}.`,
    initialCast,
    hideUnverified,
    resetTimeIST: schedule.resetTimeIST,
    activeDateOverride: schedule.activeDateOverride,
    storageMode: getStorageMode(),
    weekStrip,
    tomorrowPreview,
  };
}

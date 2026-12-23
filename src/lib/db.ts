import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import launchWeekJson from "@/data/launch-week.json";
import pairingProposalsJson from "@/data/pairing-proposals.json";
import seedLinksJson from "@/data/seed-links.json";
import seedPeopleJson from "@/data/seed-people.json";
import { canonicalPairKey } from "./graph";
import { addDaysToDateString } from "./time";
import type {
  DailyPuzzleRecord,
  FlaggedPairInfo,
  LaunchWeekDayConfig,
  LinkRecord,
  PairingProposal,
  Person,
  ProposalStatus,
} from "./types";

interface LaunchWeekFile {
  launchStartDateIST: string;
  days: LaunchWeekDayConfig[];
  flaggedPairs: FlaggedPairInfo[];
}

interface LocalStoreData {
  datasetVersion?: number;
  people: Person[];
  links: LinkRecord[];
  daily_puzzles: DailyPuzzleRecord[];
  pairing_proposals: PairingProposal[];
  hide_unverified_links: boolean;
  reset_time_ist?: string;
  active_date_override?: string | null;
  broken_link_ids?: string[];
}

const CURRENT_DATASET_VERSION = 2;
const LOCAL_STORE_PATH = resolve(process.cwd(), "src/data/local-store.json");

export function getLaunchWeekConfig(): LaunchWeekFile {
  return launchWeekJson as LaunchWeekFile;
}

export function buildLaunchWeekPuzzleRecords(): DailyPuzzleRecord[] {
  const cfg = getLaunchWeekConfig();
  return cfg.days.map((d) => ({
    date: addDaysToDateString(cfg.launchStartDateIST, d.day - 1),
    person_a: d.person_a,
    person_b: d.person_b,
    chain_title: d.chainTitle ?? "",
    subtitle: d.subtitle,
    difficulty: d.difficulty,
    difficulty_description: d.difficultyDescription,
    completion_message: d.completionMessage,
    cast_ids: d.castIds,
    status: "scheduled",
  }));
}

function getSupabaseAdmin(): SupabaseClient | null {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function getStorageMode(): "supabase" | "local" {
  return getSupabaseAdmin() ? "supabase" : "local";
}

function createInitialLocalStore(): LocalStoreData {
  return {
    datasetVersion: CURRENT_DATASET_VERSION,
    people: seedPeopleJson as Person[],
    links: seedLinksJson as LinkRecord[],
    daily_puzzles: buildLaunchWeekPuzzleRecords(),
    pairing_proposals: pairingProposalsJson as PairingProposal[],
    hide_unverified_links: false,
    reset_time_ist: "00:00",
    active_date_override: null,
    broken_link_ids: [],
  };
}

function readLocalStore(): LocalStoreData {
  if (!existsSync(LOCAL_STORE_PATH)) {
    const initial = createInitialLocalStore();
    try {
      mkdirSync(dirname(LOCAL_STORE_PATH), { recursive: true });
      writeFileSync(LOCAL_STORE_PATH, JSON.stringify(initial, null, 2) + "\n", "utf8");
    } catch {
      // Read-only filesystem (e.g. Vercel serverless)
    }
    return initial;
  }
  const raw = readFileSync(LOCAL_STORE_PATH, "utf8");
  const parsed = JSON.parse(raw) as LocalStoreData;

  // Upgrade legacy v1 local store automatically to Gen Z Edition v2
  if ((parsed.datasetVersion ?? 1) < CURRENT_DATASET_VERSION) {
    const upgraded = createInitialLocalStore();
    try {
      writeLocalStore(upgraded);
    } catch {
      // Read-only filesystem (e.g. Vercel serverless)
    }
    return upgraded;
  }

  if (!Array.isArray(parsed.pairing_proposals)) {
    parsed.pairing_proposals = pairingProposalsJson as PairingProposal[];
    try {
      writeLocalStore(parsed);
    } catch {
      // Read-only filesystem (e.g. Vercel serverless)
    }
  }
  return parsed;
}

function writeLocalStore(data: LocalStoreData): void {
  mkdirSync(dirname(LOCAL_STORE_PATH), { recursive: true });
  writeFileSync(LOCAL_STORE_PATH, JSON.stringify(data, null, 2) + "\n", "utf8");
}

export async function getHideUnverifiedSetting(): Promise<boolean> {
  if (process.env.HIDE_UNVERIFIED_LINKS === "true") return true;
  if (process.env.HIDE_UNVERIFIED_LINKS === "false") return false;

  const sb = getSupabaseAdmin();
  if (sb) {
    const { data } = await sb
      .from("app_settings")
      .select("value")
      .eq("key", "hide_unverified_links")
      .maybeSingle();
    if (data && typeof data.value === "boolean") {
      return data.value;
    }
    return false;
  }

  return readLocalStore().hide_unverified_links;
}

export async function setHideUnverifiedSetting(hide: boolean): Promise<void> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { error } = await sb.from("app_settings").upsert({
      key: "hide_unverified_links",
      value: hide,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    return;
  }

  const store = readLocalStore();
  store.hide_unverified_links = hide;
  writeLocalStore(store);
}

export async function getGameScheduleSettings(): Promise<{
  resetTimeIST: string;
  activeDateOverride: string | null;
}> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data } = await sb
      .from("app_settings")
      .select("key, value")
      .in("key", ["reset_time_ist", "active_date_override"]);
    let resetTimeIST = "00:00";
    let activeDateOverride: string | null = null;
    for (const row of data ?? []) {
      if (row.key === "reset_time_ist" && typeof row.value === "string") {
        resetTimeIST = row.value;
      }
      if (
        row.key === "active_date_override" &&
        typeof row.value === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(row.value)
      ) {
        activeDateOverride = row.value;
      }
    }
    return { resetTimeIST, activeDateOverride };
  }

  const store = readLocalStore();
  return {
    resetTimeIST: store.reset_time_ist || "00:00",
    activeDateOverride: store.active_date_override ?? null,
  };
}

export async function setGameScheduleSettings(settings: {
  resetTimeIST?: string;
  activeDateOverride?: string | null;
}): Promise<void> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const rows: Array<{ key: string; value: unknown; updated_at: string }> = [];
    const now = new Date().toISOString();
    if (settings.resetTimeIST !== undefined) {
      rows.push({
        key: "reset_time_ist",
        value: settings.resetTimeIST,
        updated_at: now,
      });
    }
    if (settings.activeDateOverride === null) {
      const { error: delError } = await sb
        .from("app_settings")
        .delete()
        .eq("key", "active_date_override");
      if (delError) throw new Error(delError.message);
    } else if (settings.activeDateOverride !== undefined) {
      rows.push({
        key: "active_date_override",
        value: settings.activeDateOverride,
        updated_at: now,
      });
    }
    if (rows.length > 0) {
      const { error } = await sb.from("app_settings").upsert(rows);
      if (error) throw new Error(error.message);
    }
    return;
  }

  const store = readLocalStore();
  if (settings.resetTimeIST !== undefined) {
    store.reset_time_ist = settings.resetTimeIST;
  }
  if (settings.activeDateOverride !== undefined) {
    store.active_date_override = settings.activeDateOverride;
  }
  writeLocalStore(store);
}

export async function getBrokenLinkIds(): Promise<Set<string>> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data } = await sb
      .from("app_settings")
      .select("value")
      .eq("key", "broken_link_ids")
      .maybeSingle();
    if (data && Array.isArray(data.value)) {
      return new Set(data.value.map(String));
    }
    return new Set();
  }
  return new Set(readLocalStore().broken_link_ids ?? []);
}

export async function toggleLinkBroken(linkId: string): Promise<boolean> {
  const current = await getBrokenLinkIds();
  const nextBroken = !current.has(linkId);
  if (nextBroken) current.add(linkId);
  else current.delete(linkId);
  const arr = Array.from(current);

  const sb = getSupabaseAdmin();
  if (sb) {
    const { error } = await sb.from("app_settings").upsert({
      key: "broken_link_ids",
      value: arr,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    return nextBroken;
  }

  const store = readLocalStore();
  store.broken_link_ids = arr;
  writeLocalStore(store);
  return nextBroken;
}

export async function getAllPeople(): Promise<Person[]> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb
      .from("people")
      .select("*")
      .order("name", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []) as Person[];
  }
  return readLocalStore().people;
}

export async function getAllLinks(): Promise<LinkRecord[]> {
  const sb = getSupabaseAdmin();
  const brokenIds = await getBrokenLinkIds();
  if (sb) {
    const { data, error } = await sb
      .from("links")
      .select("*")
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    const seedById = new Map(
      (seedLinksJson as LinkRecord[]).map((l) => [l.id, l])
    );
    return ((data ?? []) as LinkRecord[]).map((l) => ({
      ...l,
      nature: l.nature || seedById.get(l.id)?.nature || "Documented connection",
      broken: brokenIds.has(l.id),
    }));
  }
  return readLocalStore().links.map((l) => ({
    ...l,
    broken: brokenIds.has(l.id),
  }));
}

export async function getAllDailyPuzzles(): Promise<DailyPuzzleRecord[]> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const [{ data, error }, metaRes] = await Promise.all([
      sb.from("daily_puzzles").select("*").order("date", { ascending: false }),
      sb
        .from("app_settings")
        .select("value")
        .eq("key", "puzzle_planner_meta")
        .maybeSingle(),
    ]);
    if (error) throw new Error(error.message);
    const metaMap =
      (metaRes.data?.value as Record<
        string,
        { chain_title?: string; status?: "draft" | "scheduled" }
      > | null) ?? {};
    return ((data ?? []) as DailyPuzzleRecord[]).map((row) => ({
      ...row,
      chain_title: row.chain_title || metaMap[row.date]?.chain_title || "",
      status: row.status ?? metaMap[row.date]?.status ?? "scheduled",
    }));
  }
  return readLocalStore().daily_puzzles.map((p) => ({
    ...p,
    status: p.status ?? "scheduled",
  }));
}

export async function saveDailyPuzzle(puzzle: DailyPuzzleRecord): Promise<void> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { error } = await sb.from("daily_puzzles").upsert(
      {
        date: puzzle.date,
        person_a: puzzle.person_a,
        person_b: puzzle.person_b,
        chain_title: puzzle.chain_title ?? "",
        subtitle: puzzle.subtitle ?? "",
        difficulty: puzzle.difficulty ?? "Medium",
        difficulty_description: puzzle.difficulty_description ?? "",
        completion_message: puzzle.completion_message ?? "",
        cast_ids: puzzle.cast_ids ?? null,
        status: puzzle.status ?? "scheduled",
      },
      { onConflict: "date" }
    );
    if (error) {
      if (
        error.message.includes("subtitle") ||
        error.message.includes("cast_ids") ||
        error.message.includes("difficulty") ||
        error.message.includes("chain_title") ||
        error.message.includes("status")
      ) {
        const { error: retryErr } = await sb.from("daily_puzzles").upsert(
          {
            date: puzzle.date,
            person_a: puzzle.person_a,
            person_b: puzzle.person_b,
          },
          { onConflict: "date" }
        );
        if (retryErr) throw new Error(retryErr.message);

        const { data: metaRow } = await sb
          .from("app_settings")
          .select("value")
          .eq("key", "puzzle_planner_meta")
          .maybeSingle();
        const existingMeta =
          (metaRow?.value as Record<
            string,
            { chain_title?: string; status?: "draft" | "scheduled" }
          > | null) ?? {};
        existingMeta[puzzle.date] = {
          chain_title: puzzle.chain_title ?? "",
          status: puzzle.status ?? "scheduled",
        };
        await sb.from("app_settings").upsert({
          key: "puzzle_planner_meta",
          value: existingMeta,
          updated_at: new Date().toISOString(),
        });
        return;
      }
      throw new Error(error.message);
    }
    return;
  }

  const store = readLocalStore();
  const normalized: DailyPuzzleRecord = {
    ...puzzle,
    status: puzzle.status ?? "scheduled",
  };
  const idx = store.daily_puzzles.findIndex((p) => p.date === puzzle.date);
  if (idx >= 0) {
    store.daily_puzzles[idx] = normalized;
  } else {
    store.daily_puzzles.push(normalized);
  }
  writeLocalStore(store);
}

export async function deleteDailyPuzzle(date: string): Promise<void> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { error } = await sb.from("daily_puzzles").delete().eq("date", date);
    if (error) throw new Error(error.message);
    return;
  }
  const store = readLocalStore();
  store.daily_puzzles = store.daily_puzzles.filter((p) => p.date !== date);
  writeLocalStore(store);
}

export async function upsertPerson(person: Person): Promise<void> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { error } = await sb.from("people").upsert(person, { onConflict: "id" });
    if (error) throw new Error(error.message);
    return;
  }

  const store = readLocalStore();
  const idx = store.people.findIndex((p) => p.id === person.id);
  if (idx >= 0) store.people[idx] = person;
  else store.people.push(person);
  writeLocalStore(store);
}

export async function upsertPeopleBatch(people: Person[]): Promise<void> {
  if (people.length === 0) return;
  const sb = getSupabaseAdmin();
  if (sb) {
    const { error } = await sb
      .from("people")
      .upsert(people, { onConflict: "id", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
    return;
  }

  const store = readLocalStore();
  const map = new Map(store.people.map((p) => [p.id, p]));
  for (const person of people) {
    if (!map.has(person.id)) {
      map.set(person.id, person);
    }
  }
  store.people = Array.from(map.values());
  writeLocalStore(store);
}

export async function deletePerson(id: string): Promise<void> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { error } = await sb.from("people").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return;
  }
  const store = readLocalStore();
  store.people = store.people.filter((p) => p.id !== id);
  store.links = store.links.filter((l) => l.person_a !== id && l.person_b !== id);
  store.daily_puzzles = store.daily_puzzles.filter(
    (p) => p.person_a !== id && p.person_b !== id
  );
  writeLocalStore(store);
}

export async function upsertLink(link: LinkRecord): Promise<void> {
  if (!link.source_url || !link.source_url.trim()) {
    throw new Error("Every link must include a source_url.");
  }
  if (link.person_a === link.person_b) {
    throw new Error("A link cannot connect a person to themselves.");
  }

  const sb = getSupabaseAdmin();
  if (sb) {
    const { error } = await sb.from("links").upsert(link, { onConflict: "id" });
    if (error) {
      if (error.message.includes("nature")) {
        const { nature: _ignored, ...coreLink } = link;
        void _ignored;
        const { error: retryErr } = await sb
          .from("links")
          .upsert(coreLink, { onConflict: "id" });
        if (retryErr) throw new Error(retryErr.message);
        return;
      }
      throw new Error(error.message);
    }
    return;
  }

  const store = readLocalStore();
  const pairKey = canonicalPairKey(link.person_a, link.person_b);
  const dup = store.links.find(
    (l) => l.id !== link.id && canonicalPairKey(l.person_a, l.person_b) === pairKey
  );
  if (dup) {
    throw new Error(`A link between ${link.person_a} and ${link.person_b} already exists.`);
  }

  const idx = store.links.findIndex((l) => l.id === link.id);
  if (idx >= 0) store.links[idx] = link;
  else store.links.push(link);
  writeLocalStore(store);
}

export async function upsertLinksBatch(links: LinkRecord[]): Promise<void> {
  if (links.length === 0) return;
  for (const link of links) {
    if (!link.source_url || !link.source_url.trim()) {
      throw new Error(`Link ${link.id} is missing a source_url.`);
    }
  }
  const sb = getSupabaseAdmin();
  if (sb) {
    const { error } = await sb.from("links").upsert(links, { onConflict: "id" });
    if (error) throw new Error(error.message);
    return;
  }

  const store = readLocalStore();
  const byId = new Map(store.links.map((l) => [l.id, l]));
  for (const link of links) byId.set(link.id, link);
  store.links = Array.from(byId.values());
  writeLocalStore(store);
}

export async function deleteLink(id: string): Promise<void> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { error } = await sb.from("links").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return;
  }
  const store = readLocalStore();
  store.links = store.links.filter((l) => l.id !== id);
  writeLocalStore(store);
}

export async function getAllPairingProposals(): Promise<PairingProposal[]> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb
      .from("pairing_proposals")
      .select("*")
      .order("id", { ascending: true });
    if (!error && data && data.length > 0) {
      return data as PairingProposal[];
    }
    // Fall back to local proposals state if Supabase table not yet migrated
    return readLocalStore().pairing_proposals;
  }
  return readLocalStore().pairing_proposals;
}

export async function setPairingProposalStatus(
  id: string,
  status: ProposalStatus
): Promise<void> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const proposals = await getAllPairingProposals();
    const target = proposals.find((p) => p.id === id);
    if (!target) throw new Error("Pairing proposal not found.");
    const { error } = await sb
      .from("pairing_proposals")
      .upsert({ ...target, status }, { onConflict: "id" });
    if (!error) return;
    if (!error.message.includes("pairing_proposals")) {
      throw new Error(error.message);
    }
    // Fall back to local store if table not created in Supabase yet
  }

  const store = readLocalStore();
  const target = store.pairing_proposals.find((p) => p.id === id);
  if (!target) throw new Error("Pairing proposal not found.");
  target.status = status;
  writeLocalStore(store);
}

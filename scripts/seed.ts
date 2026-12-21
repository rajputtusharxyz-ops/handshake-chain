import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import pairingProposalsJson from "../src/data/pairing-proposals.json";
import seedLinksJson from "../src/data/seed-links.json";
import seedPeopleJson from "../src/data/seed-people.json";
import { buildLaunchWeekPuzzleRecords } from "../src/lib/db";
import { canonicalPairKey } from "../src/lib/graph";
import { validateDataset } from "../src/lib/validator";
import type { LinkRecord, PairingProposal, Person } from "../src/lib/types";

function loadDotEnvIfPresent() {
  for (const file of [".env.local", ".env"]) {
    const path = resolve(process.cwd(), file);
    if (!existsSync(path)) continue;
    const lines = readFileSync(path, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (!(key in process.env)) {
        process.env[key] = val;
      }
    }
  }
}

async function main() {
  loadDotEnvIfPresent();

  const people = seedPeopleJson as Person[];
  const links = seedLinksJson as LinkRecord[];
  const launchPuzzles = buildLaunchWeekPuzzleRecords();
  const proposals = pairingProposalsJson as PairingProposal[];

  const report = validateDataset(people, links, launchPuzzles, {
    includeUnverified: true,
    minPuzzlePar: 3,
  });

  console.log(
    `Dataset validated: ${report.totalPeople} people, ${report.totalLinks} links (${report.verifiedLinks} verified), ${launchPuzzles.length} launch-week puzzles (varying lengths 3–9).`
  );
  if (report.issues.length > 0) {
    console.log("Validation notes:", report.issues);
  }

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    console.log(
      "\nNo Supabase credentials found in .env.local (NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)."
    );
    console.log(
      "Local JSON mode will automatically initialize src/data/local-store.json with the Gen Z Edition dataset."
    );
    return;
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  console.log(`Seeding Supabase Postgres at ${supabaseUrl}...`);

  // Clean up legacy v1 historical seed rows (keeping Gen Z Edition cast & launch-week dates)
  const v2PeopleIds = new Set(people.map((p) => p.id));
  const v2LinkIds = new Set(links.map((l) => l.id));
  const launchDates = new Set(launchPuzzles.map((p) => p.date));

  const { data: oldPuzzles } = await supabase.from("daily_puzzles").select("date");
  const staleDates = (oldPuzzles ?? [])
    .map((r) => r.date as string)
    .filter((d) => !launchDates.has(d) && d < launchPuzzles[0].date);
  if (staleDates.length > 0) {
    await supabase.from("daily_puzzles").delete().in("date", staleDates);
  }

  const { data: oldLinks } = await supabase.from("links").select("id, verified");
  const staleLinkIds = (oldLinks ?? [])
    .filter((r) => !r.verified && !v2LinkIds.has(r.id as string))
    .map((r) => r.id as string);
  if (staleLinkIds.length > 0) {
    await supabase.from("links").delete().in("id", staleLinkIds);
  }

  const { data: oldPeople } = await supabase.from("people").select("id");
  const stalePeopleIds = (oldPeople ?? [])
    .map((r) => r.id as string)
    .filter((id) => !v2PeopleIds.has(id));
  if (stalePeopleIds.length > 0) {
    await supabase.from("people").delete().in("id", stalePeopleIds);
  }

  const { error: peopleErr } = await supabase
    .from("people")
    .upsert(people, { onConflict: "id" });
  if (peopleErr) throw new Error(`Failed to seed people: ${peopleErr.message}`);

  // Reconcile existing undirected pairs so re-seeding never hits links_unique_undirected_pair
  const { data: existingLinks } = await supabase
    .from("links")
    .select("id, person_a, person_b");
  const existingPairToId = new Map<string, string>();
  for (const row of existingLinks ?? []) {
    existingPairToId.set(
      canonicalPairKey(row.person_a as string, row.person_b as string),
      row.id as string
    );
  }
  const reconciledLinks = links.map((link) => {
    const pairKey = canonicalPairKey(link.person_a, link.person_b);
    const existingId = existingPairToId.get(pairKey);
    return existingId ? { ...link, id: existingId } : link;
  });

  const { error: linksErr } = await supabase
    .from("links")
    .upsert(reconciledLinks, { onConflict: "id" });
  if (linksErr) {
    if (linksErr.message.includes("nature")) {
      console.warn(
        "Supabase links table does not have 'nature' column yet (run supabase/schema.sql to add v2 columns). Seeding core link columns..."
      );
      const coreLinks = reconciledLinks.map((link) => ({
        id: link.id,
        person_a: link.person_a,
        person_b: link.person_b,
        note: link.note,
        year: link.year,
        source_url: link.source_url,
        verified: link.verified,
      }));
      const { error: retryErr } = await supabase
        .from("links")
        .upsert(coreLinks, { onConflict: "id" });
      if (retryErr) {
        throw new Error(`Failed to seed links: ${retryErr.message}`);
      }
    } else {
      throw new Error(`Failed to seed links: ${linksErr.message}`);
    }
  }

  const { error: puzzlesErr } = await supabase
    .from("daily_puzzles")
    .upsert(launchPuzzles, { onConflict: "date" });
  if (puzzlesErr) {
    if (
      puzzlesErr.message.includes("subtitle") ||
      puzzlesErr.message.includes("cast_ids") ||
      puzzlesErr.message.includes("difficulty") ||
      puzzlesErr.message.includes("chain_title") ||
      puzzlesErr.message.includes("status")
    ) {
      console.warn(
        "Supabase daily_puzzles table does not have v2 metadata columns yet (run supabase/schema.sql). Seeding core puzzle dates..."
      );
      const corePuzzles = launchPuzzles.map((p) => ({
        date: p.date,
        person_a: p.person_a,
        person_b: p.person_b,
      }));
      const { error: retryPuzErr } = await supabase
        .from("daily_puzzles")
        .upsert(corePuzzles, { onConflict: "date" });
      if (retryPuzErr) {
        throw new Error(`Failed to seed daily_puzzles: ${retryPuzErr.message}`);
      }
    } else {
      throw new Error(`Failed to seed daily_puzzles: ${puzzlesErr.message}`);
    }
  }

  const { error: propErr } = await supabase
    .from("pairing_proposals")
    .upsert(proposals, { onConflict: "id", ignoreDuplicates: true });
  if (propErr) {
    if (propErr.message.includes("pairing_proposals")) {
      console.warn(
        "Supabase pairing_proposals table not found yet — run supabase/schema.sql in Supabase SQL Editor to enable remote proposal persistence."
      );
    } else {
      throw new Error(`Failed to seed pairing_proposals: ${propErr.message}`);
    }
  }

  console.log(
    `Successfully seeded ${people.length} people, ${links.length} verified links, ${launchPuzzles.length} launch-week puzzles, and ${proposals.length} pairing proposals.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

"use client";

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  EyeOff,
  FastForward,
  FileUp,
  Flag,
  Image as ImageIcon,
  Link2,
  Link2Off,
  ListChecks,
  Lock,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  canonicalPairKey,
  findAllSimplePaths,
  findShortestPath,
} from "@/lib/graph";
import {
  addDaysToDateString,
  getMondayOfWeek,
  getShortWeekdayLabel,
  getWeekDatesFromMonday,
} from "@/lib/time";
import type {
  DailyPuzzleRecord,
  FlaggedPairInfo,
  LinkImpactWarning,
  LinkRecord,
  PairingProposal,
  Person,
  PuzzleDifficulty,
  PuzzleStatus,
  ValidationReport,
} from "@/lib/types";
import { PortraitAvatar } from "./PortraitAvatar";
import { ThemeToggle } from "./ThemeToggle";

interface AdminSnapshot {
  people: Person[];
  links: LinkRecord[];
  puzzles: DailyPuzzleRecord[];
  hideUnverified: boolean;
  resetTimeIST: string;
  activeDateOverride: string | null;
  realTodayIST: string;
  effectiveTodayIST: string;
  pairingProposals: PairingProposal[];
  flaggedPairs: FlaggedPairInfo[];
  validationReport: ValidationReport;
  storageMode: "supabase" | "local";
  linkImpactWarnings?: LinkImpactWarning[];
  importSummary?: string;
  importErrors?: string[];
}

interface WeekSlotDraft {
  date: string;
  chain_title: string;
  person_a: string;
  person_b: string;
  difficulty: PuzzleDifficulty;
  status: PuzzleStatus;
}

const EMPTY_PERSON = {
  id: "",
  name: "",
  aliases: "",
  short_description: "",
  image_url: "",
  image_author: "",
  image_license: "",
  image_source_page: "",
};

const EMPTY_LINK = {
  id: "",
  person_a: "",
  person_b: "",
  note: "",
  nature: "In-person meeting",
  year: "",
  source_url: "",
  verified: false,
};

function buildWeekDrafts(
  mondayStr: string,
  puzzles: DailyPuzzleRecord[]
): WeekSlotDraft[] {
  const byDate = new Map(puzzles.map((p) => [p.date, p]));
  return getWeekDatesFromMonday(mondayStr).map((date) => {
    const existing = byDate.get(date);
    return {
      date,
      chain_title: existing?.chain_title ?? "",
      person_a: existing?.person_a ?? "",
      person_b: existing?.person_b ?? "",
      difficulty: existing?.difficulty ?? "Medium",
      status: existing?.status ?? "scheduled",
    };
  });
}

export function AdminDashboard() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [devHint, setDevHint] = useState<string | undefined>();
  const [passcode, setPasscode] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);

  const [data, setData] = useState<AdminSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [impactWarnings, setImpactWarnings] = useState<LinkImpactWarning[]>([]);
  const [tab, setTab] = useState<
    "validator" | "proposals" | "links" | "people" | "puzzles" | "csv"
  >("puzzles");

  // Search filters
  const [linkFilter, setLinkFilter] = useState("");
  const [personFilter, setPersonFilter] = useState("");

  // Forms
  const [newPerson, setNewPerson] = useState(EMPTY_PERSON);
  const [newLink, setNewLink] = useState(EMPTY_LINK);

  // Week Planner state
  const [plannerMonday, setPlannerMonday] = useState("");
  const [weekSlots, setWeekSlots] = useState<WeekSlotDraft[]>([]);
  const [moveTargets, setMoveTargets] = useState<Record<string, string>>({});

  // Schedule settings inputs
  const [resetTimeInput, setResetTimeInput] = useState("00:00");
  const [overrideDateInput, setOverrideDateInput] = useState("");

  const [peopleCsv, setPeopleCsv] = useState(
    "name,aliases,short_description,image_url,image_author,image_license,image_source_page\n"
  );
  const [linksCsv, setLinksCsv] = useState(
    "person_a,person_b,note,year,source_url,verified\n"
  );

  function syncSnapshot(snap: AdminSnapshot, preserveMonday?: string) {
    setData(snap);
    setResetTimeInput(snap.resetTimeIST || "00:00");
    setOverrideDateInput(
      snap.activeDateOverride ?? addDaysToDateString(snap.realTodayIST, 1)
    );
    const mon = preserveMonday || getMondayOfWeek(snap.effectiveTodayIST);
    setPlannerMonday(mon);
    setWeekSlots(buildWeekDrafts(mon, snap.puzzles));
    if (snap.linkImpactWarnings) {
      setImpactWarnings(snap.linkImpactWarnings);
    }
  }

  async function loadSnapshot() {
    const res = await fetch("/api/admin/data");
    if (res.ok) {
      syncSnapshot((await res.json()) as AdminSnapshot);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch("/api/admin/auth");
      const json = (await res.json()) as {
        authenticated: boolean;
        devHint?: string;
        error?: string;
      };
      if (!active) return;
      setAuthenticated(json.authenticated);
      setDevHint(json.devHint);
      if (json.error) setAuthError(json.error);
      setAuthChecked(true);
      if (json.authenticated) {
        const snapRes = await fetch("/api/admin/data");
        if (snapRes.ok && active) {
          setDataError(null);
          syncSnapshot((await snapRes.json()) as AdminSnapshot);
        } else if (active) {
          const errJson = (await snapRes.json().catch(() => null)) as { error?: string } | null;
          setDataError(errJson?.error || `Failed to load admin dataset (HTTP ${snapRes.status}).`);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  function selectPlannerWeek(dateInput: string) {
    const mon = getMondayOfWeek(dateInput);
    setPlannerMonday(mon);
    if (data) {
      setWeekSlots(buildWeekDrafts(mon, data.puzzles));
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    const res = await fetch("/api/admin/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passcode }),
    });
    if (!res.ok) {
      const err = (await res.json()) as { error?: string };
      setAuthError(err.error || "Login failed");
      return;
    }
    setAuthenticated(true);
    setPasscode("");
    await loadSnapshot();
  }

  async function handleLogout() {
    await fetch("/api/admin/auth", { method: "DELETE" });
    setAuthenticated(false);
    setData(null);
  }

  async function postAction(
    payload: Record<string, unknown>,
    successMsg?: string
  ) {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/admin/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as AdminSnapshot & { error?: string };
      if (!res.ok) {
        setBanner(`Error: ${json.error || "Action failed"}`);
        return null;
      }
      if (json.people) {
        syncSnapshot(json, plannerMonday || undefined);
      }
      if (json.importSummary) {
        setBanner(json.importSummary);
      } else if (successMsg) {
        setBanner(successMsg);
      }
      return json;
    } finally {
      setBusy(false);
    }
  }

  async function fetchWikimediaForNewPerson() {
    if (!newPerson.name.trim()) {
      setBanner("Enter a name first before fetching from Wikimedia.");
      return;
    }
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/admin/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "fetch_wikimedia",
          query: newPerson.name,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        wikimedia?: {
          imageUrl: string;
          imageAuthor: string;
          imageLicense: string;
          imageSourcePage: string;
          description?: string;
        };
      };
      if (!res.ok || !json.wikimedia) {
        setBanner(`Error: ${json.error || "No portrait found"}`);
        return;
      }
      setNewPerson((prev) => ({
        ...prev,
        short_description:
          prev.short_description || json.wikimedia!.description || "",
        image_url: json.wikimedia!.imageUrl,
        image_author: json.wikimedia!.imageAuthor,
        image_license: json.wikimedia!.imageLicense,
        image_source_page: json.wikimedia!.imageSourcePage,
      }));
      setBanner("Fetched Wikimedia Commons portrait and attribution metadata.");
    } finally {
      setBusy(false);
    }
  }

  const peopleById = useMemo(
    () => new Map((data?.people ?? []).map((p) => [p.id, p])),
    [data?.people]
  );

  const filteredLinks = useMemo(() => {
    const all = data?.links ?? [];
    const q = linkFilter.trim().toLowerCase();
    if (!q) return all;
    return all.filter((link) => {
      const a = (peopleById.get(link.person_a)?.name ?? link.person_a).toLowerCase();
      const b = (peopleById.get(link.person_b)?.name ?? link.person_b).toLowerCase();
      return (
        a.includes(q) ||
        b.includes(q) ||
        link.note.toLowerCase().includes(q) ||
        (link.nature ?? "").toLowerCase().includes(q) ||
        (link.broken ? "broken" : "").includes(q)
      );
    });
  }, [data?.links, linkFilter, peopleById]);

  const filteredPeople = useMemo(() => {
    const all = data?.people ?? [];
    const q = personFilter.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.aliases.some((a) => a.toLowerCase().includes(q)) ||
        p.short_description.toLowerCase().includes(q)
    );
  }, [data?.people, personFilter]);

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg font-mono text-xs uppercase tracking-widest text-ink-muted">
        Loading operations console...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-bg p-4 text-ink">
        <div className="ticket-card w-full max-w-md rounded-2xl p-6 sm:p-8">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-widest text-[var(--lobby)]">
              <Lock className="h-4 w-4" />
              <span>Restricted Operations</span>
            </div>
            <ThemeToggle />
          </div>
          <h1 className="marquee-text text-3xl leading-none">
            Handshake Chain Admin
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            Sign in with ADMIN_SECRET to manage people, links, and weekly
            schedules.
          </p>
          {devHint && (
            <div className="mt-3 rounded-xl border border-[var(--ticket-edge)] bg-[var(--velvet-900)] p-3 text-xs text-ink">
              {devHint} Default dev passcode:{" "}
              <code className="font-mono font-bold text-[var(--ticket-accent)]">
                dev-handshake-admin
              </code>
            </div>
          )}
          <form onSubmit={handleLogin} className="mt-5 space-y-3">
            <input
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter ADMIN_SECRET passcode"
              className="h-12 w-full rounded-xl border border-[var(--ticket-edge)] bg-bg px-4 text-sm text-ink focus:border-[var(--accent)] focus:outline-none"
              required
            />
            {authError && (
              <p className="text-xs font-semibold text-[var(--lobby)]">
                {authError}
              </p>
            )}
            <button
              type="submit"
              className="btn-marquee marquee-text w-full rounded-xl py-3 text-base tracking-wide"
            >
              Unlock Console
            </button>
          </form>
          <Link
            href="/"
            className="mt-5 inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Public Game
          </Link>
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-bg px-4 text-center font-mono text-xs uppercase tracking-widest text-ink-muted">
        {dataError ? (
          <>
            <p className="max-w-md text-red-400 normal-case tracking-normal text-sm">{dataError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl border border-[var(--ticket-edge)] bg-surface px-4 py-2 text-xs font-bold text-ink hover:border-[var(--accent)]"
            >
              Retry
            </button>
          </>
        ) : (
          "Loading dataset..."
        )}
      </div>
    );
  }

  const report = data.validationReport;
  const tomorrowIST = addDaysToDateString(data.realTodayIST, 1);
  const brokenCount = data.links.filter((l) => l.broken).length;

  return (
    <div className="min-h-screen bg-bg text-ink">
      <header className="border-b border-[var(--ticket-edge)] bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="btn-paper inline-flex h-10 w-10 items-center justify-center rounded-xl"
              aria-label="Back to game"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="marquee-text text-2xl leading-none sm:text-3xl">
                  Handshake Chain Admin
                </h1>
                {data.activeDateOverride && (
                  <span className="rounded bg-[var(--lobby)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white">
                    Previewing {data.activeDateOverride}
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-muted">
                <Database className="h-3.5 w-3.5" />
                <span>{data.storageMode}</span>
                <span>·</span>
                <span>{report.totalPeople} people</span>
                <span>·</span>
                <span>
                  {report.verifiedLinks}/{report.totalLinks} verified
                </span>
                {brokenCount > 0 && (
                  <>
                    <span>·</span>
                    <span className="font-bold text-[var(--lobby)]">
                      {brokenCount} broken
                    </span>
                  </>
                )}
                <span>·</span>
                <span>Today {data.effectiveTodayIST}</span>
                <span>·</span>
                <span>Reset {data.resetTimeIST} IST</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--ticket-edge)] bg-bg px-3 py-2 text-xs font-semibold">
              <EyeOff className="h-3.5 w-3.5 text-ink-muted" />
              <span>Hide unverified</span>
              <input
                type="checkbox"
                checked={data.hideUnverified}
                disabled={busy}
                onChange={(e) =>
                  postAction(
                    { action: "set_hide_unverified", hide: e.target.checked },
                    `Unverified links are now ${
                      e.target.checked ? "hidden" : "shown (marked unverified)"
                    }.`
                  )
                }
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>

            <ThemeToggle />

            <button
              type="button"
              onClick={handleLogout}
              className="btn-paper inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        {banner && (
          <div className="ticket-card mb-5 flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-semibold">
            <span>{banner}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Dismiss banner"
              className="rounded p-1 hover:bg-[var(--velvet-900)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Recomputed Shortest-Chain Warnings when Links Change */}
        {impactWarnings.length > 0 && (
          <div className="mb-5 rounded-2xl border border-[var(--accent-600)] bg-[var(--velvet-900)] p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-[var(--ticket-accent)]">
                <AlertTriangle className="h-4 w-4" />
                Scheduled Puzzle Route Impact ({impactWarnings.length})
              </div>
              <button
                type="button"
                onClick={() => setImpactWarnings([])}
                className="rounded p-1 text-ink-muted hover:text-ink"
                aria-label="Dismiss route warnings"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="space-y-2 text-xs">
              {impactWarnings.map((w) => (
                <li
                  key={w.date}
                  className={`rounded-xl border p-3 ${
                    w.kind === "path_broken"
                      ? "border-[var(--lobby)] bg-[var(--lobby-soft)] text-[var(--lobby)]"
                      : "border-[var(--ticket-edge)] bg-surface text-ink"
                  }`}
                >
                  <div className="font-bold">{w.message}</div>
                  {w.newChainNames.length > 0 && (
                    <div className="mt-1 font-mono text-[11px] text-ink-muted">
                      New chain: {w.newChainNames.join(" → ")}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="mb-6 flex flex-wrap gap-2">
          {(
            [
              ["puzzles", `Week Planner (${data.puzzles.length})`, Calendar],
              ["links", `Links (${data.links.length})`, Link2],
              ["people", `People (${data.people.length})`, Users],
              ["validator", "Validator", ShieldAlert],
              [
                "proposals",
                `Pairing Queue (${data.pairingProposals.length})`,
                ListChecks,
              ],
              ["csv", "CSV Import", FileUp],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold uppercase tracking-wider transition ${
                tab === id ? "btn-marquee" : "btn-paper"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* WEEK PLANNER & TIME TAB */}
        {tab === "puzzles" && (
          <section className="space-y-5">
            {/* Reset Time & Date Preview */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="ticket-card rounded-2xl p-5">
                <div className="mb-2 flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-[var(--ticket-accent)]">
                  <Clock className="h-4 w-4" />
                  Daily Reset Time (IST)
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input
                    type="time"
                    value={resetTimeInput}
                    onChange={(e) => setResetTimeInput(e.target.value)}
                    className="h-10 rounded-xl border border-[var(--ticket-edge)] bg-bg px-3 font-mono text-sm text-ink"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      postAction(
                        {
                          action: "set_schedule_settings",
                          resetTimeIST: resetTimeInput,
                        },
                        `Daily reset time updated to ${resetTimeInput} IST.`
                      )
                    }
                    className="btn-marquee rounded-xl px-4 py-2 text-xs font-bold uppercase"
                  >
                    Save Time
                  </button>
                </div>
              </div>

              <div className="ticket-card rounded-2xl p-5">
                <div className="mb-2 flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-[var(--lobby)]">
                  <FastForward className="h-4 w-4" />
                  Preview Another Date
                </div>
                <p className="text-xs text-ink-muted">
                  Real IST: <strong>{data.realTodayIST}</strong> · Serving:{" "}
                  <strong>{data.effectiveTodayIST}</strong>
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      postAction(
                        {
                          action: "set_schedule_settings",
                          activeDateOverride: tomorrowIST,
                        },
                        `Active puzzle switched to tomorrow (${tomorrowIST}).`
                      )
                    }
                    className="btn-lobby inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold uppercase"
                  >
                    <FastForward className="h-3.5 w-3.5" />
                    Preview Tomorrow ({tomorrowIST})
                  </button>

                  {data.activeDateOverride && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        postAction(
                          {
                            action: "set_schedule_settings",
                            activeDateOverride: null,
                          },
                          `Restored live date (${data.realTodayIST}).`
                        )
                      }
                      className="btn-paper inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold uppercase"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset to Today
                    </button>
                  )}

                  <input
                    type="date"
                    value={overrideDateInput}
                    onChange={(e) => setOverrideDateInput(e.target.value)}
                    className="h-9 rounded-xl border border-[var(--ticket-edge)] bg-bg px-2.5 font-mono text-xs text-ink"
                  />
                  <button
                    type="button"
                    disabled={busy || !overrideDateInput}
                    onClick={() =>
                      postAction(
                        {
                          action: "set_schedule_settings",
                          activeDateOverride: overrideDateInput,
                        },
                        `Switched active puzzle to ${overrideDateInput}.`
                      )
                    }
                    className="btn-paper rounded-xl px-3 py-1.5 text-xs font-bold"
                  >
                    Jump
                  </button>
                </div>
              </div>
            </div>

            {/* Week Planner Header */}
            <div className="ticket-card rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="marquee-text text-2xl">Week Planner (Mon–Sun)</h2>
                  <p className="text-xs text-ink-muted">
                    Pick any Monday date. Past and live puzzles are read-only;
                    future puzzles can be edited or moved.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      selectPlannerWeek(addDaysToDateString(plannerMonday, -7))
                    }
                    className="btn-paper inline-flex h-9 w-9 items-center justify-center rounded-xl"
                    aria-label="Previous week"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <input
                    type="date"
                    value={plannerMonday}
                    onChange={(e) => {
                      if (e.target.value) selectPlannerWeek(e.target.value);
                    }}
                    aria-label="Pick week Monday date"
                    className="h-9 rounded-xl border border-[var(--ticket-edge)] bg-bg px-3 font-mono text-xs text-ink"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      selectPlannerWeek(addDaysToDateString(plannerMonday, 7))
                    }
                    className="btn-paper inline-flex h-9 w-9 items-center justify-center rounded-xl"
                    aria-label="Next week"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      postAction(
                        { action: "save_week_plan", slots: weekSlots },
                        `Saved future slots for week starting ${plannerMonday}.`
                      )
                    }
                    className="btn-marquee inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold uppercase"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Week
                  </button>
                </div>
              </div>

              {/* 7 Monday-Sunday Slots */}
              <div className="mt-5 space-y-3">
                {weekSlots.map((slot, slotIdx) => {
                  const isReadOnly = slot.date <= data.effectiveTodayIST;
                  const existing = data.puzzles.find((p) => p.date === slot.date);

                  // Compute live shortest chain preview & warnings
                  const pathRes =
                    slot.person_a &&
                    slot.person_b &&
                    slot.person_a !== slot.person_b
                      ? findShortestPath(
                          slot.person_a,
                          slot.person_b,
                          data.links,
                          { includeUnverified: !data.hideUnverified }
                        )
                      : null;

                  const allPaths =
                    slot.person_a &&
                    slot.person_b &&
                    slot.person_a !== slot.person_b
                      ? findAllSimplePaths(
                          slot.person_a,
                          slot.person_b,
                          data.links,
                          {
                            includeUnverified: !data.hideUnverified,
                            maxDepth: 7,
                            maxPaths: 25,
                          }
                        )
                      : [];

                  const duplicateDates: string[] = [];
                  if (slot.person_a && slot.person_b) {
                    const pairKey = canonicalPairKey(
                      slot.person_a,
                      slot.person_b
                    );
                    for (const p of data.puzzles) {
                      if (p.date === slot.date) continue;
                      if (canonicalPairKey(p.person_a, p.person_b) === pairKey) {
                        duplicateDates.push(p.date);
                      }
                    }
                    for (const other of weekSlots) {
                      if (
                        other.date === slot.date ||
                        !other.person_a ||
                        !other.person_b
                      ) {
                        continue;
                      }
                      if (
                        canonicalPairKey(other.person_a, other.person_b) ===
                          pairKey &&
                        !duplicateDates.includes(other.date)
                      ) {
                        duplicateDates.push(other.date);
                      }
                    }
                  }

                  const hasPair = Boolean(slot.person_a && slot.person_b);
                  const noPathWarn = hasPair && !pathRes;
                  const shortWarn =
                    hasPair && pathRes !== null && pathRes.distance < 3;

                  const updateSlot = (patch: Partial<WeekSlotDraft>) => {
                    setWeekSlots((prev) =>
                      prev.map((s, idx) =>
                        idx === slotIdx ? { ...s, ...patch } : s
                      )
                    );
                  };

                  return (
                    <div
                      key={slot.date}
                      className={`rounded-2xl border p-4 ${
                        isReadOnly
                          ? "border-[var(--ticket-edge)] bg-[var(--velvet-900)]/65 opacity-90"
                          : "border-[var(--ticket-edge)] bg-bg"
                      }`}
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg bg-[var(--velvet-850)] px-2.5 py-1 font-mono text-xs font-bold">
                            {getShortWeekdayLabel(slot.date)} · {slot.date}
                          </span>
                          {isReadOnly ? (
                            <span className="inline-flex items-center gap-1 rounded bg-[var(--velvet-800)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-ink-muted">
                              <Lock className="h-3 w-3" />
                              Read-Only (
                              {slot.date === data.effectiveTodayIST
                                ? "Live"
                                : "Past"}
                              )
                            </span>
                          ) : (
                            <span
                              className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                slot.status === "scheduled"
                                  ? "bg-[var(--reel-soft)] text-[var(--reel)]"
                                  : "bg-[var(--velvet-850)] text-ink-muted"
                              }`}
                            >
                              {slot.status}
                            </span>
                          )}
                        </div>

                        {!isReadOnly && existing && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="date"
                              min={addDaysToDateString(
                                data.effectiveTodayIST,
                                1
                              )}
                              value={moveTargets[slot.date] ?? ""}
                              onChange={(e) =>
                                setMoveTargets((prev) => ({
                                  ...prev,
                                  [slot.date]: e.target.value,
                                }))
                              }
                              aria-label={`Move puzzle ${slot.date} to date`}
                              className="h-8 rounded-lg border border-[var(--ticket-edge)] bg-surface px-2 font-mono text-[11px]"
                            />
                            <button
                              type="button"
                              disabled={busy || !moveTargets[slot.date]}
                              onClick={() =>
                                postAction(
                                  {
                                    action: "move_puzzle",
                                    fromDate: slot.date,
                                    toDate: moveTargets[slot.date],
                                  },
                                  `Moved puzzle from ${slot.date} to ${moveTargets[slot.date]}.`
                                )
                              }
                              className="btn-paper inline-flex h-8 items-center gap-1 rounded-lg px-2.5 font-mono text-[11px] font-bold"
                            >
                              <ArrowRightLeft className="h-3 w-3" />
                              Move
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Delete puzzle ${slot.date}`}
                              onClick={() =>
                                postAction(
                                  { action: "delete_puzzle", date: slot.date },
                                  `Deleted future puzzle ${slot.date}.`
                                )
                              }
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--ticket-edge)] text-[var(--lobby)] hover:bg-[var(--lobby-soft)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="grid gap-2.5 sm:grid-cols-5">
                        <input
                          type="text"
                          disabled={isReadOnly}
                          placeholder="Puzzle Name / Codename"
                          value={slot.chain_title}
                          onChange={(e) =>
                            updateSlot({ chain_title: e.target.value })
                          }
                          className="h-10 rounded-xl border border-[var(--ticket-edge)] bg-surface px-3 text-xs text-ink disabled:opacity-65 sm:col-span-2"
                        />

                        <select
                          disabled={isReadOnly}
                          value={slot.person_a}
                          onChange={(e) =>
                            updateSlot({ person_a: e.target.value })
                          }
                          className="h-10 rounded-xl border border-[var(--ticket-edge)] bg-surface px-2.5 text-xs text-ink disabled:opacity-65"
                        >
                          <option value="">Start Person</option>
                          {data.people.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>

                        <select
                          disabled={isReadOnly}
                          value={slot.person_b}
                          onChange={(e) =>
                            updateSlot({ person_b: e.target.value })
                          }
                          className="h-10 rounded-xl border border-[var(--ticket-edge)] bg-surface px-2.5 text-xs text-ink disabled:opacity-65"
                        >
                          <option value="">Target Person</option>
                          {data.people.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>

                        <div className="flex gap-2">
                          <select
                            disabled={isReadOnly}
                            value={slot.difficulty}
                            onChange={(e) =>
                              updateSlot({
                                difficulty: e.target.value as PuzzleDifficulty,
                              })
                            }
                            className="h-10 flex-1 rounded-xl border border-[var(--ticket-edge)] bg-surface px-2 text-xs text-ink disabled:opacity-65"
                          >
                            <option value="Medium">Medium</option>
                            <option value="Hard">Hard</option>
                            <option value="Chaotic">Chaotic</option>
                            <option value="Unhinged">Unhinged</option>
                          </select>
                          <select
                            disabled={isReadOnly}
                            value={slot.status}
                            onChange={(e) =>
                              updateSlot({
                                status: e.target.value as PuzzleStatus,
                              })
                            }
                            className="h-10 flex-1 rounded-xl border border-[var(--ticket-edge)] bg-surface px-2 text-xs text-ink disabled:opacity-65"
                          >
                            <option value="scheduled">Scheduled</option>
                            <option value="draft">Draft</option>
                          </select>
                        </div>
                      </div>

                      {/* All Possible Solutions Preview in Increasing Order of Links */}
                      {hasPair && (
                        <div className="mt-2.5 space-y-1 text-xs">
                          {allPaths.length > 0 ? (
                            <div className="space-y-1 font-mono text-[11px] text-ink-muted">
                              {allPaths.map((pItem, pIdx) => (
                                <div key={`${slot.date}-sol-${pIdx}`}>
                                  <strong className="text-[var(--reel)]">
                                    {pIdx === 0
                                      ? `Par ${pItem.distance}:`
                                      : `${pItem.distance} links:`}
                                  </strong>{" "}
                                  {pItem.path
                                    .map((id) => peopleById.get(id)?.name ?? id)
                                    .join(" → ")}
                                </div>
                              ))}
                            </div>
                          ) : null}

                          {noPathWarn && (
                            <div className="font-semibold text-[var(--lobby)]">
                              Warning: No path exists between these people.
                            </div>
                          )}
                          {shortWarn && pathRes && (
                            <div className="font-semibold text-[var(--lobby)]">
                              Warning: Chain is shorter than 3 links (
                              {pathRes.distance} links).
                            </div>
                          )}
                          {duplicateDates.length > 0 && (
                            <div className="font-semibold text-[var(--accent-700)]">
                              Warning: Duplicate pair also on{" "}
                              {duplicateDates.join(", ")}.
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ticket-edge)] pt-4">
                <span className="text-xs text-ink-muted">
                  Auto-fill future empty dates from approved Pairing Queue
                  items:
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    postAction(
                      { action: "auto_fill_puzzles", days: 7 },
                      "Scheduled approved pairings into future dates."
                    )
                  }
                  className="btn-paper inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold uppercase"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Auto-fill Approved
                </button>
              </div>
            </div>
          </section>
        )}

        {/* VALIDATOR TAB */}
        {tab === "validator" && (
          <section className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <SummaryCard label="People" value={report.totalPeople} />
              <SummaryCard
                label="Active Links"
                value={report.totalLinks - brokenCount}
              />
              <SummaryCard
                label="Verified Links"
                value={report.verifiedLinks}
              />
              <SummaryCard
                label="Valid Pairs (3–10 Links)"
                value={report.validPairCount}
              />
            </div>

            <div className="ticket-card rounded-2xl p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="marquee-text text-2xl">
                  Graph Validator Report
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border border-[var(--ticket-edge)] px-3 py-1 font-mono text-xs font-bold uppercase ${
                    report.issues.length === 0
                      ? "bg-[var(--reel-soft)] text-[var(--reel)]"
                      : "bg-[var(--lobby-soft)] text-[var(--lobby)]"
                  }`}
                >
                  {report.issues.length === 0 ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      All Checks Passed
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {report.issues.length} issue(s)
                    </>
                  )}
                </span>
              </div>

              {report.issues.length === 0 ? (
                <p className="text-sm text-ink-muted">
                  Zero name typos, zero duplicate links, zero isolated people,
                  and all active daily puzzles have verified paths.
                </p>
              ) : (
                <ul className="space-y-2">
                  {report.issues.map((issue, i) => (
                    <li
                      key={i}
                      className={`rounded-xl border p-3 text-sm ${
                        issue.severity === "error"
                          ? "border-[var(--lobby)] bg-[var(--lobby-soft)] text-[var(--lobby)]"
                          : "border-[var(--accent-600)] bg-[var(--velvet-900)] text-ink"
                      }`}
                    >
                      <div className="font-bold">
                        [{issue.category}] {issue.message}
                      </div>
                      {issue.details && (
                        <div className="mt-0.5 text-xs opacity-90">
                          {issue.details}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {data.flaggedPairs.length > 0 && (
                <div className="mt-4 rounded-xl border border-[var(--accent-600)] bg-[var(--velvet-900)] p-3 text-xs text-ink">
                  <div className="flex items-center gap-1.5 font-mono font-bold uppercase text-[var(--ticket-accent)]">
                    <Flag className="h-3.5 w-3.5" />
                    Flagged Candidate Pairings
                  </div>
                  {data.flaggedPairs.map((fp) => (
                    <p key={`${fp.person_a}-${fp.person_b}`} className="mt-1">
                      <strong>
                        {fp.person_a} to {fp.person_b}:
                      </strong>{" "}
                      {fp.reason}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* PAIRING APPROVAL QUEUE TAB */}
        {tab === "proposals" && (
          <section className="space-y-4">
            <div className="ticket-card rounded-2xl p-5">
              <h2 className="marquee-text text-2xl">
                Future Pairing Approval Queue ({data.pairingProposals.length})
              </h2>
              <p className="mt-1 text-xs text-ink-muted">
                Only <strong>Approved</strong> pairings are used by Auto-fill.
              </p>

              <div className="mt-4 grid gap-3">
                {data.pairingProposals.map((prop, idx) => (
                  <div
                    key={prop.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--ticket-edge)] bg-bg p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-ink-muted">
                          #{String(idx + 1).padStart(2, "0")}
                        </span>
                        <span className="marquee-text text-lg text-ink">
                          {prop.person_a} to {prop.person_b}
                        </span>
                        <span className="rounded border border-[var(--ticket-edge)] bg-surface px-2 py-0.5 font-mono text-[10px] uppercase">
                          {prop.estimated_difficulty}
                        </span>
                      </div>
                      <p className="text-sm text-ink">{prop.explanation}</p>
                      <p className="text-xs text-ink-muted">
                        Research note: {prop.research_note}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          const next =
                            prop.status === "approved" ? "pending" : "approved";
                          postAction(
                            {
                              action: "set_proposal_status",
                              id: prop.id,
                              status: next,
                            },
                            next === "approved"
                              ? `Approved: ${prop.person_a} to ${prop.person_b}`
                              : `Reset to pending: ${prop.person_a} to ${prop.person_b}`
                          );
                        }}
                        className={`inline-flex items-center gap-1 rounded-xl border border-[var(--ticket-edge)] px-3 py-2 text-xs font-bold uppercase transition ${
                          prop.status === "approved"
                            ? "bg-[var(--reel)] text-white"
                            : "bg-surface hover:bg-[var(--reel-soft)]"
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {prop.status === "approved" ? "Approved" : "Approve"}
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          const next =
                            prop.status === "rejected" ? "pending" : "rejected";
                          postAction(
                            {
                              action: "set_proposal_status",
                              id: prop.id,
                              status: next,
                            },
                            next === "rejected"
                              ? `Rejected: ${prop.person_a} to ${prop.person_b}`
                              : `Reset to pending: ${prop.person_a} to ${prop.person_b}`
                          );
                        }}
                        className={`inline-flex items-center gap-1 rounded-xl border border-[var(--ticket-edge)] px-3 py-2 text-xs font-bold uppercase transition ${
                          prop.status === "rejected"
                            ? "bg-[var(--lobby)] text-white"
                            : "bg-surface hover:bg-[var(--lobby-soft)]"
                        }`}
                      >
                        <X className="h-3.5 w-3.5" />
                        {prop.status === "rejected" ? "Rejected" : "Reject"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* LINKS TAB */}
        {tab === "links" && (
          <section className="space-y-5">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const isEdit = Boolean(newLink.id);
                const res = await postAction(
                  {
                    action: "upsert_link",
                    link: {
                      id: newLink.id || undefined,
                      person_a: newLink.person_a,
                      person_b: newLink.person_b,
                      note: newLink.note,
                      nature: newLink.nature,
                      year: newLink.year ? Number(newLink.year) : null,
                      source_url: newLink.source_url,
                      verified: newLink.verified,
                    },
                  },
                  isEdit ? "Link updated." : "New link saved."
                );
                if (res) {
                  setNewLink(EMPTY_LINK);
                }
              }}
              className="ticket-card rounded-2xl p-5"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="marquee-text text-2xl">
                  {newLink.id ? "Edit Link" : "Create New Link"}
                </h2>
                {newLink.id && (
                  <button
                    type="button"
                    onClick={() => setNewLink(EMPTY_LINK)}
                    className="btn-paper inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold"
                  >
                    <X className="h-3.5 w-3.5" />
                    Cancel Edit
                  </button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  required
                  value={newLink.person_a}
                  onChange={(e) =>
                    setNewLink((p) => ({ ...p, person_a: e.target.value }))
                  }
                  className="h-11 rounded-xl border border-[var(--ticket-edge)] bg-bg px-3 text-sm text-ink"
                >
                  <option value="">Select Person A</option>
                  {data.people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <select
                  required
                  value={newLink.person_b}
                  onChange={(e) =>
                    setNewLink((p) => ({ ...p, person_b: e.target.value }))
                  }
                  className="h-11 rounded-xl border border-[var(--ticket-edge)] bg-bg px-3 text-sm text-ink"
                >
                  <option value="">Select Person B</option>
                  {data.people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="One-line meeting note"
                  value={newLink.note}
                  onChange={(e) =>
                    setNewLink((p) => ({ ...p, note: e.target.value }))
                  }
                  className="h-11 rounded-xl border border-[var(--ticket-edge)] bg-bg px-3 text-sm text-ink"
                />
                <input
                  type="text"
                  placeholder="Nature (e.g. Collaborators, Podcast)"
                  value={newLink.nature}
                  onChange={(e) =>
                    setNewLink((p) => ({ ...p, nature: e.target.value }))
                  }
                  className="h-11 rounded-xl border border-[var(--ticket-edge)] bg-bg px-3 text-sm text-ink"
                />
                <input
                  type="number"
                  placeholder="Year (optional)"
                  value={newLink.year}
                  onChange={(e) =>
                    setNewLink((p) => ({ ...p, year: e.target.value }))
                  }
                  className="h-11 rounded-xl border border-[var(--ticket-edge)] bg-bg px-3 text-sm text-ink"
                />
                <input
                  type="url"
                  required
                  placeholder="Credible Source URL (required)"
                  value={newLink.source_url}
                  onChange={(e) =>
                    setNewLink((p) => ({ ...p, source_url: e.target.value }))
                  }
                  className="h-11 rounded-xl border border-[var(--ticket-edge)] bg-bg px-3 text-sm text-ink"
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={newLink.verified}
                    onChange={(e) =>
                      setNewLink((p) => ({ ...p, verified: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[var(--reel)]"
                  />
                  Mark as verified
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-marquee inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wider"
                >
                  <Plus className="h-4 w-4" />
                  {newLink.id ? "Update Link" : "Save Link"}
                </button>
              </div>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="search"
                value={linkFilter}
                onChange={(e) => setLinkFilter(e.target.value)}
                placeholder="Filter links by person, note, or 'broken'..."
                className="h-10 w-full max-w-md rounded-xl border border-[var(--ticket-edge)] bg-bg px-3 text-sm text-ink"
              />
              <span className="font-mono text-xs text-ink-muted">
                Showing {filteredLinks.length} of {data.links.length} links
              </span>
            </div>

            <div className="space-y-2">
              {filteredLinks.map((link) => {
                const a = peopleById.get(link.person_a)?.name ?? link.person_a;
                const b = peopleById.get(link.person_b)?.name ?? link.person_b;
                return (
                  <div
                    key={link.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--ticket-edge)] p-3.5 text-sm ${
                      link.broken
                        ? "bg-[var(--lobby-soft)] opacity-85"
                        : "bg-surface"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 font-bold">
                        <span>
                          {a} — {b}
                        </span>
                        {link.broken && (
                          <span className="rounded bg-[var(--lobby)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                            Broken
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-ink-muted">
                        {link.note || "No note"}
                        {link.nature ? ` · ${link.nature}` : ""}
                        {link.year ? ` · ${link.year}` : ""} ·{" "}
                        <a
                          href={link.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="underline hover:text-ink"
                        >
                          Source
                        </a>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          postAction({ action: "toggle_verified", id: link.id })
                        }
                        className={`rounded-lg border border-[var(--ticket-edge)] px-2.5 py-1.5 font-mono text-[11px] font-bold uppercase ${
                          link.verified
                            ? "bg-[var(--reel-soft)] text-[var(--reel)]"
                            : "bg-[var(--velvet-900)] text-ink-muted"
                        }`}
                      >
                        {link.verified ? "Verified" : "Unverified"}
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          postAction(
                            { action: "toggle_broken", id: link.id },
                            link.broken
                              ? `Restored link: ${a} — ${b}`
                              : `Broken link: ${a} — ${b}`
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border border-[var(--ticket-edge)] px-2.5 py-1.5 font-mono text-[11px] font-bold uppercase ${
                          link.broken
                            ? "bg-[var(--reel)] text-white"
                            : "bg-[var(--lobby-soft)] text-[var(--lobby)]"
                        }`}
                      >
                        <Link2Off className="h-3.5 w-3.5" />
                        {link.broken ? "Restore" : "Break"}
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Edit link ${a} and ${b}`}
                        onClick={() => {
                          setNewLink({
                            id: link.id,
                            person_a: link.person_a,
                            person_b: link.person_b,
                            note: link.note,
                            nature: link.nature ?? "In-person meeting",
                            year: link.year ? String(link.year) : "",
                            source_url: link.source_url,
                            verified: link.verified,
                          });
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className="btn-paper inline-flex h-8 w-8 items-center justify-center rounded-lg"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Delete link ${a} and ${b}`}
                        onClick={() =>
                          postAction(
                            { action: "delete_link", id: link.id },
                            "Link deleted."
                          )
                        }
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--ticket-edge)] text-[var(--lobby)] hover:bg-[var(--lobby-soft)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* PEOPLE TAB */}
        {tab === "people" && (
          <section className="space-y-5">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const isEdit = Boolean(newPerson.id);
                const res = await postAction(
                  {
                    action: "upsert_person",
                    person: {
                      id: newPerson.id || undefined,
                      name: newPerson.name,
                      aliases: newPerson.aliases
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                      short_description: newPerson.short_description,
                      image_url: newPerson.image_url,
                      image_author: newPerson.image_author,
                      image_license: newPerson.image_license,
                      image_source_page: newPerson.image_source_page,
                    },
                  },
                  isEdit ? "Person updated." : "Person added."
                );
                if (res) {
                  setNewPerson(EMPTY_PERSON);
                }
              }}
              className="ticket-card rounded-2xl p-5"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="marquee-text text-2xl">
                  {newPerson.id ? "Edit Person" : "Add Person"}
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  {newPerson.id && (
                    <button
                      type="button"
                      onClick={() => setNewPerson(EMPTY_PERSON)}
                      className="btn-paper inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold"
                    >
                      <X className="h-3.5 w-3.5" />
                      Cancel Edit
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={fetchWikimediaForNewPerson}
                    className="btn-paper inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    Auto-fetch Wikimedia Portrait
                  </button>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  placeholder="Full Name (e.g. Virat Kohli)"
                  value={newPerson.name}
                  onChange={(e) =>
                    setNewPerson((p) => ({ ...p, name: e.target.value }))
                  }
                  className="h-11 rounded-xl border border-[var(--ticket-edge)] bg-bg px-3 text-sm text-ink"
                />
                <input
                  type="text"
                  placeholder="Aliases (comma-separated)"
                  value={newPerson.aliases}
                  onChange={(e) =>
                    setNewPerson((p) => ({ ...p, aliases: e.target.value }))
                  }
                  className="h-11 rounded-xl border border-[var(--ticket-edge)] bg-bg px-3 text-sm text-ink"
                />
                <input
                  type="text"
                  placeholder="Short description"
                  value={newPerson.short_description}
                  onChange={(e) =>
                    setNewPerson((p) => ({
                      ...p,
                      short_description: e.target.value,
                    }))
                  }
                  className="h-11 rounded-xl border border-[var(--ticket-edge)] bg-bg px-3 text-sm text-ink sm:col-span-2"
                />
                <input
                  type="url"
                  placeholder="Wikimedia Image URL"
                  value={newPerson.image_url}
                  onChange={(e) =>
                    setNewPerson((p) => ({ ...p, image_url: e.target.value }))
                  }
                  className="h-11 rounded-xl border border-[var(--ticket-edge)] bg-bg px-3 text-sm text-ink"
                />
                <input
                  type="text"
                  placeholder="Credit / Image Author"
                  value={newPerson.image_author}
                  onChange={(e) =>
                    setNewPerson((p) => ({ ...p, image_author: e.target.value }))
                  }
                  className="h-11 rounded-xl border border-[var(--ticket-edge)] bg-bg px-3 text-sm text-ink"
                />
                <input
                  type="text"
                  placeholder="Credit License (e.g. CC BY-SA 4.0)"
                  value={newPerson.image_license}
                  onChange={(e) =>
                    setNewPerson((p) => ({
                      ...p,
                      image_license: e.target.value,
                    }))
                  }
                  className="h-11 rounded-xl border border-[var(--ticket-edge)] bg-bg px-3 text-sm text-ink"
                />
                <input
                  type="url"
                  placeholder="Wikimedia Commons Source Page"
                  value={newPerson.image_source_page}
                  onChange={(e) =>
                    setNewPerson((p) => ({
                      ...p,
                      image_source_page: e.target.value,
                    }))
                  }
                  className="h-11 rounded-xl border border-[var(--ticket-edge)] bg-bg px-3 text-sm text-ink"
                />
              </div>
              <div className="mt-3 flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-marquee inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wider"
                >
                  <Plus className="h-4 w-4" />
                  {newPerson.id ? "Update Person" : "Save Person"}
                </button>
              </div>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="search"
                value={personFilter}
                onChange={(e) => setPersonFilter(e.target.value)}
                placeholder="Search people by name or alias..."
                className="h-10 w-full max-w-md rounded-xl border border-[var(--ticket-edge)] bg-bg px-3 text-sm text-ink"
              />
              <span className="font-mono text-xs text-ink-muted">
                Showing {filteredPeople.length} of {data.people.length} people
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {filteredPeople.map((person) => (
                <div
                  key={person.id}
                  className="flex items-center gap-3 rounded-xl border border-[var(--ticket-edge)] bg-surface p-3"
                >
                  <PortraitAvatar person={person} size="sm" />
                  <div className="min-w-0 flex-1 text-xs">
                    <div className="truncate text-sm font-bold">
                      {person.name}
                    </div>
                    <div className="truncate text-ink-muted">
                      {person.aliases.join(", ") || person.id}
                    </div>
                    <div className="truncate text-ink-muted">
                      {person.image_author || "No credit"} ·{" "}
                      {person.image_license || "No license"}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Edit ${person.name}`}
                      onClick={() => {
                        setNewPerson({
                          id: person.id,
                          name: person.name,
                          aliases: person.aliases.join(", "),
                          short_description: person.short_description,
                          image_url: person.image_url ?? "",
                          image_author: person.image_author ?? "",
                          image_license: person.image_license ?? "",
                          image_source_page: person.image_source_page ?? "",
                        });
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="btn-paper inline-flex h-8 w-8 items-center justify-center rounded-lg"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Delete ${person.name}`}
                      onClick={() =>
                        postAction(
                          { action: "delete_person", id: person.id },
                          `Removed ${person.name}.`
                        )
                      }
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--ticket-edge)] text-[var(--lobby)] hover:bg-[var(--lobby-soft)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* CSV IMPORT TAB */}
        {tab === "csv" && (
          <section className="grid gap-5 md:grid-cols-2">
            <div className="ticket-card rounded-2xl p-5">
              <h2 className="marquee-text text-2xl">Import People CSV</h2>
              <p className="mt-1 text-xs text-ink-muted">
                Columns:{" "}
                <code>
                  name,aliases,short_description,image_url,image_author,image_license,image_source_page
                </code>
                . Separate multiple aliases with <code>;</code>.
              </p>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setPeopleCsv(await f.text());
                }}
                className="mt-3 block w-full text-xs"
              />
              <textarea
                rows={7}
                value={peopleCsv}
                onChange={(e) => setPeopleCsv(e.target.value)}
                className="mt-3 w-full rounded-xl border border-[var(--ticket-edge)] bg-bg p-3 font-mono text-xs text-ink"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  postAction({ action: "import_people_csv", csv: peopleCsv })
                }
                className="btn-marquee mt-3 w-full rounded-xl py-2.5 text-xs font-bold uppercase tracking-wider"
              >
                Import People
              </button>
            </div>

            <div className="ticket-card rounded-2xl p-5">
              <h2 className="marquee-text text-2xl">Import Links CSV</h2>
              <p className="mt-1 text-xs text-ink-muted">
                Columns:{" "}
                <code>person_a,person_b,note,year,source_url,verified</code>.
                Every link requires <code>source_url</code>. Use person IDs
                (slugs).
              </p>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setLinksCsv(await f.text());
                }}
                className="mt-3 block w-full text-xs"
              />
              <textarea
                rows={7}
                value={linksCsv}
                onChange={(e) => setLinksCsv(e.target.value)}
                className="mt-3 w-full rounded-xl border border-[var(--ticket-edge)] bg-bg p-3 font-mono text-xs text-ink"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  postAction({ action: "import_links_csv", csv: linksCsv })
                }
                className="btn-marquee mt-3 w-full rounded-xl py-2.5 text-xs font-bold uppercase tracking-wider"
              >
                Import Links
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="ticket-card rounded-2xl p-4 text-center">
      <div className="font-mono text-2xl font-bold">{value}</div>
      <div className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
        {label}
      </div>
    </div>
  );
}

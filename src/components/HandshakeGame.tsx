"use client";

import {
  Award,
  BarChart3,
  CalendarDays,
  Camera,
  CheckCircle2,
  ExternalLink,
  Flame,
  HelpCircle,
  Loader2,
  Lock,
  MoreVertical,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Timer,
  WifiOff,
  X,
  XCircle,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { getDayAccent } from "@/lib/day-colors";
import { searchPeople } from "@/lib/search";
import { calculateScore } from "@/lib/scoring";
import {
  computeStats,
  loadAllProgress,
  saveDayProgress,
  type ProgressMap,
} from "@/lib/stats";
import {
  formatCountdown,
  formatDecimalTimer,
  getMsUntilNextMidnightIST,
} from "@/lib/time";
import type {
  DailyPuzzlePayload,
  GuessApiResponse,
  Person,
  StoredDayProgress,
  VerifiedLinkDetail,
  WeekStripPayload,
} from "@/lib/types";
import { ChallengeCalendar } from "./ChallengeCalendar";
import { CreditsModal } from "./CreditsModal";
import { HowToPlayModal } from "./HowToPlayModal";
import { LinkRevealModal } from "./LinkRevealModal";
import { PortraitAvatar } from "./PortraitAvatar";
import { RopeConnector } from "./RopeConnector";
import { StatsModal } from "./StatsModal";
import { ThemeToggle } from "./ThemeToggle";
import { WinPanel } from "./WinPanel";

interface HandshakeGameProps {
  initialPuzzle: DailyPuzzlePayload | null;
  initialPeople: Person[];
}

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot() {
  return typeof navigator !== "undefined" ? !navigator.onLine : false;
}

function getServerOnlineSnapshot() {
  return false;
}

function createFreshProgress(puzzle: DailyPuzzlePayload): StoredDayProgress {
  return {
    date: puzzle.date,
    puzzleNumber: puzzle.puzzleNumber,
    dayNumber: puzzle.dayNumber,
    personAId: puzzle.personA.id,
    personBId: puzzle.personB.id,
    par: puzzle.par,
    difficulty: puzzle.difficulty,
    chainIds: [puzzle.personA.id],
    steps: [],
    wrongTries: 0,
    undos: 0,
    events: [],
    elapsedSeconds: 0,
    completed: false,
    score: null,
    completedAt: null,
    currentCast: puzzle.initialCast,
    castHistory: [],
    disabledPickIds: [],
  };
}

function BrandMark() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#b45309]/40 bg-gradient-to-br from-[#fef08a] via-[#facc15] to-[#eab308] text-[#181410] shadow-sm">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="7" cy="12" r="3" stroke="currentColor" strokeWidth="2.2" />
          <circle cx="17" cy="12" r="3" stroke="currentColor" strokeWidth="2.2" />
          <path
            d="M10 12h4"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <span className="marquee-text text-lg tracking-tight sm:text-xl">
        Handshake<span className="text-[var(--accent)]">Chain</span>
      </span>
    </div>
  );
}

export function HandshakeGame({
  initialPuzzle,
  initialPeople,
}: HandshakeGameProps) {
  const [puzzle, setPuzzle] = useState<DailyPuzzlePayload | null>(initialPuzzle);
  const [people, setPeople] = useState<Person[]>(initialPeople);
  const [progressMap, setProgressMap] = useState<ProgressMap>({});
  const [progress, setProgress] = useState<StoredDayProgress | null>(
    initialPuzzle ? createFreshProgress(initialPuzzle) : null
  );
  const [started, setStarted] = useState(false);
  const [revealCountdown, setRevealCountdown] = useState<number | null>(null);
  const [loadingDate, setLoadingDate] = useState(false);
  const [loadingWeek, setLoadingWeek] = useState(false);
  const [weekStripOverride, setWeekStripOverride] =
    useState<WeekStripPayload | null>(null);

  // Search / filter state
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  // Feedback & modals
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [errorBannerKey, setErrorBannerKey] = useState(0);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [shakeActive, setShakeActive] = useState(false);
  const [justLinkedIndex, setJustLinkedIndex] = useState<number | null>(null);
  const [reveal, setReveal] = useState<{
    link: VerifiedLinkDetail;
    won: boolean;
  } | null>(null);
  const [showTargetPeek, setShowTargetPeek] = useState(false);
  const [showHowTo, setShowHowTo] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showCredits, setShowCredits] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [mobileScrolled, setMobileScrolled] = useState(false);
  const [shakingTileId, setShakingTileId] = useState<string | null>(null);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const [streakPulse, setStreakPulse] = useState(false);
  const prevStreakRef = useRef<number | null>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const mobileChainEndRef = useRef<HTMLDivElement>(null);

  const isOffline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getServerOnlineSnapshot
  );
  const [countdown, setCountdown] = useState("--:--:--");

  const searchInputRef = useRef<HTMLInputElement>(null);
  const skipNextAutoEnterRef = useRef(false);
  const chainEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll compact vertical chain list to the newest link
  const chainLength = progress?.chainIds.length ?? 0;
  useEffect(() => {
    if (!started || chainLength <= 1) return;
    chainEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    mobileChainEndRef.current?.scrollIntoView({
      behavior: "smooth",
      inline: "end",
      block: "nearest",
    });
  }, [started, chainLength]);

  // Keep mobile sticky search pill above on-screen keyboard via visualViewport
  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return;
    const vv = window.visualViewport;
    const onResize = () => {
      const diff = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      setKeyboardInset(diff);
    };
    vv.addEventListener("resize", onResize);
    vv.addEventListener("scroll", onResize);
    return () => {
      vv.removeEventListener("resize", onResize);
      vv.removeEventListener("scroll", onResize);
    };
  }, []);

  // Warm SW cache in background
  useEffect(() => {
    fetch("/api/puzzle/today")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: DailyPuzzlePayload | null) => {
        if (data?.date) {
          setPuzzle(data);
          setWeekStripOverride(data.weekStrip);
        }
      })
      .catch(() => {});

    fetch("/api/people")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { people?: Person[] } | null) => {
        if (data?.people?.length) setPeople(data.people);
      })
      .catch(() => {});
  }, []);

  // Load saved local progress for current puzzle date
  useEffect(() => {
    if (!puzzle) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      const isFreshReset =
        typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).get("fresh") === "1";
      if (isFreshReset) {
        const fresh = createFreshProgress(puzzle);
        const nextMap = saveDayProgress(fresh);
        setProgressMap(nextMap);
        setProgress(fresh);
        setStarted(false);
        setRevealCountdown(null);
        window.history.replaceState({}, "", window.location.pathname);
        return;
      }

      const loaded = loadAllProgress();
      setProgressMap(loaded);
      const existing = loaded[puzzle.date];
      if (
        existing &&
        existing.personAId === puzzle.personA.id &&
        existing.personBId === puzzle.personB.id
      ) {
        const hydrated: StoredDayProgress = {
          ...existing,
          currentCast:
            existing.currentCast &&
            !(
              existing.chainIds.length === 1 &&
              existing.currentCast.length < puzzle.initialCast.length
            )
              ? existing.currentCast
              : puzzle.initialCast,
          castHistory: existing.castHistory ?? [],
          disabledPickIds: existing.disabledPickIds ?? [],
        };
        setProgress(hydrated);
        if (skipNextAutoEnterRef.current) {
          skipNextAutoEnterRef.current = false;
          setStarted(false);
        } else if (
          !hydrated.completed &&
          (hydrated.steps.length > 0 ||
            hydrated.wrongTries > 0 ||
            hydrated.elapsedSeconds > 0)
        ) {
          setStarted(true);
        } else if (hydrated.completed) {
          setStarted(false);
        }
      } else {
        const fresh = createFreshProgress(puzzle);
        const nextMap = saveDayProgress(fresh);
        setProgressMap(nextMap);
        setProgress(fresh);
      }
    });
    return () => {
      active = false;
    };
  }, [puzzle]);

  // 3-2-1-GO countdown between both revealed portraits while live timer runs
  useEffect(() => {
    if (revealCountdown === null) return;
    if (revealCountdown <= 0) {
      const doneTimer = setTimeout(() => {
        setRevealCountdown(null);
      }, 420);
      return () => clearTimeout(doneTimer);
    }
    const tick = setTimeout(() => {
      setRevealCountdown((prev) => (prev === null ? null : prev - 1));
    }, 1000);
    return () => clearTimeout(tick);
  }, [revealCountdown]);

  function startPuzzleFlow() {
    if (!progress) return;
    setStarted(true);
    if (
      progress.completed ||
      progress.steps.length > 0 ||
      progress.wrongTries > 0 ||
      progress.elapsedSeconds > 0
    ) {
      setRevealCountdown(null);
      return;
    }
    setRevealCountdown(3);
  }

  // Countdown ticker to custom IST reset time; auto-switches when countdown ends
  const resetTimeIST = puzzle?.resetTimeIST ?? "00:00";
  const currentTodayIST = puzzle?.todayIST;
  useEffect(() => {
    let switched = false;
    const update = () => {
      const remaining = getMsUntilNextMidnightIST(new Date(), resetTimeIST);
      setCountdown(formatCountdown(remaining));
      if (!switched && currentTodayIST && remaining <= 1000) {
        switched = true;
        setTimeout(() => {
          fetch("/api/puzzle/today")
            .then((r) => (r.ok ? r.json() : null))
            .then((next: DailyPuzzlePayload | null) => {
              if (next?.date && next.todayIST !== currentTodayIST) {
                setStarted(false);
                setRevealCountdown(null);
                setPuzzle(next);
                setWeekStripOverride(next.weekStrip);
              }
            })
            .catch(() => {});
        }, 1200);
      }
    };
    const t = setTimeout(update, 0);
    const id = setInterval(update, 1000);
    return () => {
      clearTimeout(t);
      clearInterval(id);
    };
  }, [resetTimeIST, currentTodayIST]);

  // Live stopwatch timer (runs while puzzle is started and not completed)
  const hasProgress = Boolean(progress);
  const isCompleted = Boolean(progress?.completed);
  useEffect(() => {
    if (!started || revealCountdown !== null || !hasProgress || isCompleted) return;
    const id = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      setProgress((prev) => {
        if (!prev || prev.completed) return prev;
        const next: StoredDayProgress = {
          ...prev,
          elapsedSeconds: (prev.elapsedSeconds ?? 0) + 1,
        };
        if (next.elapsedSeconds % 5 === 0) {
          saveDayProgress(next);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [started, revealCountdown, progress?.date, hasProgress, isCompleted]);

  const peopleById = useMemo(() => {
    const map = new Map<string, Person>();
    for (const p of people) map.set(p.id, p);
    if (puzzle) {
      map.set(puzzle.personA.id, puzzle.personA);
      map.set(puzzle.personB.id, puzzle.personB);
    }
    return map;
  }, [people, puzzle]);

  const excludeSet = useMemo(() => {
    return new Set(progress?.chainIds ?? []);
  }, [progress?.chainIds]);

  const disabledSet = useMemo(() => {
    return new Set(progress?.disabledPickIds ?? []);
  }, [progress?.disabledPickIds]);

  const displayPeople = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      const baseCast = progress?.currentCast ?? puzzle?.initialCast ?? [];
      const castList = baseCast.filter((p) => !excludeSet.has(p.id));
      if (castList.length < 18 && people.length > 0) {
        const seen = new Set(castList.map((p) => p.id));
        const padded = [...castList];
        for (const p of people) {
          if (padded.length >= 18) break;
          if (!excludeSet.has(p.id) && !seen.has(p.id)) {
            padded.push(p);
            seen.add(p.id);
          }
        }
        return padded.map((p) => ({
          person: p,
          matchedAlias: undefined as string | undefined,
        }));
      }
      return castList.map((p) => ({
        person: p,
        matchedAlias: undefined as string | undefined,
      }));
    }
    return searchPeople(query, people, {
      excludeIds: excludeSet,
      limit: 20,
    }).map((r) => ({ person: r.person, matchedAlias: r.matchedAlias }));
  }, [query, progress?.currentCast, puzzle?.initialCast, people, excludeSet]);

  const mobileDisplayPeople = useMemo(() => {
    if (query.trim() || displayPeople.length >= 20 || people.length === 0) {
      return displayPeople;
    }
    const seen = new Set(displayPeople.map((item) => item.person.id));
    const padded = [...displayPeople];
    for (const p of people) {
      if (padded.length >= 20) break;
      if (!excludeSet.has(p.id) && !seen.has(p.id)) {
        padded.push({ person: p, matchedAlias: undefined });
        seen.add(p.id);
      }
    }
    return padded;
  }, [query, displayPeople, people, excludeSet]);

  const safeActiveIndex = Math.min(
    activeIndex,
    Math.max(0, displayPeople.length - 1)
  );

  const activeWeekStrip = weekStripOverride ?? puzzle?.weekStrip ?? null;

  const stats = useMemo(() => {
    if (!puzzle) return null;
    return computeStats(
      progressMap,
      puzzle.todayIST,
      activeWeekStrip?.days ?? [],
      {
        firstPuzzleDateIST: puzzle.firstPuzzleDateIST,
        resetTimeIST: puzzle.resetTimeIST,
      }
    );
  }, [progressMap, puzzle, activeWeekStrip]);

  useEffect(() => {
    const curr = stats?.currentStreak ?? 0;
    if (prevStreakRef.current !== null && curr > prevStreakRef.current) {
      setStreakPulse(true);
      const t = setTimeout(() => setStreakPulse(false), 1100);
      return () => clearTimeout(t);
    }
    prevStreakRef.current = curr;
  }, [stats?.currentStreak]);

  const creditPeople = useMemo(() => {
    if (!puzzle) return [];
    const seen = new Set<string>();
    const list: Person[] = [];
    for (const id of [
      puzzle.personA.id,
      ...(progress?.chainIds ?? []),
      puzzle.personB.id,
    ]) {
      if (seen.has(id)) continue;
      const p = peopleById.get(id);
      if (p) {
        seen.add(id);
        list.push(p);
      }
    }
    return list;
  }, [puzzle, progress?.chainIds, peopleById]);

  function triggerShake(msg: string) {
    setErrorBanner(msg);
    setErrorBannerKey((k) => k + 1);
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    errorTimerRef.current = setTimeout(() => {
      setErrorBanner(null);
    }, 2000);
    setShakeActive(false);
    requestAnimationFrame(() => setShakeActive(true));
    setTimeout(() => setShakeActive(false), 450);
  }

  async function handleSelectDate(dateStr: string) {
    if (!puzzle || loadingDate) return;
    if (dateStr === puzzle.date) {
      startPuzzleFlow();
      return;
    }
    setLoadingDate(true);
    setErrorBanner(null);
    setQuery("");
    try {
      const res = await fetch(
        `/api/puzzle/today?date=${encodeURIComponent(dateStr)}`
      );
      const json = (await res.json()) as DailyPuzzlePayload & { error?: string };
      if (!res.ok) {
        triggerShake(json.error || "Could not switch puzzle date.");
        return;
      }
      setPuzzle(json);
      setWeekStripOverride(json.weekStrip);
      const loaded = loadAllProgress();
      const targetProg = loaded[json.date];
      if (
        targetProg &&
        (targetProg.completed ||
          targetProg.steps.length > 0 ||
          targetProg.wrongTries > 0)
      ) {
        setRevealCountdown(null);
        setStarted(true);
      } else {
        setStarted(true);
        setRevealCountdown(3);
      }
    } catch {
      triggerShake("Network error while switching puzzle.");
    } finally {
      setLoadingDate(false);
    }
  }

  async function handleChangeWeek(weekStart: string) {
    if (loadingWeek) return;
    setLoadingWeek(true);
    try {
      const res = await fetch(
        `/api/puzzle/week?start=${encodeURIComponent(weekStart)}`
      );
      if (res.ok) {
        const nextStrip = (await res.json()) as WeekStripPayload;
        setWeekStripOverride(nextStrip);
      }
    } finally {
      setLoadingWeek(false);
    }
  }

  async function goToHome() {
    setRevealCountdown(null);
    setReveal(null);
    setShowTargetPeek(false);
    setShowHowTo(false);
    setShowStats(false);
    setShowCredits(false);
    setErrorBanner(null);
    setQuery("");
    setStarted(false);

    if (puzzle && puzzle.date !== puzzle.todayIST) {
      skipNextAutoEnterRef.current = true;
      setLoadingDate(true);
      try {
        const res = await fetch("/api/puzzle/today");
        if (res.ok) {
          const json = (await res.json()) as DailyPuzzlePayload;
          setPuzzle(json);
          setWeekStripOverride(json.weekStrip);
        }
      } catch {
        // ignore network error
      } finally {
        setLoadingDate(false);
      }
    }
  }

  async function submitPick(picked: Person) {
    if (!puzzle || !progress || progress.completed || submitting) return;
    const currentPersonId = progress.chainIds[progress.chainIds.length - 1];

    if (isOffline) {
      triggerShake(
        "You appear offline. Reconnect to verify your next connection."
      );
      return;
    }

    setSubmitting(true);
    setErrorBanner(null);

    try {
      const res = await fetch("/api/puzzle/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: puzzle.date,
          currentPersonId,
          guessedPersonId: picked.id,
          chainIds: progress.chainIds,
        }),
      });

      const data = (await res.json()) as GuessApiResponse & { error?: string };

      if (!res.ok) {
        triggerShake(data.error || "Could not check connection right now.");
        return;
      }

      if (!data.valid) {
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate(30);
        }
        setShakingTileId(picked.id);
        setTimeout(() => setShakingTileId(null), 180);
        if (data.alreadyVisited) {
          triggerShake(data.message);
          return;
        }
        const prevWrongIds = progress.disabledPickIds ?? [];
        const alreadyPenalized = prevWrongIds.includes(picked.id);
        if (alreadyPenalized) {
          triggerShake(data.message);
          return;
        }
        const updated: StoredDayProgress = {
          ...progress,
          wrongTries: progress.wrongTries + 1,
          events: [...progress.events, "wrong"],
          disabledPickIds: [...prevWrongIds, picked.id],
        };
        setProgress(updated);
        setProgressMap(saveDayProgress(updated));
        triggerShake(data.message);
        return;
      }

      if (data.link) {
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate(15);
        }
        const nextChain = [...progress.chainIds, picked.id];
        const nextSteps = [
          ...progress.steps,
          {
            fromId: currentPersonId,
            toId: picked.id,
            note: data.link.note,
            nature: data.link.nature,
            year: data.link.year,
            sourceUrl: data.link.sourceUrl,
            verified: data.link.verified,
          },
        ];
        const nextEvents = data.won
          ? ([...progress.events, "link", "finish"] as StoredDayProgress["events"])
          : ([...progress.events, "link"] as StoredDayProgress["events"]);

        const finalScore = data.won
          ? calculateScore({
              par: progress.par,
              linksUsed: nextSteps.length,
              wrongTries: progress.wrongTries,
              undos: progress.undos,
              elapsedSeconds: progress.elapsedSeconds,
            }).score
          : null;

        const prevCast = progress.currentCast ?? puzzle.initialCast;
        const nextHistory = [...(progress.castHistory ?? []), prevCast];
        const rebuiltCast = data.won ? [] : (data.nextCast ?? []);

        const updated: StoredDayProgress = {
          ...progress,
          chainIds: nextChain,
          steps: nextSteps,
          events: nextEvents,
          completed: data.won,
          score: finalScore,
          completedAt: data.won ? new Date().toISOString() : null,
          solvedOnDate: data.won ? puzzle.date === puzzle.todayIST : progress.solvedOnDate,
          currentCast: rebuiltCast,
          castHistory: nextHistory,
          disabledPickIds: [],
        };

        setProgress(updated);
        setProgressMap(saveDayProgress(updated));
        setQuery("");
        setJustLinkedIndex(nextSteps.length - 1);
        setTimeout(() => setJustLinkedIndex(null), 1600);
        setReveal({ link: data.link, won: data.won });
      }
    } catch {
      triggerShake("Network error while checking connection.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleUndo() {
    if (
      !progress ||
      progress.completed ||
      progress.chainIds.length <= 1 ||
      submitting
    ) {
      return;
    }

    const history = progress.castHistory ?? [];
    const restoredCast =
      history.length > 0
        ? history[history.length - 1]
        : (puzzle?.initialCast ?? []);
    const nextHistory = history.slice(0, -1);

    const updated: StoredDayProgress = {
      ...progress,
      chainIds: progress.chainIds.slice(0, -1),
      steps: progress.steps.slice(0, -1),
      undos: progress.undos + 1,
      events: [...progress.events, "undo"],
      currentCast: restoredCast,
      castHistory: nextHistory,
      disabledPickIds: [],
    };

    setProgress(updated);
    setProgressMap(saveDayProgress(updated));
    setErrorBanner(null);
  }

  if (!puzzle || !progress) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center px-6 text-center">
        <h1 className="marquee-text text-5xl">Handshake Chain</h1>
        <p className="mt-3 text-sm text-[var(--muted)]">
          No puzzle is scheduled for today yet. Check back at the next daily reset.
        </p>
      </main>
    );
  }

  const currentPersonId = progress.chainIds[progress.chainIds.length - 1];
  const currentPerson = peopleById.get(currentPersonId) ?? puzzle.personA;
  const dayAccent = getDayAccent(puzzle.date);
  const isTodayCompleted = Boolean(progressMap[puzzle.todayIST]?.completed);

  return (
    <div
      className={`flex min-h-dvh flex-col ${
        started && !progress.completed ? "max-md:h-dvh max-md:overflow-hidden" : ""
      }`}
    >
      {/* Minimal Glass Navigation Header */}
      <header className="sticky top-0 z-30 bg-[var(--background)]/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl md:border-b md:border-[var(--velvet-800)]">
        {/* Mobile Top Bar (48px tall, <= 767px) */}
        <div className="flex h-12 items-center justify-between gap-1.5 px-4 md:hidden">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={goToHome}
              aria-label="Handshake Chain home"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#b45309]/40 bg-gradient-to-br from-[#fef08a] via-[#facc15] to-[#eab308] text-[#181410] shadow-sm"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="7" cy="12" r="3" stroke="currentColor" strokeWidth="2.2" />
                <circle cx="17" cy="12" r="3" stroke="currentColor" strokeWidth="2.2" />
                <path d="M10 12h4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </button>

            <div
              role="timer"
              className={`inline-flex h-9 items-center justify-center gap-1 rounded-xl border px-2.5 font-mono text-xs font-semibold ${
                started && !progress.completed && progress.elapsedSeconds >= 50
                  ? "animate-hc-timer-urgent border-[var(--lobby)] bg-[var(--lobby-soft)] text-[var(--lobby)]"
                  : "border-[var(--velvet-800)] bg-[var(--velvet-900)] text-[var(--foreground)]"
              }`}
            >
              <Timer className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>
                {started
                  ? formatDecimalTimer(progress.elapsedSeconds)
                  : countdown}
              </span>
            </div>

            {started && (
              <span
                className={`inline-flex h-9 items-center rounded-xl border px-2.5 font-mono text-xs font-semibold ${
                  progress.wrongTries > 0
                    ? "border-[var(--lobby)]/40 bg-[var(--lobby-soft)] text-[var(--lobby)]"
                    : "border-[var(--velvet-800)] bg-[var(--velvet-900)] text-[var(--muted)]"
                }`}
              >
                Miss {progress.wrongTries}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex h-9 w-9 items-center justify-center">
              <ThemeToggle />
            </div>
            <button
              type="button"
              onClick={() => setShowStats(true)}
              aria-label="Streak and player profile"
              className="btn-paper inline-flex h-9 min-w-[44px] items-center justify-center gap-1 rounded-xl px-2 font-mono text-xs font-semibold"
            >
              <Flame
                className={`h-3.5 w-3.5 text-[var(--accent)] ${
                  streakPulse ? "animate-hc-flame-pulse" : ""
                }`}
              />
              <span>{stats?.currentStreak ?? 0}</span>
            </button>
            {started && !progress.completed && (
              <button
                type="button"
                onClick={() => setShowMobileMenu((v) => !v)}
                aria-label="Game options"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--velvet-800)] bg-[var(--velvet-925)] text-[var(--foreground)]"
              >
                <MoreVertical className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Mobile Overflow Menu (Reset / Undo / Rules) */}
        {showMobileMenu && started && !progress.completed && (
          <div className="flex items-center justify-end gap-2 border-t border-[var(--velvet-800)] bg-[var(--velvet-925)] px-5 py-2 md:hidden">
            <button
              type="button"
              disabled={progress.chainIds.length <= 1 || submitting}
              onClick={() => {
                handleUndo();
                setShowMobileMenu(false);
              }}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--velvet-800)] px-3 font-mono text-xs font-semibold disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Undo
            </button>
            <button
              type="button"
              onClick={() => {
                setShowMobileMenu(false);
                setShowHowTo(true);
              }}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--velvet-800)] px-3 font-mono text-xs font-semibold"
            >
              Rules
            </button>
          </div>
        )}

        {/* Mobile Route Strip (collapses smoothly when scrolled or searching) */}
        {started && (
          <div
            className={`overflow-hidden bg-[var(--velvet-925)]/90 px-4 transition-all duration-200 md:hidden ${
              mobileScrolled || query.trim().length > 0
                ? "max-h-0 py-0 opacity-0"
                : "flex max-h-12 h-11 items-center opacity-100"
            }`}
          >
            <div className="flex w-full items-center justify-between gap-2 rounded-full border border-[var(--velvet-800)] bg-[var(--velvet-900)] px-3 py-1">
              <span className="truncate text-xs font-bold text-[var(--ticket-accent)]">
                {puzzle.personA.name}
              </span>
              <span className="shrink-0 font-mono text-xs text-[var(--muted)]">
                →
              </span>
              <button
                type="button"
                onClick={() => setShowTargetPeek(true)}
                className="inline-flex min-h-[30px] items-center gap-1 rounded-full bg-[var(--lobby)] px-2.5 py-0.5 text-xs font-semibold text-white"
              >
                <span className="truncate max-w-[130px]">
                  {puzzle.personB.name}
                </span>
                <Search className="h-3 w-3 opacity-85" />
              </button>
            </div>
          </div>
        )}

        {/* Desktop Header (>= 768px) - Unchanged */}
        <div className="mx-auto hidden max-w-[1080px] items-center justify-between gap-2 px-4 py-2.5 md:flex md:h-12 md:py-0 sm:px-6">
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={goToHome}
              className="group inline-flex cursor-pointer items-center text-left focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
              aria-label="Handshake Chain home"
            >
              <BrandMark />
            </button>

            <nav className="hidden items-center gap-5 text-sm font-medium text-[var(--muted)] md:flex">
              <button
                type="button"
                onClick={startPuzzleFlow}
                className="transition hover:text-[var(--foreground)]"
              >
                Today
              </button>
              <a
                href="#schedule-section"
                className="transition hover:text-[var(--foreground)]"
              >
                Week
              </a>
              <button
                type="button"
                onClick={() => setShowHowTo(true)}
                className="transition hover:text-[var(--foreground)]"
              >
                Rules
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {isOffline && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--lobby-soft)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--lobby)]">
                <WifiOff className="h-3 w-3" />
                Offline
              </span>
            )}

            <button
              type="button"
              onClick={() => setShowCredits(true)}
              aria-label="Wikimedia photo credits"
              title="Photo credits"
              className="hidden h-9 w-9 items-center justify-center rounded-xl border border-[var(--velvet-800)] bg-[var(--velvet-925)] text-[var(--foreground)] transition hover:border-[var(--accent)] md:inline-flex"
            >
              <Camera className="h-4 w-4" />
            </button>

            <ThemeToggle />

            <button
              type="button"
              onClick={() => setShowStats(true)}
              aria-label="Streak and player profile"
              className="btn-paper inline-flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-3 font-mono text-xs font-semibold md:h-9"
            >
              <Flame className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>{stats?.currentStreak ?? 0}</span>
              {stats?.weeklyTitle && (
                <Award className="h-3.5 w-3.5 text-[var(--reel)]" />
              )}
            </button>
          </div>
        </div>

        {/* Sleek Active Game Telemetry Bar (Desktop >= 768px) */}
        {started && (
          <div className="hidden border-t border-[var(--velvet-800)] bg-[var(--velvet-925)]/90 px-4 py-2 sm:px-6 md:block">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d97706]/40 bg-[var(--accent)]/18 px-3 py-1 text-xs font-bold text-[var(--ticket-accent)]">
                  <span className="truncate max-w-[130px] sm:max-w-[180px]">
                    {puzzle.personA.name}
                  </span>
                </span>

                <RopeConnector
                  orientation="horizontal"
                  tone="accent"
                  className="w-6 sm:w-8"
                />

                <button
                  type="button"
                  onClick={() => setShowTargetPeek(true)}
                  title="Inspect target"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[var(--lobby)] px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110 md:min-h-0 md:py-1"
                >
                  <span className="truncate max-w-[110px] sm:max-w-[190px]">
                    {puzzle.personB.name}
                  </span>
                  <Search className="h-3 w-3 opacity-85" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div
                  role="timer"
                  aria-label={`Elapsed time ${formatDecimalTimer(progress.elapsedSeconds)}`}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--velvet-800)] bg-[var(--velvet-900)] px-2.5 py-1 font-mono text-xs font-semibold md:min-h-0 ${
                    !progress.completed ? "animate-hc-timer-tick" : ""
                  }`}
                >
                  <Timer className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>{formatDecimalTimer(progress.elapsedSeconds)}</span>
                </div>

                <span
                  className={`inline-flex min-h-[44px] items-center rounded-xl border px-2.5 py-1 font-mono text-xs font-semibold md:min-h-0 ${
                    progress.wrongTries > 0
                      ? "border-[var(--lobby)]/40 bg-[var(--lobby-soft)] text-[var(--lobby)]"
                      : "border-[var(--velvet-800)] bg-[var(--velvet-900)] text-[var(--muted)]"
                  }`}
                >
                  Miss {progress.wrongTries}
                </span>

                {!progress.completed && (
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={progress.chainIds.length <= 1 || submitting}
                    title="Undo last step (-5 pts)"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl border border-[var(--velvet-800)] px-2.5 py-1 font-mono text-xs font-semibold text-[var(--muted)] transition hover:border-[var(--lobby)] hover:text-[var(--lobby)] disabled:cursor-not-allowed disabled:opacity-35 md:min-h-0 md:min-w-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Undo</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* BOTH REVEALED + 3-2-1-GO URGENCY COUNTDOWN IN BETWEEN + LIVE TIMER */}
      {revealCountdown !== null ? (
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-5 py-6 text-center md:px-4 md:py-10">
          {/* Mobile Countdown Card (matches home page box & portrait dimensions) */}
          <div className="studio-card w-full rounded-3xl p-4 text-left md:hidden">
            <div className="flex items-center justify-between gap-2 font-mono text-xs text-[var(--muted)]">
              <span className="font-semibold text-[var(--ticket-accent)]">
                {puzzle.dayNumber
                  ? `DAY ${puzzle.dayNumber}`
                  : `PUZZLE #${puzzle.puzzleNumber}`}
              </span>
              <span>{puzzle.difficulty}</span>
            </div>

            <h2 className="marquee-text mt-1.5 text-xl leading-tight">
              {puzzle.chainTitle}
            </h2>

            <div className="seam my-3.5" />

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
              <div className="animate-hc-reveal flex flex-col items-center">
                <span className="mb-1.5 rounded-full bg-[var(--accent)]/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[var(--ticket-accent)] uppercase">
                  Start
                </span>
                <PortraitAvatar
                  person={puzzle.personA}
                  size="poster"
                  ringTone="accent"
                  className="!h-[152px] !w-[124px] !rounded-[20px]"
                  eager
                />
                <span className="mt-2 text-sm font-bold">
                  {puzzle.personA.name}
                </span>
              </div>

              <div className="flex flex-col items-center justify-center px-1">
                <div className="relative flex items-center justify-center">
                  <span
                    key={`m-ring-${revealCountdown}`}
                    aria-hidden="true"
                    className={`animate-hc-shockwave pointer-events-none absolute h-12 w-12 rounded-full border-2 ${
                      revealCountdown === 1
                        ? "border-[#e11d48]"
                        : revealCountdown === 0
                        ? "border-[#0d9488]"
                        : "border-[#eab308]"
                    }`}
                  />
                  <div
                    key={`m-${revealCountdown}`}
                    className={`animate-hc-countdown marquee-text relative flex h-12 w-12 items-center justify-center rounded-full border-2 text-lg font-bold shadow-xl ${
                      revealCountdown === 3
                        ? "border-[#b45309] bg-gradient-to-br from-[#fef08a] to-[#eab308] text-[#181410]"
                        : revealCountdown === 2
                        ? "border-[#c2410c] bg-gradient-to-br from-[#fdba74] to-[#ea580c] text-[#181410]"
                        : revealCountdown === 1
                        ? "border-[#9f1239] bg-gradient-to-br from-[#fb7185] to-[#e11d48] text-white"
                        : "border-[#0f766e] bg-gradient-to-br from-[#5eead4] to-[#0d9488] text-white"
                    }`}
                  >
                    {revealCountdown > 0 ? revealCountdown : "GO!"}
                  </div>
                </div>
              </div>

              <div className="animate-hc-reveal flex flex-col items-center">
                <span className="mb-1.5 rounded-full bg-[var(--lobby-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[var(--lobby)] uppercase">
                  Target
                </span>
                <PortraitAvatar
                  person={puzzle.personB}
                  size="poster"
                  ringTone="danger"
                  className="!h-[152px] !w-[124px] !rounded-[20px]"
                  ripple
                  eager
                />
                <span className="mt-2 text-sm font-bold text-[var(--lobby)]">
                  {puzzle.personB.name}
                </span>
              </div>
            </div>
          </div>

          {/* Desktop Countdown Card (>= 768px) - Unchanged */}
          <div className="studio-card hidden w-full rounded-3xl p-6 sm:p-10 md:block">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)]/15 px-3 py-1 font-mono text-xs font-semibold text-[var(--ticket-accent)]">
                <Sparkles className="h-3.5 w-3.5" />
                {puzzle.chainTitle}
              </span>
              <span className="animate-hc-timer-tick inline-flex items-center gap-1.5 rounded-full border border-[var(--velvet-800)] bg-[var(--velvet-900)] px-3 py-1 font-mono text-xs font-bold">
                <Timer className="h-3.5 w-3.5 text-[var(--lobby)]" />
                {formatDecimalTimer(progress.elapsedSeconds)}
              </span>
            </div>

            <div className="mt-8 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-6">
              {/* Person A Revealed */}
              <div className="animate-hc-reveal flex flex-col items-center">
                <span className="mb-2 rounded-full bg-[var(--accent)]/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[var(--ticket-accent)] uppercase">
                  Start
                </span>
                <PortraitAvatar
                  person={puzzle.personA}
                  size="poster"
                  ringTone="accent"
                  className="max-md:!h-[136px] max-md:!w-[110px]"
                  eager
                />
                <span className="mt-2.5 text-sm font-bold sm:text-base">
                  {puzzle.personA.name}
                </span>
              </div>

              {/* 3-2-1-GO Urgent Shockwave Countdown In Between */}
              <div className="flex flex-col items-center justify-center px-1 py-2 sm:px-3">
                <div className="relative flex items-center justify-center">
                  <span
                    key={`ring-${revealCountdown}`}
                    aria-hidden="true"
                    className={`animate-hc-shockwave pointer-events-none absolute h-14 w-14 rounded-full border-2 sm:h-20 sm:w-20 ${
                      revealCountdown === 1
                        ? "border-[#e11d48]"
                        : revealCountdown === 0
                        ? "border-[#0d9488]"
                        : "border-[#eab308]"
                    }`}
                  />
                  <div
                    key={revealCountdown}
                    className={`animate-hc-countdown marquee-text relative flex h-14 w-14 items-center justify-center rounded-full border-2 text-xl font-bold shadow-xl sm:h-20 sm:w-20 sm:text-3xl ${
                      revealCountdown === 3
                        ? "border-[#b45309] bg-gradient-to-br from-[#fef08a] to-[#eab308] text-[#181410]"
                        : revealCountdown === 2
                        ? "border-[#c2410c] bg-gradient-to-br from-[#fdba74] to-[#ea580c] text-[#181410]"
                        : revealCountdown === 1
                        ? "border-[#9f1239] bg-gradient-to-br from-[#fb7185] to-[#e11d48] text-white"
                        : "border-[#0f766e] bg-gradient-to-br from-[#5eead4] to-[#0d9488] text-white"
                    }`}
                  >
                    {revealCountdown > 0 ? revealCountdown : "GO!"}
                  </div>
                </div>
              </div>

              {/* Person B Revealed Simultaneously */}
              <div className="animate-hc-reveal flex flex-col items-center">
                <span className="mb-2 rounded-full bg-[var(--lobby-soft)] px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[var(--lobby)] uppercase">
                  Target
                </span>
                <PortraitAvatar
                  person={puzzle.personB}
                  size="poster"
                  ringTone="danger"
                  className="max-md:!h-[136px] max-md:!w-[110px]"
                  ripple
                  eager
                />
                <span className="mt-2.5 text-sm font-bold text-[var(--lobby)] sm:text-base">
                  {puzzle.personB.name}
                </span>
              </div>
            </div>
          </div>
        </main>
      ) : !started ? (
        /* CLEAN MINIMAL STUDIO HOME VIEW */
        <>
          {/* Mobile Intro View (<= 767px) */}
          <main className="flex min-h-[calc(100dvh-3rem)] flex-1 flex-col justify-between gap-3 px-5 pt-3 pb-[max(16px,env(safe-area-inset-bottom))] md:hidden">
            {isTodayCompleted && puzzle.tomorrowPreview ? (
              <>
              <section
                aria-label="Tomorrow's Mystery Preview"
                className="studio-card rounded-3xl p-4"
              >
                <div className="flex h-9 w-full items-center justify-between rounded-full bg-[var(--accent)]/15 px-4 text-xs font-bold text-[var(--ticket-accent)]">
                  <span className="truncate">{puzzle.tomorrowPreview.chainTitle}</span>
                  <span className="shrink-0 font-mono">{puzzle.tomorrowPreview.difficulty}</span>
                </div>

                <div className="mt-5 grid grid-cols-[1fr_40px_1fr] items-center gap-2 text-center">
                  <div className="flex flex-col items-center">
                    <span className="mb-1.5 font-mono text-[10px] font-semibold text-[var(--ticket-accent)] uppercase">
                      Start
                    </span>
                    <PortraitAvatar
                      person={puzzle.tomorrowPreview.startPerson}
                      size="poster"
                      ringTone="accent"
                      className="!h-[160px] !w-[130px] !rounded-[20px]"
                      eager
                    />
                    <span className="mt-2 text-base font-medium">
                      {puzzle.tomorrowPreview.startPerson.name}
                    </span>
                  </div>

                  <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--velvet-800)] bg-[var(--velvet-900)] font-mono text-xs font-bold text-[var(--muted)]">
                    →
                  </div>

                  <div className="flex flex-col items-center">
                    <span className="mb-1.5 font-mono text-[10px] font-semibold text-[var(--muted)] uppercase">
                      Target
                    </span>
                    <div className="flex h-[160px] w-[130px] items-center justify-center rounded-[20px] border-2 border-dashed border-[var(--lobby)]/50 text-3xl font-bold text-[var(--lobby)]">
                      ?
                    </div>
                    <span className="mt-2 text-base font-medium text-[var(--muted)]">
                      Locked
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex min-h-[64px] flex-col justify-center rounded-2xl border border-[var(--velvet-800)] bg-[var(--velvet-900)]/70 px-4 py-3 text-center text-xs text-[var(--muted)]">
                  Unlocks in {countdown}
                </div>
              </section>

              {activeWeekStrip && (
                <div className="mt-1 pb-20">
                  <ChallengeCalendar
                    weekStrip={activeWeekStrip}
                    selectedDate={puzzle.date}
                    todayIST={puzzle.todayIST}
                    firstPuzzleDateIST={puzzle.firstPuzzleDateIST}
                    resetTimeIST={puzzle.resetTimeIST}
                    progressMap={progressMap}
                    loadingWeek={loadingWeek}
                    onSelectDate={handleSelectDate}
                    onChangeWeek={handleChangeWeek}
                  />
                </div>
              )}
              </>
            ) : (
              <>
                <div className="my-auto flex flex-col gap-4">
                <section
                  aria-label="Today's Mystery Chain"
                  className="studio-card rounded-3xl p-4"
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-xs text-[var(--muted)]">
                    <span className="font-semibold text-[var(--ticket-accent)]">
                      {puzzle.dayNumber
                        ? `DAY ${puzzle.dayNumber}`
                        : `PUZZLE #${puzzle.puzzleNumber}`}
                    </span>
                    <span>{puzzle.difficulty}</span>
                  </div>

                  <h2 className="marquee-text mt-1.5 text-xl leading-tight">
                    {puzzle.chainTitle}
                  </h2>

                  <div className="seam my-3.5" />

                  <div className="grid grid-cols-[1fr_32px_1fr] items-center gap-2 text-center">
                    <div className="flex flex-col items-center">
                      <span className="mb-1.5 rounded-full bg-[var(--accent)]/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ticket-accent)] uppercase">
                        Start
                      </span>
                      <PortraitAvatar
                        person={puzzle.personA}
                        size="poster"
                        ringTone="accent"
                        className="!h-[152px] !w-[124px] !rounded-[20px]"
                        eager
                      />
                      <span className="mt-2 text-sm font-bold">
                        {puzzle.personA.name}
                      </span>
                    </div>

                    <div className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--velvet-800)] bg-[var(--velvet-900)] font-mono text-xs font-bold text-[var(--muted)]">
                      →
                    </div>

                    <div className="flex flex-col items-center">
                      <span className="mb-1.5 inline-flex items-center gap-1 rounded-full bg-[var(--velvet-900)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--muted)] uppercase">
                        <Lock className="h-2.5 w-2.5" />
                        Target
                      </span>
                      <div
                        className="flex h-[152px] w-[124px] items-center justify-center rounded-[20px] border border-dashed border-[var(--lobby)]/45 text-4xl font-bold text-[var(--lobby)]"
                        style={{
                          backgroundImage:
                            "repeating-linear-gradient(-45deg, rgba(234,179,8,0.08), rgba(234,179,8,0.08) 10px, transparent 10px, transparent 20px)",
                        }}
                      >
                        ?
                      </div>
                      <span className="mt-2 text-sm font-semibold text-[var(--muted)]">
                        Locked
                      </span>
                    </div>
                  </div>

                  {/* Play Button directly below the portraits */}
                  <button
                    type="button"
                    onClick={startPuzzleFlow}
                    style={{
                      backgroundColor: "#EAB308",
                      color: "#181410",
                    }}
                    className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-[28px] text-base font-bold tracking-tight transition active:scale-[0.98]"
                  >
                    <Play className="h-5 w-5 fill-current" />
                    {progress.steps.length > 0 || progress.wrongTries > 0
                      ? "Resume chain"
                      : "Start chain"}
                  </button>
                </section>

                {/* Week Section directly below Play Button */}
                {activeWeekStrip && (
                  <div className="mt-1">
                    <ChallengeCalendar
                      weekStrip={activeWeekStrip}
                      selectedDate={puzzle.date}
                      todayIST={puzzle.todayIST}
                      firstPuzzleDateIST={puzzle.firstPuzzleDateIST}
                      resetTimeIST={puzzle.resetTimeIST}
                      progressMap={progressMap}
                      loadingWeek={loadingWeek}
                      onSelectDate={handleSelectDate}
                      onChangeWeek={handleChangeWeek}
                    />
                  </div>
                )}
                </div>
              </>
            )}
          </main>

          {/* Desktop Home View (>= 768px) - Unchanged */}
          <main className="mx-auto hidden w-full max-w-6xl flex-1 flex-col gap-5 px-4 pt-4 pb-[calc(5.25rem+env(safe-area-inset-bottom))] sm:gap-10 sm:px-6 sm:py-12 md:flex md:pb-12">
            {puzzle.activeDateOverride && (
              <div className="rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-4 py-2.5 font-mono text-xs font-semibold text-[var(--accent)]">
                Previewing scheduled date {puzzle.date}
              </div>
            )}

            <div className="grid items-center gap-4 md:grid-cols-[1.08fr_0.92fr] md:gap-10">
              {/* Left Minimal Editorial Hero: compact 1-line on mobile below card, full headline on desktop */}
              <div className="order-2 md:order-1">
                <h1 className="marquee-text text-center text-lg leading-tight tracking-tight text-[var(--muted)] md:text-left md:text-5xl md:leading-[1.02] md:text-[var(--foreground)] lg:text-[4.25rem]">
                  Connect the{" "}
                  <span className="text-[var(--ticket-accent)] md:block md:text-[var(--accent)]">
                    unconnectable.
                  </span>
                </h1>

                <div className="mt-6 hidden flex-wrap items-center gap-5 text-sm font-medium md:flex">
                  <button
                    type="button"
                    onClick={() => setShowHowTo(true)}
                    className="text-[var(--foreground)] underline decoration-[var(--ticket-edge)] underline-offset-4 transition hover:text-[var(--accent)]"
                  >
                    Rules
                  </button>
                  <span className="text-[var(--velvet-700)]">/</span>
                  <button
                    type="button"
                    onClick={() => setShowStats(true)}
                    className="inline-flex items-center gap-1.5 text-[var(--muted)] transition hover:text-[var(--foreground)]"
                  >
                    <BarChart3 className="h-4 w-4 text-[var(--accent)]" />
                    Streak {stats?.currentStreak ?? 0}
                  </button>
                </div>
              </div>

              {/* Right Clean Bento Card (First & Above the Fold on Mobile) */}
              <div className="order-1 md:order-2">
            {isTodayCompleted && puzzle.tomorrowPreview ? (
              <section
                aria-label="Tomorrow's Mystery Preview"
                className="studio-card rounded-3xl p-4 sm:p-7"
              >
                <div className="flex items-center justify-between gap-2 font-mono text-xs text-[var(--muted)]">
                  <span className="font-semibold text-[var(--ticket-accent)] uppercase">
                    Tomorrow&apos;s Challenge
                  </span>
                  <span>{puzzle.tomorrowPreview.difficulty}</span>
                </div>

                <h2 className="marquee-text mt-2 text-2xl leading-tight sm:text-3xl">
                  {puzzle.tomorrowPreview.chainTitle}
                </h2>

                <div className="seam my-5" />

                <div className="grid grid-cols-2 items-center gap-4">
                  <div className="flex flex-col items-center text-center">
                    <span className="mb-2 rounded-full bg-[var(--accent)]/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ticket-accent)] uppercase">
                      Start
                    </span>
                    <PortraitAvatar
                      person={puzzle.tomorrowPreview.startPerson}
                      size="poster"
                      ringTone="accent"
                      eager
                    />
                    <span className="mt-2.5 text-sm font-bold">
                      {puzzle.tomorrowPreview.startPerson.name}
                    </span>
                  </div>

                  <div className="flex flex-col items-center text-center">
                    <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-[var(--velvet-900)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--muted)] uppercase">
                      <Lock className="h-3 w-3" />
                      Target
                    </span>
                    <div
                      className="flex h-[clamp(8.25rem,38vw,12rem)] w-[clamp(6.75rem,31vw,10rem)] flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--lobby)]/45 text-[var(--lobby)]"
                      style={{
                        backgroundImage:
                          "repeating-linear-gradient(-45deg, rgba(234,179,8,0.08), rgba(234,179,8,0.08) 10px, transparent 10px, transparent 20px)",
                      }}
                    >
                      <span className="marquee-text text-5xl font-bold opacity-85">
                        ?
                      </span>
                    </div>
                    <span className="mt-2.5 text-sm font-semibold text-[var(--muted)]">
                      Locked
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled
                  className="mt-6 inline-flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-full border border-[var(--ticket-edge)] bg-[var(--velvet-900)] py-4 font-mono text-sm font-bold text-[var(--muted)] opacity-85"
                >
                  <Lock className="h-4 w-4" />
                  Unlocks in {countdown}
                </button>
              </section>
            ) : (
              <section
                aria-label="Today's Mystery Chain"
                className="studio-card rounded-3xl p-4 sm:p-7"
              >
                <div className="flex items-center justify-between gap-2 font-mono text-xs text-[var(--muted)]">
                  <span className="font-semibold text-[var(--ticket-accent)]">
                    {puzzle.dayNumber ? `DAY ${puzzle.dayNumber}` : `PUZZLE #${puzzle.puzzleNumber}`}
                  </span>
                  <span>{puzzle.difficulty}</span>
                </div>

                <h2 className="marquee-text mt-2 text-2xl leading-tight sm:text-3xl">
                  {puzzle.chainTitle}
                </h2>

                <div className="seam my-5" />

                <div className="grid grid-cols-2 items-center gap-4">
                  <div className="flex flex-col items-center text-center">
                    <span className="mb-2 rounded-full bg-[var(--accent)]/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ticket-accent)] uppercase">
                      Start
                    </span>
                    <PortraitAvatar
                      person={puzzle.personA}
                      size="poster"
                      ringTone="accent"
                      eager
                    />
                    <span className="mt-2.5 text-sm font-bold">
                      {puzzle.personA.name}
                    </span>
                  </div>

                  <div className="flex flex-col items-center text-center">
                    <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-[var(--velvet-900)] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--muted)] uppercase">
                      <Lock className="h-3 w-3" />
                      Target
                    </span>
                    <div
                      className="flex h-[clamp(8.25rem,38vw,12rem)] w-[clamp(6.75rem,31vw,10rem)] flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--lobby)]/45 text-[var(--lobby)]"
                      style={{
                        backgroundImage:
                          "repeating-linear-gradient(-45deg, rgba(234,179,8,0.08), rgba(234,179,8,0.08) 10px, transparent 10px, transparent 20px)",
                      }}
                    >
                      <span className="marquee-text text-5xl font-bold opacity-85">
                        ?
                      </span>
                    </div>
                    <span className="mt-2.5 text-sm font-semibold text-[var(--muted)]">
                      Locked
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={startPuzzleFlow}
                  style={{
                    backgroundColor: "#EAB308",
                    color: "#181410",
                  }}
                  className="btn-play-pill mt-5 inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-full py-3.5 text-lg font-bold tracking-tight"
                >
                  <Play className="h-5 w-5 fill-current" />
                  {progress.steps.length > 0 || progress.wrongTries > 0
                    ? "Resume"
                    : "Play"}
                </button>

                <div className="mt-3 text-center font-mono text-[11px] text-[var(--muted)]">
                  Next in {countdown}
                </div>
              </section>
            )}
              </div>
            </div>

            {activeWeekStrip && (
              <div className="hidden md:block">
                <ChallengeCalendar
                  weekStrip={activeWeekStrip}
                  selectedDate={puzzle.date}
                  todayIST={puzzle.todayIST}
                  firstPuzzleDateIST={puzzle.firstPuzzleDateIST}
                  resetTimeIST={puzzle.resetTimeIST}
                  progressMap={progressMap}
                  loadingWeek={loadingWeek}
                  onSelectDate={handleSelectDate}
                  onChangeWeek={handleChangeWeek}
                />
              </div>
            )}
          </main>

          {/* Fixed Bottom Mobile Tab Bar: Today / Week / Rules (shown on mobile only when today is completed) */}
          {isTodayCompleted && (
            <nav
              aria-label="Mobile navigation"
              className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-[var(--velvet-800)] bg-[var(--background)]/95 px-2 pt-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom))] backdrop-blur-xl md:hidden"
            >
              <button
                type="button"
                onClick={startPuzzleFlow}
                className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold text-[var(--foreground)] active:bg-[var(--velvet-900)]"
              >
                <Play className="h-4 w-4 text-[var(--ticket-accent)]" />
                <span>Today</span>
              </button>
              <button
                type="button"
                onClick={() => setShowStats(true)}
                className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold text-[var(--muted)] active:bg-[var(--velvet-900)]"
              >
                <CalendarDays className="h-4 w-4" />
                <span>Week</span>
              </button>
              <button
                type="button"
                onClick={() => setShowHowTo(true)}
                className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold text-[var(--muted)] active:bg-[var(--velvet-900)]"
              >
                <HelpCircle className="h-4 w-4" />
                <span>Rules</span>
              </button>
            </nav>
          )}
        </>
      ) : (
        /* ACTIVE DAILY GAMEPLAY VIEW (Sidebar + Dark Hero Card + Search/Grid + Schedule) */
        <div
          className={`relative flex flex-1 ${
            !progress.completed ? "max-md:min-h-0 max-md:overflow-hidden" : ""
          }`}
        >
          {/* Desktop Left Sidebar: YOUR CHAIN (mirrors filmlink.in aside) */}
          <aside
            aria-label="Your chain sidebar"
            className="hidden w-[275px] shrink-0 border-r-2 border-[var(--velvet-800)] bg-[var(--velvet-925)] p-4 md:block"
          >
            <div className="sticky top-[116px]">
              <div className="mb-3 flex items-center justify-between">
                <span className="font-mono text-xs font-bold tracking-wider text-[var(--muted)] uppercase">
                  Your Chain
                </span>
                <span className="rounded bg-[var(--velvet-800)] px-2 py-0.5 font-mono text-[11px] font-bold">
                  {progress.steps.length}{" "}
                  {progress.steps.length === 1 ? "link" : "links"}
                </span>
              </div>

              <ol className="relative space-y-2.5 before:absolute before:top-4 before:bottom-4 before:left-[15px] before:w-0.5 before:border-l-2 before:border-dashed before:border-[var(--muted)]/40">
                {progress.chainIds.map((personId, idx) => {
                  const person = peopleById.get(personId);
                  if (!person) return null;
                  const isCurrent =
                    !progress.completed && idx === progress.chainIds.length - 1;
                  const isTarget =
                    progress.completed && personId === puzzle.personB.id;
                  const stepBefore = idx > 0 ? progress.steps[idx - 1] : null;

                  return (
                    <li
                      key={personId}
                      className={`relative rounded-xl border-2 py-2.5 pr-3 pl-8 transition ${
                        isTarget
                          ? "border-[var(--lobby)] bg-[var(--lobby-soft)]"
                          : isCurrent
                          ? "border-[var(--accent)] bg-[var(--accent)]/15"
                          : idx === 0
                          ? "border-[var(--accent)]/50 bg-[var(--velvet-900)]"
                          : "border-[var(--reel)]/50 bg-[var(--reel-soft)]"
                      }`}
                    >
                      <span
                        className={`absolute top-3.5 left-2.5 h-2.5 w-2.5 rounded-full border border-[var(--ticket-edge)] ${
                          isTarget
                            ? "bg-[var(--lobby)]"
                            : isCurrent || idx === 0
                            ? "bg-[var(--accent)]"
                            : "bg-[var(--reel)]"
                        }`}
                      />
                      <div className="truncate text-sm font-bold">
                        {person.name}
                      </div>
                      {stepBefore && (
                        <div className="mt-0.5 truncate font-mono text-[10px] text-[var(--muted)]">
                          {stepBefore.note}
                          {stepBefore.year ? ` (${stepBefore.year})` : ""}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
          </aside>

          {/* Main Game Canvas */}
          <main className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col gap-3 px-4 pt-2 pb-0 max-md:min-h-0 max-md:overflow-hidden md:gap-6 md:px-4 md:pt-6 md:pb-12">
            {/* Mobile Horizontal Chain Strip (collapses when search is active) */}
            {!progress.completed && (
              <section
                aria-label="Your current chain"
                className={`shrink-0 items-center justify-between gap-2 overflow-hidden rounded-2xl border border-[var(--velvet-800)] bg-[var(--velvet-925)] px-3 transition-all duration-300 ease-out md:hidden ${
                  query.trim().length > 0
                    ? "hidden"
                    : "flex h-12"
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto px-1 py-1.5">
                  {progress.chainIds.map((personId, idx) => {
                    const person = peopleById.get(personId);
                    if (!person) return null;
                    const isNewest = idx === progress.chainIds.length - 1;
                    return (
                      <div key={personId} className="flex shrink-0 items-center gap-2">
                        {idx > 0 && (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                        )}
                        <div
                          className={
                            isNewest && justLinkedIndex !== null
                              ? "animate-hc-node-pop"
                              : ""
                          }
                        >
                          <PortraitAvatar
                            person={person}
                            size="sm"
                            ringTone={isNewest ? "accent" : "success"}
                            className="!h-7 !w-7 !rounded-full"
                          />
                        </div>
                      </div>
                    );
                  })}
                  <div ref={mobileChainEndRef} className="w-1 shrink-0" />
                </div>
                <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--muted)]">
                  {progress.steps.length}{" "}
                  {progress.steps.length === 1 ? "link" : "links"}
                </span>
              </section>
            )}

            {/* Win Scorecard & Animated Chain Completion */}
            {progress.completed ? (
              <WinPanel
                key={progress.date}
                progress={progress}
                peopleById={peopleById}
                completionMessage={puzzle.completionMessage}
                difficulty={puzzle.difficulty}
                currentStreak={stats?.currentStreak ?? 0}
                weeklyTitle={stats?.weeklyTitle ?? null}
                resetTimeIST={puzzle.resetTimeIST}
                tomorrowPreview={puzzle.tomorrowPreview}
              />
            ) : (
              <>
                {/* Mobile Scrollable Grid Area (<= 767px) */}
                <div className="flex min-h-0 flex-1 flex-col md:hidden">
                  {/* Compact Current Person Pill (smooth CSS grid-row reveal) */}
                  <div
                    className={`grid shrink-0 transition-[grid-template-rows,opacity,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      mobileScrolled || query.trim().length > 0
                        ? "mb-2 grid-rows-[1fr] opacity-100"
                        : "mb-0 grid-rows-[0fr] opacity-0"
                    }`}
                  >
                    <div className="overflow-hidden">
                      <div className="flex h-10 items-center justify-between rounded-2xl border border-[#d97706]/50 bg-[var(--accent)]/15 px-3">
                        <div className="flex min-w-0 items-center gap-2">
                          <PortraitAvatar
                            person={currentPerson}
                            size="sm"
                            ringTone="accent"
                            className="!h-7 !w-7 !rounded-full"
                          />
                          <span className="truncate text-sm font-bold text-[var(--foreground)]">
                            {currentPerson.name}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--ticket-accent)]">
                          {progress.chainIds.length === 1
                            ? "Origin"
                            : `Step ${progress.steps.length}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Full Current Person Row + Heading (smooth CSS grid-row collapse) */}
                  <div
                    className={`grid shrink-0 transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      mobileScrolled || query.trim().length > 0
                        ? "grid-rows-[0fr] opacity-0"
                        : "grid-rows-[1fr] opacity-100"
                    }`}
                  >
                    <div className="overflow-hidden">
                      <section
                        aria-label="Current active person mobile"
                        className="flex items-center gap-3 rounded-2xl border border-[var(--velvet-800)] bg-[var(--velvet-925)] p-2.5"
                      >
                        <PortraitAvatar
                          person={currentPerson}
                          size="md"
                          ringTone="accent"
                          ripple={justLinkedIndex !== null}
                          className="!h-[60px] !w-[54px] !rounded-xl"
                          eager
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-[var(--accent)]/18 px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--ticket-accent)]">
                              {progress.chainIds.length === 1
                                ? "Origin"
                                : `Step ${progress.steps.length}`}
                            </span>
                            <span className="rounded-full border border-[var(--velvet-800)] px-2 py-0.5 font-mono text-[10px] text-[var(--muted)]">
                              {puzzle.difficulty}
                            </span>
                          </div>
                          <h1 className="marquee-text mt-0.5 truncate text-lg font-bold leading-tight text-[var(--foreground)]">
                            {currentPerson.name}
                          </h1>
                          <p className="line-clamp-1 text-[11px] text-[var(--muted)]">
                            {currentPerson.short_description}
                          </p>
                        </div>
                      </section>

                      <h2 className="marquee-text mt-2 mb-2 text-[17px] leading-tight">
                        Who met {currentPerson.name}?
                      </h2>
                    </div>
                  </div>

                  {query.trim().length > 0 && (
                    <div className="mb-2 shrink-0 font-mono text-xs text-[var(--muted)]">
                      {displayPeople.length}{" "}
                      {displayPeople.length === 1 ? "result" : "results"} for{" "}
                      &ldquo;{query.trim()}&rdquo;
                    </div>
                  )}

                  {errorBanner && (
                    <div
                      key={`m-err-${errorBannerKey}`}
                      role="alert"
                      className="animate-hc-error-fade mb-2 flex shrink-0 items-center gap-2 rounded-xl border-2 border-[var(--lobby)] bg-[var(--lobby-soft)] px-3 py-2 text-xs font-bold text-[var(--lobby)]"
                    >
                      <XCircle className="h-4 w-4 shrink-0" />
                      <span>{errorBanner}</span>
                    </div>
                  )}

                  <div
                    onScroll={(e) => {
                      const top = e.currentTarget.scrollTop;
                      if (!mobileScrolled && top > 20) {
                        setMobileScrolled(true);
                      } else if (mobileScrolled && top < 6) {
                        setMobileScrolled(false);
                      }
                    }}
                    className="min-h-0 flex-1 overflow-y-auto px-0.5 pt-0.5 pb-[calc(82px+env(safe-area-inset-bottom))]"
                  >
                  {mobileDisplayPeople.length === 0 ? (
                    <div className="rounded-xl border-2 border-dashed border-[var(--velvet-800)] p-6 text-center text-sm text-[var(--muted)]">
                      No matching figures found.
                    </div>
                  ) : (
                    <ul className="grid grid-cols-4 gap-x-2 gap-y-2.5">
                      {mobileDisplayPeople.map((res, idx) => {
                        const p = res.person;
                        const isHighlighted =
                          query.trim().length > 0 && idx === safeActiveIndex;
                        const isTargetCandidate = p.id === puzzle.personB.id;
                        const isDisabled = submitting || disabledSet.has(p.id);
                        const isShaking = shakingTileId === p.id;

                        return (
                          <li key={p.id}>
                            <button
                              type="button"
                              disabled={isDisabled}
                              onClick={() => submitPick(p)}
                              title={p.name}
                              className={`group relative flex min-h-[44px] w-full flex-col items-center text-center transition duration-100 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40 ${
                                isShaking ? "animate-hc-tile-shake" : ""
                              }`}
                            >
                              <span
                                className={`relative block aspect-square w-full overflow-hidden rounded-[12px] border-2 ${
                                  isHighlighted
                                    ? "border-[var(--accent)]"
                                    : isTargetCandidate
                                    ? "border-[var(--lobby)]"
                                    : "border-transparent"
                                }`}
                              >
                                {isTargetCandidate && (
                                  <span className="absolute top-1 right-1 z-10 rounded bg-[var(--lobby)] px-1 py-0.5 font-mono text-[7px] font-bold text-white uppercase shadow">
                                    Target
                                  </span>
                                )}
                                <PortraitAvatar
                                  person={p}
                                  size="tile"
                                  mutedFallback
                                  className="!rounded-[10px] !ring-0"
                                />
                              </span>
                              <span className="mt-1 line-clamp-1 w-full text-[11px] font-medium leading-tight text-[var(--foreground)]">
                                {p.name}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  </div>

                  {/* Sticky Mobile Search Pill with Scrim + visualViewport keyboard support */}
                  <div
                    style={{
                      bottom: `max(${12 + keyboardInset}px, calc(env(safe-area-inset-bottom) + ${keyboardInset}px))`,
                    }}
                    className="pointer-events-none fixed inset-x-0 z-30 bg-gradient-to-t from-[var(--background)] via-[var(--background)]/90 to-transparent px-4 pt-4 md:hidden"
                  >
                    <div className="pointer-events-auto relative mx-auto max-w-md">
                      <Search
                        className={`pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 ${
                          query.trim().length > 0
                            ? "text-[var(--accent)]"
                            : "text-[var(--muted)]"
                        }`}
                      />
                      <input
                        ref={mobileSearchInputRef}
                        type="text"
                        aria-label={`Search someone who met ${currentPerson.name}`}
                        placeholder="Search"
                        value={query}
                        disabled={submitting}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setActiveIndex(0);
                        }}
                        className={`h-12 w-full rounded-[28px] border pr-11 pl-11 text-base text-[var(--foreground)] shadow-lg focus:outline-none ${
                          query.trim().length > 0
                            ? "border-[var(--accent)] bg-[#3a2a10]/95 placeholder:text-[var(--accent)]/70"
                            : "border-[var(--velvet-800)] bg-[var(--velvet-900)] placeholder:text-[var(--muted)] focus:border-[var(--accent)]"
                        }`}
                      />
                      {query.trim().length > 0 ? (
                        <button
                          type="button"
                          aria-label="Clear search"
                          onClick={() => {
                            setQuery("");
                            setActiveIndex(0);
                          }}
                          className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[var(--accent)] hover:bg-white/10"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      ) : submitting ? (
                        <Loader2 className="absolute top-1/2 right-4 h-4 w-4 -translate-y-1/2 animate-spin text-[var(--accent)]" />
                      ) : null}
                    </div>
                  </div>
                </div>

                {/* Desktop Hero + Grid (>= 768px) - Unchanged */}
                <div className="hidden md:flex md:flex-col md:gap-6">
                {/* Dark Blurred-Backdrop Active Person Hero Card (matches Sonu Sood hero card) */}
                <section
                  aria-label="Current active person"
                  className="studio-card relative overflow-hidden rounded-3xl border border-[var(--velvet-800)] shadow-xl md:min-h-[300px]"
                >
                  {currentPerson.image_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={currentPerson.image_url}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-15 blur-md"
                    />
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[var(--velvet-925)]/35 to-[var(--velvet-950)]/90" />

                  <div className="relative z-10 flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:p-7 md:min-h-[300px]">
                    <PortraitAvatar
                      person={currentPerson}
                      size="poster"
                      ringTone={progress.chainIds.length === 1 ? "accent" : "success"}
                      ripple={justLinkedIndex !== null}
                      eager
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex h-7 items-center rounded-full bg-[var(--accent)]/18 px-3 font-mono text-[11px] font-semibold text-[var(--ticket-accent)]">
                          {progress.chainIds.length === 1
                            ? "Origin"
                            : `Step ${progress.steps.length}`}
                        </span>
                        <span className="inline-flex h-7 items-center rounded-full border border-[var(--velvet-800)] px-3 font-mono text-[11px] text-[var(--muted)]">
                          {puzzle.difficulty}
                        </span>
                      </div>

                      <h1 className="marquee-text mt-3 text-4xl font-bold leading-none text-[var(--foreground)] sm:text-5xl md:text-[56px]">
                        {currentPerson.name}
                      </h1>

                      <p className="mt-2.5 max-w-xl text-sm text-[var(--muted)] md:text-base">
                        {currentPerson.short_description}
                      </p>
                    </div>
                  </div>
                </section>

                {/* 3-Column Cast Portrait Grid + Pinned Search Box above Mobile Keyboard */}
                <section
                  aria-label="Search next verified connection"
                  className={shakeActive ? "animate-hc-shake" : ""}
                >
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <h2 className="marquee-text text-xl sm:text-2xl md:text-[28px]">
                      Who met {currentPerson.name}?
                    </h2>

                    {/* Search box: fixed at bottom above keyboard on mobile, inline 360x52 on md+ */}
                    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--velvet-800)] bg-[var(--background)]/95 px-4 py-2.5 pb-[calc(0.65rem+env(safe-area-inset-bottom))] backdrop-blur-xl md:static md:w-[360px] md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
                      <div className="relative mx-auto max-w-4xl">
                        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
                        <input
                          ref={searchInputRef}
                          type="text"
                          aria-label={`Search someone who met ${currentPerson.name}`}
                          placeholder="Search name or alias..."
                          value={query}
                          disabled={submitting}
                          onChange={(e) => {
                            setQuery(e.target.value);
                            setActiveIndex(0);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "ArrowDown") {
                              e.preventDefault();
                              setActiveIndex((i) =>
                                Math.min(
                                  i + 1,
                                  Math.max(0, displayPeople.length - 1)
                                )
                              );
                            } else if (e.key === "ArrowUp") {
                              e.preventDefault();
                              setActiveIndex((i) => Math.max(0, i - 1));
                            } else if (
                              e.key === "Enter" &&
                              displayPeople[safeActiveIndex] &&
                              !disabledSet.has(
                                displayPeople[safeActiveIndex].person.id
                              )
                            ) {
                              e.preventDefault();
                              submitPick(displayPeople[safeActiveIndex].person);
                            }
                          }}
                          className="min-h-[44px] w-full rounded-full border-2 border-[var(--velvet-800)] bg-[var(--velvet-900)] py-2 pr-10 pl-10 text-base text-[var(--foreground)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none md:h-[52px] md:text-sm"
                        />
                        {submitting && (
                          <Loader2 className="absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 animate-spin text-[var(--accent)]" />
                        )}
                      </div>
                    </div>
                  </div>

                  {errorBanner && (
                    <div
                      key={`d-err-${errorBannerKey}`}
                      role="alert"
                      className="animate-hc-error-fade mb-3 flex items-center gap-2 rounded-xl border-2 border-[var(--lobby)] bg-[var(--lobby-soft)] px-4 py-2.5 text-xs font-bold text-[var(--lobby)]"
                    >
                      <XCircle className="h-4 w-4 shrink-0" />
                      <span>{errorBanner}</span>
                    </div>
                  )}

                  {displayPeople.length === 0 ? (
                    <div className="rounded-xl border-2 border-dashed border-[var(--velvet-800)] p-6 text-center text-sm text-[var(--muted)]">
                      No matching figures found.
                    </div>
                  ) : (
                    <ul className="grid w-full grid-cols-3 auto-rows-fr gap-x-3 gap-y-5 md:grid-cols-6 md:gap-x-[20px] md:gap-y-[32px]">
                      {displayPeople.map((res, idx) => {
                        const p = res.person;
                        const isHighlighted =
                          query.trim().length > 0 && idx === safeActiveIndex;
                        const isTargetCandidate = p.id === puzzle.personB.id;
                        const isDisabled = submitting || disabledSet.has(p.id);

                        return (
                          <li key={p.id}>
                            <button
                              type="button"
                              disabled={isDisabled}
                              onClick={() => submitPick(p)}
                              title={p.name}
                              className="group relative flex h-full min-h-[44px] w-full flex-col items-center text-center transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <span
                                className={`relative block aspect-square w-full overflow-hidden rounded-2xl border-2 transition ${
                                  isHighlighted
                                    ? "border-[var(--accent)]"
                                    : isTargetCandidate
                                    ? "border-[var(--lobby)] bg-[var(--lobby)]/15"
                                    : "border-[var(--velvet-800)] bg-[var(--velvet-925)] group-hover:border-[var(--accent)]/70"
                                }`}
                              >
                                {isTargetCandidate && (
                                  <span className="absolute top-2 right-2 z-10 rounded bg-[var(--lobby)] px-1.5 py-0.5 font-mono text-[8px] font-bold text-white uppercase shadow sm:text-[9px]">
                                    Target
                                  </span>
                                )}
                                <PortraitAvatar
                                  person={p}
                                  size="tile"
                                  ringTone={isTargetCandidate ? "danger" : "default"}
                                />
                              </span>
                              <span className="mt-2 line-clamp-2 w-full text-xs font-semibold leading-tight text-[var(--foreground)] md:text-[15px]">
                                {p.name}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
                </div>
              </>
            )}

            {/* Verified Steps Trail & Evidence */}
            {progress.steps.length > 0 && !progress.completed && (
              <section
                aria-label="Verified connections so far"
                className="hidden rounded-xl border-2 border-[var(--velvet-800)] bg-[var(--velvet-925)] p-4 md:block"
              >
                <h3 className="mb-3 font-mono text-xs font-bold tracking-wider text-[var(--muted)] uppercase">
                  Verified Trail ({progress.steps.length})
                </h3>
                <div className="space-y-2">
                  {progress.steps.map((step, i) => {
                    const from = peopleById.get(step.fromId);
                    const to = peopleById.get(step.toId);
                    return (
                      <div
                        key={`${step.fromId}-${step.toId}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--reel)]/50 bg-[var(--reel-soft)] px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--reel)]" />
                          <div className="min-w-0">
                            <span className="font-bold">
                              {i + 1}. {from?.name} → {to?.name}
                            </span>
                            <span className="ml-2 text-[var(--muted)]">
                              {step.note}
                              {step.year ? ` (${step.year})` : ""}
                            </span>
                          </div>
                        </div>
                        {step.sourceUrl && (
                          <a
                            href={step.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono font-bold text-[var(--ticket-accent)] underline underline-offset-2"
                          >
                            Source
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {activeWeekStrip && (
              <div className="hidden md:block">
                <ChallengeCalendar
                  weekStrip={activeWeekStrip}
                  selectedDate={puzzle.date}
                  todayIST={puzzle.todayIST}
                  firstPuzzleDateIST={puzzle.firstPuzzleDateIST}
                  resetTimeIST={puzzle.resetTimeIST}
                  progressMap={progressMap}
                  loadingWeek={loadingWeek}
                  onSelectDate={handleSelectDate}
                  onChangeWeek={handleChangeWeek}
                />
              </div>
            )}

            <footer className="hidden flex-wrap items-center justify-between gap-2 border-t border-[var(--velvet-800)] pt-4 text-xs text-[var(--muted)] md:flex">
              <span>
                Portraits via Wikimedia Commons ·{" "}
                <button
                  type="button"
                  onClick={() => setShowCredits(true)}
                  className="inline-flex min-h-[44px] items-center underline underline-offset-2 hover:text-[var(--foreground)] md:min-h-0"
                >
                  View attributions
                </button>
              </span>
            </footer>
          </main>
        </div>
      )}

      {/* Target Peek Modal (when tapping Target pill in sticky bar) */}
      {showTargetPeek && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--scrim)] p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowTargetPeek(false)}
        >
          <div
            className="ticket-card w-full max-w-sm rounded-t-2xl p-5 sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="rounded bg-[var(--lobby)] px-2 py-0.5 font-mono text-[10px] font-bold text-white uppercase">
                Target Figure
              </span>
              <button
                type="button"
                onClick={() => setShowTargetPeek(false)}
                aria-label="Close target card"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border-2 border-[var(--ticket-edge)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-col items-center text-center">
              <PortraitAvatar
                person={puzzle.personB}
                size="poster"
                ringTone="danger"
                eager
              />
              <h3 className="marquee-text mt-3 text-3xl">
                {puzzle.personB.name}
              </h3>
              <p className="mt-1 text-xs text-[var(--muted)]">
                {puzzle.personB.short_description}
              </p>
              {puzzle.personB.aliases.length > 0 && (
                <p className="mt-2 font-mono text-[11px] text-[var(--ticket-accent)]">
                  Known as: {puzzle.personB.aliases.join(", ")}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <LinkRevealModal
        reveal={reveal?.link ?? null}
        won={reveal?.won ?? false}
        onContinue={() => setReveal(null)}
      />
      <HowToPlayModal open={showHowTo} onClose={() => setShowHowTo(false)} />
      <StatsModal
        open={showStats}
        onClose={() => setShowStats(false)}
        progressMap={progressMap}
        todayIST={puzzle.todayIST}
        firstPuzzleDateIST={puzzle.firstPuzzleDateIST}
        resetTimeIST={puzzle.resetTimeIST}
        weekDays={activeWeekStrip?.days ?? []}
      />
      <CreditsModal
        open={showCredits}
        onClose={() => setShowCredits(false)}
        people={creditPeople}
      />
    </div>
  );
}

export type PuzzleDifficulty = "Medium" | "Hard" | "Chaotic" | "Unhinged";

export type PuzzleStatus = "draft" | "scheduled";

export interface Person {
  id: string;
  name: string;
  aliases: string[];
  short_description: string;
  image_url: string;
  image_author: string;
  image_license: string;
  image_source_page: string;
  created_at?: string;
}

export interface LinkRecord {
  id: string;
  person_a: string;
  person_b: string;
  note: string;
  nature?: string;
  year: number | null;
  source_url: string;
  verified: boolean;
  broken?: boolean;
  created_at?: string;
}

export interface DailyPuzzleRecord {
  date: string; // YYYY-MM-DD in IST
  person_a: string;
  person_b: string;
  chain_title?: string;
  subtitle?: string;
  difficulty?: PuzzleDifficulty;
  difficulty_description?: string;
  completion_message?: string;
  cast_ids?: string[];
  status?: PuzzleStatus;
  created_at?: string;
}

export interface LaunchWeekDayConfig {
  day: number;
  person_a: string;
  person_b: string;
  chainTitle?: string;
  subtitle: string;
  difficulty: PuzzleDifficulty;
  difficultyDescription: string;
  completionMessage: string;
  minLinks: number;
  castIds: string[];
}

export interface FlaggedPairInfo {
  person_a: string;
  person_b: string;
  reason: string;
}

/**
 * Week strip item sent to public clients.
 * For locked future days, NO target, start, or chain details are ever included.
 */
export interface WeekStripDayItem {
  dayIndex: number; // 0=Mon..6=Sun
  date: string;
  weekdayShort: string;
  accentColor: string;
  accentFg: string;
  isLocked: boolean;
  isToday: boolean;
  hasPuzzle: boolean;
  difficulty?: PuzzleDifficulty;
  chainTitle?: string;
}

export interface WeekStripPayload {
  weekStart: string;
  weekEnd: string;
  days: WeekStripDayItem[];
}

export interface GameScheduleSettings {
  resetTimeIST: string; // "HH:MM", default "00:00"
  activeDateOverride: string | null; // YYYY-MM-DD when previewing another day now
}

export interface TomorrowMysteryPreview {
  date: string;
  chainTitle: string;
  startPerson: Person;
  difficulty: PuzzleDifficulty;
}

export interface DailyPuzzlePayload {
  date: string;
  todayIST: string;
  firstPuzzleDateIST: string;
  puzzleNumber: number;
  dayNumber: number | null;
  personA: Person;
  personB: Person;
  par: number; // Kept internally for scoring; never displayed in public UI
  chainTitle: string;
  subtitle: string;
  difficulty: PuzzleDifficulty;
  difficultyDescription: string;
  completionMessage: string;
  initialCast: Person[];
  hideUnverified: boolean;
  resetTimeIST: string;
  activeDateOverride: string | null;
  storageMode: "supabase" | "local";
  weekStrip: WeekStripPayload;
  tomorrowPreview: TomorrowMysteryPreview | null;
}

export type GuessEvent = "link" | "wrong" | "undo" | "finish";

export interface VerifiedLinkDetail {
  linkId: string;
  fromPerson: Person;
  toPerson: Person;
  note: string;
  nature: string;
  year: number | null;
  sourceUrl: string;
  verified: boolean;
}

export interface GuessApiResponse {
  valid: boolean;
  alreadyVisited?: boolean;
  won: boolean;
  message: string;
  link?: VerifiedLinkDetail;
  nextCast?: Person[];
}

export interface ChainStepRecord {
  fromId: string;
  toId: string;
  note: string;
  nature: string;
  year: number | null;
  sourceUrl: string;
  verified: boolean;
}

export interface StoredDayProgress {
  date: string;
  puzzleNumber: number;
  dayNumber: number | null;
  personAId: string;
  personBId: string;
  par: number;
  difficulty?: PuzzleDifficulty;
  chainIds: string[];
  steps: ChainStepRecord[];
  wrongTries: number;
  undos: number;
  events: GuessEvent[];
  elapsedSeconds: number;
  completed: boolean;
  score: number | null;
  completedAt: string | null;
  solvedOnDate?: boolean;
  currentCast?: Person[];
  castHistory?: Person[][];
  disabledPickIds?: string[];
}

export type PairingFeasibility =
  | "feasible_6_plus"
  | "needs_verification"
  | "risk_too_short";

export type ProposalStatus = "pending" | "approved" | "rejected";

export interface PairingProposal {
  id: string;
  person_a: string;
  person_b: string;
  explanation: string;
  estimated_difficulty: string;
  feasibility: PairingFeasibility;
  research_note: string;
  status: ProposalStatus;
}

export interface ValidationIssue {
  category:
    | "name_typo"
    | "unknown_person"
    | "duplicate_link"
    | "isolated_person"
    | "no_path"
    | "short_puzzle"
    | "missing_source";
  severity: "error" | "warning";
  message: string;
  details?: string;
}

export interface ValidationReport {
  ok: boolean;
  totalPeople: number;
  totalLinks: number;
  verifiedLinks: number;
  totalPuzzles: number;
  validPairCount: number;
  issues: ValidationIssue[];
}

export interface LinkImpactWarning {
  date: string;
  title: string;
  previousLength: number | null;
  newLength: number | null;
  kind: "shorter_route" | "length_changed" | "path_broken" | "path_restored";
  message: string;
  newChainNames: string[];
}

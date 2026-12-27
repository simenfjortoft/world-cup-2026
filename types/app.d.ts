/* Types for the inline app script in index.html (checked by `npm run typecheck`).
   Derived from the data tables themselves, so adding a team or stage needs no edit here. */

type TeamCode = keyof typeof TEAMS;
type GroupId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'L';
type Stage = keyof typeof STAGES;
type ViewName = (typeof VIEW_NAMES)[number];
type Venue = (typeof VENUES)[keyof typeof VENUES];
type ResultStatus = 'FT' | 'LIVE' | 'HT';

/** One line of the MATCHES table as typed in by hand, before anything is derived. */
interface FixtureBase { date: `2026-0${6 | 7}-${number}`; kickoffLocal: `${number}:${number}`; plus?: true; hostCity: keyof typeof VENUES; tv?: string }
type Fixture = FixtureBase & (
  | { stage: 'GROUP'; group: GroupId; md: 1 | 2 | 3; home: TeamCode; away: TeamCode }
  | { stage: Exclude<Stage, 'GROUP'>; n: number; home: Slot; away: Slot });
type Slot = `${1 | 2}${GroupId}` | `3${string}` | `${'W' | 'L'}${number}`;

interface MatchBase {
  readonly date: string;
  readonly kickoffLocal: string;
  readonly plus?: boolean;
  readonly hostCity: keyof typeof VENUES;
  readonly tv?: string;
  readonly baseHome: string;
  readonly baseAway: string;
  readonly i: number;
  readonly ts: number;
  readonly kickoffDate: Date;
  readonly venue: Venue | null;
  readonly status?: ResultStatus;
  readonly win: 'h' | 'a' | null;
}
interface GroupMatch extends MatchBase { readonly stage: 'GROUP'; readonly group: GroupId; readonly md: number; readonly n?: undefined; readonly home: TeamCode; readonly away: TeamCode }
interface KnockoutMatch extends MatchBase {
  readonly stage: Exclude<Stage, 'GROUP'>;
  readonly n: number;
  readonly group?: undefined;
  readonly md?: undefined;
  /* A team code OR an undecided slot ("1A", "W73"). It is a plain string on purpose:
     TEAMS[m.home] does not compile until isTeam(m.home) has proven it is a team. */
  readonly home: string;
  readonly away: string;
}
/* Both scores or neither, so one `m.homeScore != null` check proves the pair. */
interface Played { readonly homeScore: number; readonly awayScore: number }
interface Unplayed { readonly homeScore: null; readonly awayScore: null }
type Match = (GroupMatch | KnockoutMatch) & (Played | Unplayed);
type PlayedMatch = (GroupMatch | KnockoutMatch) & Played;
type PlayedGroupMatch = GroupMatch & Played;
/** Only the load-time derivation and applyOverlays() may write to a match. */
type MutableMatch = { -readonly [K in keyof MatchBase]: MatchBase[K] } & { home: string; away: string; homeScore: number | null; awayScore: number | null };

interface Row { code: TeamCode; name: string; P: number; W: number; D: number; L: number; GF: number; GA: number; GD: number; Pts: number }
interface ThirdRow extends Row { group: GroupId; advancing?: boolean }
type Standings = Record<GroupId, Row[]>;
interface BracketNode { m: Match; home: BracketNode | null; away: BracketNode | null }

/* data/*.json. scripts/check-data.mjs validates the files against the same shapes. */
interface ResultEntry { h?: string; a?: string; hs?: number; as?: number; status?: ResultStatus; w?: 'h' | 'a' }
interface Goal { n: string; m?: number; pen?: 1; og?: 1 }
interface Scorer { name: string; code: TeamCode; nat: string | null; pos: string | null; goals: number; penalties: number | null }
interface Weather { c: number; feels?: number; code: number; hi: number; lo: number; typical?: boolean }
interface Player { name: string; position: 'GK' | 'DEF' | 'MID' | 'FWD'; club: string; number: number | null; status?: 'injured' | 'suspended' | 'doubtful' }

interface DigestSnapshot { ts: number; finished: number[]; leaders: Partial<Record<GroupId, string>> }
interface Digest { newlyFinished: Match[]; standingsShifted: GroupId[]; lastTs: number }
interface MapTransform { k: number; x: number; y: number }

interface Window {
  WC_VENUE_WARNINGS: string[];
  RESULTS_UPDATED?: string;
  SQUADS?: { lastUpdated?: string; teams: Partial<Record<TeamCode, { group: GroupId; players: Player[] }>> };
  SCORERS?: { lastUpdated?: string; scorers: Scorer[] };
  MATCH_SCORERS?: Record<string, { h: Goal[]; a: Goal[] }>;
  WC_STANDINGS: Record<string, unknown>;
  WC_STATS: Record<string, unknown>;
}

/* Vendored bundles inlined above the app script. */
declare const d3: any;
declare const topojson: any;
declare const WORLD_TOPO: any;

/* DOM lookups return HTMLElement here (the app never touches bare Elements), and
   delegated handlers always fire on an element. */
interface ParentNode {
  querySelector<E extends HTMLElement = HTMLElement>(selectors: string): E | null;
  querySelectorAll<E extends HTMLElement = HTMLElement>(selectors: string): NodeListOf<E>;
}
interface Element { closest<E extends HTMLElement = HTMLElement>(selector: string): E | null }
interface Document {
  addEventListener(type: 'click', listener: (e: MouseEvent & { target: HTMLElement }) => void): void;
  addEventListener(type: 'keydown', listener: (e: KeyboardEvent & { target: HTMLElement }) => void): void;
}
/* Object.keys on our closed lookup tables yields their keys, not string. */
interface ObjectConstructor { keys<T extends object>(o: T): (keyof T & string)[] }

/* data-* attributes the app writes from typed values and reads back in handlers. */
interface DOMStringMap {
  team: TeamCode; hlteam: TeamCode; pick: TeamCode; grp: GroupId; gcol: GroupId;
  round: Stage | 'ALL'; stage: Stage; view: ViewName; date: string; mi: string; r: string;
  stFocus: string; mconf: string; mteam: TeamCode; mteams: string;
}

// Deterministic mid-match atmospheric events driven solely by (matchId, matchTimeMs).
// Synchronized identically across live multiplayer clients, local bot play, and replays.

export type MatchEventKind = "snowfall" | "sandstorm" | "blue_sky";
export type MatchEventPhase = "none" | "starting" | "peak" | "fading";

export interface MatchEventState {
  kind: MatchEventKind | null;
  phase: MatchEventPhase;
  announce: boolean;
  occurrence: number;
}

export interface MatchEventSpot {
  id: string;
  /** Relative position (0..1) inside the inner playable floor area. */
  xPct: number;
  yPct: number;
  sizePx: number;
  variant: 0 | 1 | 2;
  /** Threshold phase: 0 appears during "starting", 1 appears at "peak". */
  tier: 0 | 1;
}

export interface MatchEventCopy {
  badge: string;
  title: string;
  subtitle: string;
}

export const MATCH_EVENT_COPY: Record<MatchEventKind, MatchEventCopy> = {
  snowfall: {
    badge: "❄",
    title: "Christmas Snowfall",
    subtitle: "Festive snow is blanketing the arena",
  },
  blue_sky: {
    badge: "✦",
    title: "Blue Sky Shower",
    subtitle: "99.1% pure cyan shimmer drifts down",
  },
  sandstorm: {
    badge: "≈",
    title: "Desert Dust Storm",
    subtitle: "Warm Albuquerque winds sweep the yard",
  },
};

const EVENT_KINDS = Object.keys(MATCH_EVENT_COPY) as MatchEventKind[];

export const INITIAL_MATCH_EVENT: MatchEventState = {
  kind: null,
  phase: "none",
  announce: false,
  occurrence: 0,
};

const ANNOUNCE_MS = 4_200;
/** Share of matches that get any event at all. */
export const EVENT_MATCH_SHARE = 0.7;
const DURATIONS_MS: Record<MatchEventKind, number> = { snowfall: 27_000, sandstorm: 22_000, blue_sky: 22_000 };
/** Early enough that a short match still sees its event. */
const FIRST_START_MS = [8_000, 45_000] as const;
const GAP_MS = [15_000, 50_000] as const;
/** Covers the longest match. */
const EVENTS_PER_MATCH = 10;
const STARTING_MS = 4_000;
const FADING_MS = 5_000;

function hashString(input: string): number {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

function nextUnit(seed: number): [number, number] {
  let t = (seed + 0x6d2b79f5) >>> 0;
  const next = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

interface ScheduledEvent { kind: MatchEventKind; startMs: number; endMs: number }
let latest: { matchId: string; events: readonly ScheduledEvent[] } | undefined;

/** Random kinds at random times, but the same ones for everybody who knows the match ID. */
function matchEvents(matchId: string): readonly ScheduledEvent[] {
  if (latest?.matchId === matchId) return latest.events;
  let state = hashString(`${matchId}:events`);
  const roll = () => {
    const [value, next] = nextUnit(state);
    state = next;
    return value;
  };
  const between = ([from, to]: readonly [number, number]) => Math.round(from + roll() * (to - from));
  const events: ScheduledEvent[] = [];
  if (roll() < EVENT_MATCH_SHARE) {
    let startMs = between(FIRST_START_MS);
    while (events.length < EVENTS_PER_MATCH) {
      const kinds = EVENT_KINDS.filter(kind => kind !== events.at(-1)?.kind);
      const kind = kinds[Math.floor(roll() * kinds.length)]!;
      const endMs = startMs + DURATIONS_MS[kind];
      events.push({ kind, startMs, endMs });
      startMs = endMs + between(GAP_MS);
    }
  }
  latest = { matchId, events };
  return events;
}

/** Compute the active mid-match event state from match identity and logical elapsed time. */
export function evaluateMatchEvent(matchId: string | null, matchTimeMs: number): MatchEventState {
  if (!matchId || !Number.isFinite(matchTimeMs)) return INITIAL_MATCH_EVENT;
  const events = matchEvents(matchId);
  const occurrence = events.filter(event => event.startMs <= matchTimeMs).length;
  const event = events[occurrence - 1];
  if (!event) return INITIAL_MATCH_EVENT;
  if (matchTimeMs >= event.endMs) return { kind: null, phase: "none", announce: false, occurrence };
  const elapsed = matchTimeMs - event.startMs;
  return {
    kind: event.kind,
    phase: elapsed < STARTING_MS ? "starting" : event.endMs - matchTimeMs <= FADING_MS ? "fading" : "peak",
    announce: elapsed < ANNOUNCE_MS,
    occurrence,
  };
}

export function sameMatchEvent(a: MatchEventState, b: MatchEventState): boolean {
  return a.kind === b.kind && a.phase === b.phase && a.announce === b.announce && a.occurrence === b.occurrence;
}

/** Generate deterministic floor snow/dust/crystal spots for an event occurrence. */
export function eventGroundSpots(matchId: string, occurrence: number, count = 26): MatchEventSpot[] {
  let state = hashString(`${matchId}:spots:${occurrence}`);
  const spots: MatchEventSpot[] = [];
  for (let i = 0; i < count; i++) {
    let r1: number, r2: number, r3: number, r4: number;
    [r1, state] = nextUnit(state);
    [r2, state] = nextUnit(state);
    [r3, state] = nextUnit(state);
    [r4, state] = nextUnit(state);
    // Keep margins away from the outer border seam so spots sit cleanly on playable floor tiles.
    const xPct = 4 + r1 * 92;
    const yPct = 4 + r2 * 92;
    const sizePx = Math.round(10 + r3 * 22);
    const variant = (i % 3) as 0 | 1 | 2;
    const tier = (r4 < 0.45 ? 0 : 1) as 0 | 1;
    spots.push({ id: `spot-${i}`, xPct, yPct, sizePx, variant, tier });
  }
  return spots;
}

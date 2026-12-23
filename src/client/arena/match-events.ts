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

export const INITIAL_MATCH_EVENT: MatchEventState = {
  kind: null,
  phase: "none",
  announce: false,
  occurrence: 0,
};

const ANNOUNCE_MS = 4_200;
const FIRST_EVENT_START_MS = 12_000;
const SNOWFALL_DURATION_MS = 27_000;
const STANDARD_DURATION_MS = 22_000;
const GAP_BETWEEN_EVENTS_MS = 11_000;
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

/** Deterministic event rotation: Christmas Snowfall always arrives first, then cycles cleanly. */
function eventKindForOccurrence(matchId: string, occurrence: number): MatchEventKind {
  if (occurrence === 1) return "snowfall";
  const flip = (hashString(matchId) & 1) === 1;
  const cycle: readonly MatchEventKind[] = flip
    ? ["blue_sky", "sandstorm", "snowfall"]
    : ["sandstorm", "blue_sky", "snowfall"];
  return cycle[(occurrence - 2) % cycle.length]!;
}

/** Compute the active mid-match event state from match identity and logical elapsed time. */
export function evaluateMatchEvent(matchId: string | null, matchTimeMs: number): MatchEventState {
  if (!matchId || !Number.isFinite(matchTimeMs) || matchTimeMs < FIRST_EVENT_START_MS) {
    return INITIAL_MATCH_EVENT;
  }

  let cursor = FIRST_EVENT_START_MS;
  let occurrence = 1;
  while (occurrence <= 32) {
    const kind = eventKindForOccurrence(matchId, occurrence);
    const duration = kind === "snowfall" ? SNOWFALL_DURATION_MS : STANDARD_DURATION_MS;
    const end = cursor + duration;
    if (matchTimeMs < end) {
      const elapsed = matchTimeMs - cursor;
      const remaining = end - matchTimeMs;
      const phase: MatchEventPhase = elapsed < STARTING_MS
        ? "starting"
        : remaining <= FADING_MS
          ? "fading"
          : "peak";
      return {
        kind,
        phase,
        announce: elapsed < ANNOUNCE_MS,
        occurrence,
      };
    }
    cursor = end + GAP_BETWEEN_EVENTS_MS;
    if (matchTimeMs < cursor) {
      return { kind: null, phase: "none", announce: false, occurrence };
    }
    occurrence++;
  }
  return INITIAL_MATCH_EVENT;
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

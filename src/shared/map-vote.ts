import { MAP_IDS, isMapId, type MapId } from "./constants.js";

export const MAP_VOTE_CANDIDATE_COUNT = 3;
export const MAP_VOTE_DURATION_MS = 10_000;

export type MapVoteState = {
  candidates: MapId[];
  votes: Record<string, MapId>;
  endsAtMs: number;
};

/** Deterministic mulberry32 step for seeded candidate shuffling. */
function nextSeeded(state: number): [number, number] {
  let t = (state + 0x6d2b79f5) >>> 0;
  const nextState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, nextState];
}

/** Pick 3 distinct random maps deterministically from a supplied seed. */
export function pickVoteCandidates(
  seed: number,
  pool: readonly MapId[] = MAP_IDS,
  count: number = MAP_VOTE_CANDIDATE_COUNT,
): MapId[] {
  const copy = [...pool];
  let state = seed >>> 0;
  for (let i = copy.length - 1; i > 0; i--) {
    let roll: number;
    [roll, state] = nextSeeded(state);
    const j = Math.floor(roll * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

export function createMapVote(
  seed: number,
  endsAtMs: number,
  pool: readonly MapId[] = MAP_IDS,
): MapVoteState {
  return {
    candidates: pickVoteCandidates(seed, pool),
    votes: {},
    endsAtMs,
  };
}

export function tallyMapVotes(
  candidates: readonly MapId[],
  votes: Readonly<Record<string, MapId>>,
): Map<MapId, number> {
  const counts = new Map<MapId, number>();
  for (const candidate of candidates) counts.set(candidate, 0);
  for (const mapId of Object.values(votes)) {
    if (counts.has(mapId)) counts.set(mapId, counts.get(mapId)! + 1);
  }
  return counts;
}

/**
 * Resolves the winning map at the end of voting.
 * - Highest vote count wins.
 * - Ties among voted candidates resolve deterministically by seeded candidate order.
 * - If nobody voted, the room's current map stays if it is one of the cards,
 *   otherwise the first card is played. Players never get a map they were not shown.
 */
export function resolveMapVoteWinner(
  vote: Pick<MapVoteState, "candidates" | "votes"> | null | undefined,
  fallbackMapId: MapId,
): MapId {
  if (!vote || vote.candidates.length === 0) return fallbackMapId;
  const counts = tallyMapVotes(vote.candidates, vote.votes);
  let bestMap: MapId | null = null;
  let bestCount = 0;
  for (const candidate of vote.candidates) {
    const count = counts.get(candidate) ?? 0;
    if (count > bestCount) {
      bestCount = count;
      bestMap = candidate;
    }
  }
  return bestMap ?? (vote.candidates.includes(fallbackMapId) ? fallbackMapId : vote.candidates[0]!);
}

export function cloneMapVote(vote: {
  readonly candidates: readonly MapId[];
  readonly votes: Readonly<Record<string, MapId>>;
  readonly endsAtMs: number;
}): MapVoteState {
  return {
    candidates: [...vote.candidates],
    votes: { ...vote.votes },
    endsAtMs: vote.endsAtMs,
  };
}

export function readMapVote(
  value: unknown,
  validPlayerIds?: readonly string[],
): MapVoteState | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  if (
    !Array.isArray(raw.candidates) ||
    raw.candidates.length !== MAP_VOTE_CANDIDATE_COUNT ||
    !raw.candidates.every(isMapId) ||
    new Set(raw.candidates).size !== raw.candidates.length
  ) {
    return undefined;
  }
  if (typeof raw.endsAtMs !== "number" || !Number.isFinite(raw.endsAtMs) || raw.endsAtMs < 0) {
    return undefined;
  }
  if (!raw.votes || typeof raw.votes !== "object" || Array.isArray(raw.votes)) {
    return undefined;
  }
  const candidateSet = new Set<MapId>(raw.candidates);
  const allowedPlayers = validPlayerIds ? new Set(validPlayerIds) : null;
  const votes: Record<string, MapId> = {};
  for (const [playerId, mapId] of Object.entries(raw.votes as Record<string, unknown>)) {
    if (!isMapId(mapId) || !candidateSet.has(mapId)) return undefined;
    if (allowedPlayers && !allowedPlayers.has(playerId)) return undefined;
    votes[playerId] = mapId;
  }
  return {
    candidates: [...raw.candidates],
    votes,
    endsAtMs: raw.endsAtMs,
  };
}

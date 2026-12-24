// Final match ranking. The rules compute it once, with the outcome, and every
// client displays the same rows.
export interface PlayerMatchStats {
  eliminations: number;
  cratesDestroyed: number;
  powerupsCollected: number;
  /** Match time of the elimination, or null for a survivor. */
  eliminatedAtMs: number | null;
  /** Left the match instead of being caught in a blast. */
  departed: boolean;
}

export interface StandingRecord {
  playerId: string;
  nickname: string;
  characterId: string;
  /** 1 is best. Tied players share a place and the next place is skipped. */
  placement: number;
  eliminations: number;
  survivalMs: number;
  livesLeft: number;
  cratesDestroyed: number;
  powerupsCollected: number;
  departed: boolean;
}

/** A plain mutable copy, for state that must own its data. */
export const copyStandings = (standings: readonly Readonly<StandingRecord>[]): StandingRecord[] => standings.map(row => ({ ...row }));

export interface StandingEntry {
  playerId: string;
  nickname: string;
  characterId: string;
  livesLeft: number;
  stats: PlayerMatchStats;
}

export const emptyMatchStats = (): PlayerMatchStats => ({
  eliminations: 0, cratesDestroyed: 0, powerupsCollected: 0, eliminatedAtMs: null, departed: false,
});

/** Higher survives longer. Leaving loses a tie against being eliminated. */
function lasted({ stats }: StandingEntry): number {
  if (stats.eliminatedAtMs === null) return Number.POSITIVE_INFINITY;
  return stats.eliminatedAtMs * 2 + (stats.departed ? 0 : 1);
}

/**
 * Survival decides the place. Eliminations and the other counts never break a
 * tie, they only order the rows inside one, so a draw stays a draw.
 */
export function rankStandings(entries: readonly StandingEntry[], endedAtMs: number): StandingRecord[] {
  return entries
    .map((entry, index) => ({ entry, index, placement: 1 + entries.filter(other => lasted(other) > lasted(entry)).length }))
    .sort((a, b) => a.placement - b.placement || b.entry.stats.eliminations - a.entry.stats.eliminations || a.index - b.index)
    .map(({ entry: { stats, ...player }, placement }) => ({
      playerId: player.playerId,
      nickname: player.nickname,
      characterId: player.characterId,
      placement,
      eliminations: stats.eliminations,
      survivalMs: stats.eliminatedAtMs ?? endedAtMs,
      livesLeft: player.livesLeft,
      cratesDestroyed: stats.cratesDestroyed,
      powerupsCollected: stats.powerupsCollected,
      departed: stats.departed,
    }));
}

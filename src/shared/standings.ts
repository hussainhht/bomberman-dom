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
  /** 1 is best. Every player has a place of their own. Older recordings can share one. */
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

/** Survival first, then what each player achieved, in this order. */
const TIE_BREAKS: readonly ((entry: StandingEntry) => number)[] = [
  lasted,
  entry => entry.livesLeft,
  entry => entry.stats.eliminations,
  entry => entry.stats.cratesDestroyed,
  entry => entry.stats.powerupsCollected,
];

/**
 * One player per place, so first place is never shared. People are seated before
 * bots, so when everything above is equal the earlier seat decides.
 */
export function rankStandings(entries: readonly StandingEntry[], endedAtMs: number): StandingRecord[] {
  const better = (a: StandingEntry, b: StandingEntry): number => {
    for (const score of TIE_BREAKS) {
      const [first, second] = [score(a), score(b)];
      if (first !== second) return second > first ? 1 : -1;
    }
    return 0;
  };
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => better(a.entry, b.entry) || a.index - b.index)
    .map(({ entry: { stats, ...player } }, index) => ({
      playerId: player.playerId,
      nickname: player.nickname,
      characterId: player.characterId,
      placement: index + 1,
      eliminations: stats.eliminations,
      survivalMs: stats.eliminatedAtMs ?? endedAtMs,
      livesLeft: player.livesLeft,
      cratesDestroyed: stats.cratesDestroyed,
      powerupsCollected: stats.powerupsCollected,
      departed: stats.departed,
    }));
}

import type { StandingRecord } from "../../shared/standings.js";

// The victory scene is local presentation after game:end. The server has
// already finished the match, so its length changes nothing for anyone else.
export const VICTORY_TIMELINE = {
  /** The last blast hangs in the air before the camera moves. */
  impactMs: 550,
  /** The camera arrives, the lights go down and the winner takes the stage. */
  spotlightMs: 1_650,
  nameMs: 2_450,
  endMs: 5_000,
  /** A draw has nobody to follow: one breath, then the ranking. */
  drawMs: 1_300,
  /** Keys still being mashed from the match must not skip the scene. */
  skipAfterMs: 1_200,
} as const;

/** How the match was won, told by its own numbers. */
export function victoryLine(standings: readonly Readonly<StandingRecord>[], reason?: string): string {
  const winner = standings[0];
  if (!winner) return "";
  // First place was decided by the ranking, not by being the last one alive.
  if (reason === "no_survivors") return "Nobody survived. The best score takes it";
  if (reason === "time_limit") return "Time ran out. The best score takes it";
  if (reason === "only_bots_left") return "Only bots were left";
  const rivals = standings.length - 1;
  const seconds = Math.round(winner.survivalMs / 1_000);
  if (standings.slice(1).every(player => player.departed)) return "Everyone else walked away";
  if (rivals > 1 && winner.eliminations === rivals) return "Took out every last one";
  if (winner.livesLeft === 3) return "Without a scratch";
  if (seconds >= 270) return "Down to the final minute";
  if (winner.eliminations === 0) return "Let them do it to themselves";
  if (winner.livesLeft === 1) return "On the very last life";
  if (seconds <= 45) return `Over in ${seconds} seconds`;
  return "Last one standing";
}

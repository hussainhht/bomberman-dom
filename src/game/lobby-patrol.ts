import type { Direction } from "./movement.js";

// How bots pass the time: short, staggered walks between the counter, the aisle and the dining area.
// `tick` counts sixtieths of a second. The first slot stands still.
export function lobbyPatrol(slot: number, tick: number): Direction {
  const phase = tick % (240 + 60 * slot);
  const [out, back] = slot === 1 ? ["up", "down"] as const
    : slot === 2 ? ["left", "right"] as const : ["right", "left"] as const;
  const duration = [0, 30, 40, 36][slot]!;
  if (phase >= 24 * slot && phase < 24 * slot + duration) return out;
  if (phase >= 180 && phase < 180 + duration) return back;
  return "none";
}

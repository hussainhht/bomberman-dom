import metadata from "../../../assets/source/players/gus-parade-idle-v2/preview-metadata.json" with { type: "json" };
import { animationFrameAt } from "./player-animation.js";

export type GusIdleVariant = "base" | "tie" | "wipe" | "smile";
export interface GusIdlePose { variant: GusIdleVariant; frame: number }
const variants = ["tie", "wipe", "smile"] as const;
const behavior = metadata.idleBehavior;
export function gusIdleSheet(variant: GusIdleVariant) {
  const key = variant === "base" ? "idle" : `idle-${variant}` as const;
  return metadata.sheets[key];
}
function hash(text: string): number {
  let value = 2166136261;
  for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return value >>> 0;
}

// All variation uses supplied presentation time/identity. No ambient clock or
// random calls, new timers, authoritative actions or captured match fields.
export function gusIdleAt(elapsedMs: number, key: string): GusIdlePose {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return { variant: "base", frame: 0 };
  const window = Math.floor(elapsedMs / behavior.windowMs);
  const phase = elapsedMs % behavior.windowMs;
  const start = behavior.earliestTriggerMs + hash(`${key}:${window}:start`) % behavior.triggerSpreadMs;
  const variant = variants[hash(`${key}:${window}:variant`) % variants.length]!;
  const sheet = gusIdleSheet(variant);
  const duration = sheet.frameDurationsMs.reduce((sum, ms) => sum + ms, 0);
  return phase >= start && phase < start + duration
    ? { variant, frame: animationFrameAt(phase - start, sheet) }
    : { variant: "base", frame: animationFrameAt(elapsedMs, gusIdleSheet("base")) };
}

// Owned by each view/session, bounded to four players. Activity/context changes
// restart parade rest so a cloth/tie gesture never resumes halfway through.
export class GusIdleController {
  private context = "";
  private entries = new Map<string, { since: number; last: number; facing: string }>();
  reset(context = ""): void { this.context = context; this.entries.clear(); }
  retain(ids: readonly string[]): void {
    const active = new Set(ids);
    for (const id of this.entries.keys()) if (!active.has(id)) this.entries.delete(id);
  }
  sample(id: string, clock: number, moving = false, eliminated = false, facing = "down"): GusIdlePose {
    if (moving || eliminated || !Number.isFinite(clock) || clock < 0) {
      this.entries.delete(id); return { variant: "base", frame: 0 };
    }
    let entry = this.entries.get(id);
    if (!entry || clock < entry.last || entry.facing !== facing) {
      if (this.entries.size >= 4) this.entries.delete(this.entries.keys().next().value!);
      entry = { since: clock, last: clock, facing }; this.entries.set(id, entry);
    }
    entry.last = clock;
    return gusIdleAt(clock - entry.since, `${this.context}:${id}`);
  }
}

export function gusIdleClass(player: { appearance?: string | undefined; moving?: boolean | undefined; eliminated?: boolean | undefined; idleAnimation?: string | undefined }): string {
  return player.appearance === "gus" && !player.moving && !player.eliminated
    ? ` idle-${player.idleAnimation ?? "base"}` : "";
}

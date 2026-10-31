import metadata from "../../../assets/source/players/jesse-idle-fidgets-v1/preview-metadata.json" with { type: "json" };
import { animationFrameAt } from "./player-animation.js";

export type JesseIdleVariant = "base" | "beanie" | "yo" | "phone";
export interface JesseIdlePose { variant: JesseIdleVariant; frame: number }
const variants = ["beanie", "yo", "phone"] as const;
export const JESSE_IDLE_WINDOW_MS = metadata.idleBehavior.windowMs;

export function jesseIdleSheet(variant: JesseIdleVariant) {
  const key = variant === "base" ? "idle" : `idle-${variant}` as const;
  return metadata.sheets[key];
}
function hash(text: string): number {
  let value = 2166136261;
  for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return value >>> 0;
}

// Repeatable cosmetic variation from identity and supplied time. No ambient
// randomness, timers, network messages or changes to captured match state.
export function jesseIdleAt(elapsedMs: number, key: string): JesseIdlePose {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return { variant: "base", frame: 0 };
  const window = Math.floor(elapsedMs / JESSE_IDLE_WINDOW_MS);
  const phase = elapsedMs % JESSE_IDLE_WINDOW_MS;
  const start = metadata.idleBehavior.earliestTriggerMs
    + hash(`${key}:${window}:start`) % metadata.idleBehavior.triggerSpreadMs;
  const variant = variants[hash(`${key}:${window}:variant`) % variants.length]!;
  const sheet = jesseIdleSheet(variant);
  const duration = sheet.frameDurationsMs.reduce((sum, ms) => sum + ms, 0);
  if (phase >= start && phase < start + duration) {
    return { variant, frame: animationFrameAt(phase - start, sheet) };
  }
  return { variant: "base", frame: animationFrameAt(elapsedMs, jesseIdleSheet("base")) };
}

// Owned by each view/session, bounded to the four-player roster. Walking,
// turning, elimination, clock rewind and context changes restart the base loop.
export class JesseIdleController {
  private context = "";
  private entries = new Map<string, { since: number; last: number; facing: string }>();
  reset(context = ""): void { this.context = context; this.entries.clear(); }
  retain(ids: readonly string[]): void {
    const active = new Set(ids);
    for (const id of this.entries.keys()) if (!active.has(id)) this.entries.delete(id);
  }
  sample(id: string, clock: number, moving = false, eliminated = false, facing = "down"): JesseIdlePose {
    if (moving || eliminated || !Number.isFinite(clock) || clock < 0) {
      this.entries.delete(id);
      return { variant: "base", frame: 0 };
    }
    let entry = this.entries.get(id);
    if (!entry || clock < entry.last || entry.facing !== facing) {
      if (this.entries.size >= 4) this.entries.delete(this.entries.keys().next().value!);
      entry = { since: clock, last: clock, facing };
      this.entries.set(id, entry);
    }
    entry.last = clock;
    return jesseIdleAt(clock - entry.since, `${this.context}:${id}`);
  }
}

export function jesseIdleClass(player: { appearance?: string | undefined; moving?: boolean | undefined; idleAnimation?: string | undefined }): string {
  return player.appearance === "jesse" && !player.moving ? ` idle-${player.idleAnimation ?? "base"}` : "";
}

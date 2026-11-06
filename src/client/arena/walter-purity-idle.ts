import metadata from "../../../assets/source/players/walter-purity-idle-v1/preview-metadata.json" with { type: "json" };
import { animationFrameAt, walterIdleFrame } from "./player-animation.js";

export type WalterIdleVariant = "base" | "purity";
export interface WalterIdlePose { variant: WalterIdleVariant; frame: number }
export const WALTER_PURITY_SHEET = metadata.sheets["idle-purity"];
const behavior = metadata.purityIdleBehavior;
const duration = WALTER_PURITY_SHEET.frameDurationsMs.reduce((sum, ms) => sum + ms, 0);

function hash(text: string): number {
  let value = 2166136261;
  for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return value >>> 0;
}

// Cosmetic timing only. Keep the original breathing phase between one-shot
// purity checks; all clocks/identity are supplied by the owning presentation.
export function walterIdleAt(idleElapsedMs: number, clock: number, key: string): WalterIdlePose {
  const base: WalterIdlePose = { variant: "base", frame: walterIdleFrame(clock) };
  if (!Number.isFinite(idleElapsedMs) || idleElapsedMs < 0) return base;
  const window = Math.floor(idleElapsedMs / behavior.windowMs);
  const phase = idleElapsedMs % behavior.windowMs;
  const start = behavior.earliestTriggerMs + hash(`${key}:${window}`) % behavior.triggerSpreadMs;
  return phase >= start && phase < start + duration
    ? { variant: "purity", frame: animationFrameAt(phase - start, WALTER_PURITY_SHEET) } : base;
}

// Four-player bounded, view/session-owned state. Never captured or sent on wire.
export class WalterIdleController {
  private context = "";
  private entries = new Map<string, { since: number; last: number; facing: string }>();
  reset(context = ""): void { this.context = context; this.entries.clear(); }
  retain(ids: readonly string[]): void {
    const active = new Set(ids);
    for (const id of this.entries.keys()) if (!active.has(id)) this.entries.delete(id);
  }
  sample(id: string, clock: number, moving = false, eliminated = false, facing = "down"): WalterIdlePose {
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
    return walterIdleAt(clock - entry.since, clock, `${this.context}:${id}`);
  }
}

export function walterIdleClass(player: { appearance?: string | undefined; moving?: boolean | undefined; eliminated?: boolean | undefined; idleAnimation?: string | undefined }): string {
  return player.appearance === "walter" && !player.moving && !player.eliminated
    && player.idleAnimation === "purity" ? " idle-purity" : "";
}

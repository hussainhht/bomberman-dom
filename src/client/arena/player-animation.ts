import walterMetadata from "../../../assets/source/players/walter-neckmask-idle-v6/preview-metadata.json" with { type: "json" };
import gusMetadata from "../../../assets/source/players/gus-parade-idle-v2/preview-metadata.json" with { type: "json" };

export interface SpriteAnimationSheet {
  columns: number;
  frameDurationMs: number | null;
  frameDurationsMs?: readonly number[];
}

// Pure presentation timing: no ambient clock, network effects or replay state.
export function animationFrameAt(elapsedMs: number, sheet: SpriteAnimationSheet): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0 || sheet.columns <= 1) return 0;
  const durations = sheet.frameDurationsMs;
  if (durations) {
    if (durations.length !== sheet.columns || durations.some(ms => !Number.isFinite(ms) || ms <= 0)) return 0;
    const cycle = durations.reduce((sum, ms) => sum + ms, 0);
    let phase = elapsedMs % cycle;
    for (let frame = 0; frame < durations.length; frame++) {
      if (phase < durations[frame]!) return frame;
      phase -= durations[frame]!;
    }
    return 0;
  }
  return sheet.frameDurationMs && sheet.frameDurationMs > 0
    ? Math.floor(elapsedMs / sheet.frameDurationMs) % sheet.columns : 0;
}

export function walterIdleFrame(elapsedMs: number): number {
  return animationFrameAt(elapsedMs, walterMetadata.sheets.idle);
}

export function gusIdleFrame(elapsedMs: number): number {
  return animationFrameAt(elapsedMs, gusMetadata.sheets.idle);
}

export function playerIdleFrame(appearance: string | undefined, elapsedMs: number): number {
  return appearance === "walter" ? walterIdleFrame(elapsedMs)
    : appearance === "gus" ? gusIdleFrame(elapsedMs) : 0;
}

export const WALTER_IDLE_BREATH_PERIOD_MS = walterMetadata.idleMotion.breathPeriodMs;
export const WALTER_IDLE_TRAVEL_PX = walterMetadata.idleMotion.breathTravelPx;
const rig = walterMetadata.idleMotion;

// Crown travel in a grounded upper-body rig, not a whole-sprite hover.
// Callers supply their existing display/match/playback time, never a new timer.
export function walterIdleOffsetY(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return 0;
  const phase = (elapsedMs % WALTER_IDLE_BREATH_PERIOD_MS) / WALTER_IDLE_BREATH_PERIOD_MS;
  const rise = Math.round(WALTER_IDLE_TRAVEL_PX * (1 - Math.cos(phase * Math.PI * 2)) / 2 * 1000) / 1000;
  return rise === 0 ? 0 : -rise;
}

export interface IdlePlayer {
  appearance?: string | undefined;
  moving?: boolean | undefined;
  eliminated?: boolean | undefined;
  idleOffsetY?: number | undefined;
  idleAnimation?: string | undefined;
}

export function isWalterIdle(player: IdlePlayer): boolean {
  return player.appearance === "walter" && !player.moving && !player.eliminated && player.idleAnimation !== "purity";
}

export function idleSpriteTransform(player: IdlePlayer): string | null {
  if (!isWalterIdle(player)) return null;
  const offset = player.idleOffsetY ?? 0;
  const rise = Math.min(WALTER_IDLE_TRAVEL_PX, Math.max(0, -(Number.isFinite(offset) ? offset : 0)));
  const breath = rise / WALTER_IDLE_TRAVEL_PX;
  const round = (n: number) => Number(n.toFixed(4));
  return `rotate(${round(rig.leanDeg * breath)}deg) scale(${round(1 + rig.widthExpansion * breath)}, ${round(1 + rise / (rig.upperPivotYPx - rig.referenceTopYPx))})`;
}

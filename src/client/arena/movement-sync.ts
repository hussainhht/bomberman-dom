// Client movement prediction, reconciliation, and remote interpolation.
// Adheres strictly to MATCH_SYNC.md and TIMING.md Approved movement display decisions:
// - Predict only local movement using shared deterministic calculations.
// - Reconcile on snapshot, blending small corrections (<= 0.2 tile over <= 100ms)
//   and hard-snapping large corrections (> 0.2 tile).
// - Prediction horizon capped at 150ms without fresh authority.
// - Remote entities interpolated with 50ms presentation buffer without guessing turns.
// - Safe corner/wall traversal using authoritative path waypoints.

import type {
  Direction,
  Heading,
  Point,
  MovementCollision,
  PlayerMovementState,
} from "../../game/movement-compat.js";
import {
  movePlayer,
  checkCollision,
  BASE_SPEED_TILES_PER_SEC,
} from "../../game/movement-compat.js";
import { playerBodyPathBlocked, travelFacing } from "../../game/movement.js";

export interface PendingMovementInput {
  inputSeq: number;
  direction: Direction;
  elapsedMs: number;
}

export interface AuthoritativePlayerSnapshot {
  x: number;
  y: number;
  speed: number;
  ackSeq: number;
  matchTimeMs: number;
  bombExitAllowances?: readonly string[] | undefined;
  lastTravelDirection?: Heading | "none" | undefined;
  lastRequestedDirection?: Direction | undefined;
  turnBufferMs?: number | undefined;
  path?: readonly Point[] | undefined;
}

export interface LocalPredictorOptions {
  maxCorrectionDistance?: number; // Approved: 0.2 tile
  maxBlendDurationMs?: number; // Approved: 100 ms
  maxProjectionHorizonMs?: number; // Approved: 150 ms
}

export const DEFAULT_MAX_CORRECTION_DISTANCE = 0.2;
export const DEFAULT_MAX_BLEND_DURATION_MS = 100;
export const DEFAULT_MAX_PROJECTION_HORIZON_MS = 150;
export const DEFAULT_REMOTE_BUFFER_MS = 50;

/**
 * Predicts local player movement immediately on client input,
 * reconciles against authoritative snapshots, and smoothly blends small corrections.
 */
export class LocalMovementPredictor {
  private confirmedPosition: Point = { x: 0, y: 0 };
  private confirmedTimeMs = 0;
  private confirmedSpeed = BASE_SPEED_TILES_PER_SEC;
  private lastAckSeq = 0;
  private bombExitAllowances: string[] = [];
  private steering: Pick<PlayerMovementState, "lastTravelDirection" | "lastRequestedDirection" | "turnBufferMs"> = {
    lastTravelDirection: "none", lastRequestedDirection: "none", turnBufferMs: 0,
  };

  private predictedPosition: Point = { x: 0, y: 0 };
  private displayOffset: Point = { x: 0, y: 0 };
  private displayOffsetDurationMs = 0;
  private displayOffsetRemainingMs = 0;

  private pendingInputs: PendingMovementInput[] = [];
  private projectedTimeBeyondAuthorityMs = 0;
  private isEliminated = false;

  private activeDirection: Direction = "none";
  private activeInputSeq = 0;
  private movedThisFrame = false;
  private facing: Heading = "down";

  readonly maxCorrectionDistance: number;
  readonly maxBlendDurationMs: number;
  readonly maxProjectionHorizonMs: number;

  constructor(options?: LocalPredictorOptions) {
    this.maxCorrectionDistance = options?.maxCorrectionDistance ?? DEFAULT_MAX_CORRECTION_DISTANCE;
    this.maxBlendDurationMs = options?.maxBlendDurationMs ?? DEFAULT_MAX_BLEND_DURATION_MS;
    this.maxProjectionHorizonMs = options?.maxProjectionHorizonMs ?? DEFAULT_MAX_PROJECTION_HORIZON_MS;
  }

  /**
   * Initializes or resets the predictor to an authoritative baseline.
   */
  init(initial: {
    x: number;
    y: number;
    matchTimeMs?: number;
    speed?: number;
    bombExitAllowances?: readonly string[];
    lastTravelDirection?: Heading | "none" | undefined;
    lastRequestedDirection?: Direction | undefined;
    turnBufferMs?: number | undefined;
  }): void {
    this.confirmedPosition = { x: initial.x, y: initial.y };
    this.confirmedTimeMs = initial.matchTimeMs ?? 0;
    this.confirmedSpeed = initial.speed ?? BASE_SPEED_TILES_PER_SEC;
    this.lastAckSeq = 0;
    this.bombExitAllowances = [...(initial.bombExitAllowances ?? [])];
    this.steering = { lastTravelDirection: initial.lastTravelDirection ?? "none",
      lastRequestedDirection: initial.lastRequestedDirection ?? "none", turnBufferMs: initial.turnBufferMs ?? 0 };

    this.predictedPosition = { x: initial.x, y: initial.y };
    this.clearDisplayCorrection();

    this.pendingInputs = [];
    this.projectedTimeBeyondAuthorityMs = 0;
    this.isEliminated = false;
    this.activeDirection = "none";
    this.activeInputSeq = 0;
    this.movedThisFrame = false;
  }

  /**
   * Records a user movement intention. Scoped sequence number allocated by InputController.
   */
  recordInput(inputSeq: number, direction: Direction): void {
    if (this.isEliminated) return;

    this.activeDirection = direction;
    this.activeInputSeq = inputSeq;
    this.facing = travelFacing(direction, this.facing);

    // Append new pending intention segment
    this.pendingInputs.push({
      inputSeq,
      direction,
      elapsedMs: 0,
    });
  }

  /**
   * Updates local predicted position by elapsed frame time dt.
   * Enforces the 150 ms prediction horizon and decays small correction offsets.
   */
  updateLocal(elapsedMs: number, collision: MovementCollision): Point {
    if (this.isEliminated || elapsedMs <= 0) {
      return this.getVisualPosition();
    }
    this.movedThisFrame = false;

    // 1. Prediction horizon: limit projection beyond last authoritative match time to 150ms
    const remainingHorizon = Math.max(0, this.maxProjectionHorizonMs - this.projectedTimeBeyondAuthorityMs);
    const dt = Math.min(elapsedMs, remainingHorizon);

    if (dt > 0 && this.activeDirection !== "none") {
      this.projectedTimeBeyondAuthorityMs += dt;

      // Accumulate elapsed time on the active pending input
      const latestInput = this.pendingInputs[this.pendingInputs.length - 1];
      if (latestInput && latestInput.inputSeq === this.activeInputSeq) {
        latestInput.elapsedMs += dt;
      } else {
        this.pendingInputs.push({
          inputSeq: this.activeInputSeq,
          direction: this.activeDirection,
          elapsedMs: dt,
        });
      }

      // Advance predicted position using shared movement physics
      const result = movePlayer({
        movement: {
          x: this.predictedPosition.x,
          y: this.predictedPosition.y,
          bombExitAllowances: this.bombExitAllowances,
          ...this.steering,
        },
        direction: this.activeDirection,
        speed: this.confirmedSpeed,
        elapsedMs: dt,
        collision,
      });

      this.movedThisFrame = result.path.length > 1;
      this.facing = travelFacing(this.activeDirection, this.facing,
        { x: result.movement.x - this.predictedPosition.x, y: result.movement.y - this.predictedPosition.y });
      this.predictedPosition = { x: result.movement.x, y: result.movement.y };
      this.bombExitAllowances = [...(result.movement.bombExitAllowances ?? [])];
      this.steering = { lastTravelDirection: result.movement.lastTravelDirection ?? "none",
        lastRequestedDirection: result.movement.lastRequestedDirection ?? "none", turnBufferMs: result.movement.turnBufferMs ?? 0 };
    }

    // 2. Decay visual correction offset over elapsedMs
    if (this.displayOffsetRemainingMs > 0) {
      this.displayOffsetRemainingMs = Math.max(0, this.displayOffsetRemainingMs - elapsedMs);
      // A previously safe offset can enter a body as prediction advances.
      if (this.displayOffsetRemainingMs === 0 || (collision.playerBodies?.length &&
        playerBodyPathBlocked(this.predictedPosition, this.getVisualPosition(), collision.playerBodies))) {
        this.clearDisplayCorrection();
      }
    }

    return this.getVisualPosition();
  }

  /**
   * Reconciles prediction against an authoritative snapshot.
   * Discards acknowledged inputs, re-simulates remaining pending inputs from server baseline,
   * and blends error if <= 0.2 tile (or snaps if > 0.2 tile or obstructed).
   */
  onServerSnapshot(snapshot: AuthoritativePlayerSnapshot, collision: MovementCollision): void {
    if (this.isEliminated) return;

    this.confirmedPosition = { x: snapshot.x, y: snapshot.y };
    this.confirmedTimeMs = snapshot.matchTimeMs;
    this.confirmedSpeed = snapshot.speed;
    this.lastAckSeq = snapshot.ackSeq;
    this.projectedTimeBeyondAuthorityMs = 0; // Fresh authority resets the 150ms horizon
    this.bombExitAllowances = [...(snapshot.bombExitAllowances ?? [])];
    this.steering = { lastTravelDirection: snapshot.lastTravelDirection ?? "none",
      lastRequestedDirection: snapshot.lastRequestedDirection ?? "none", turnBufferMs: snapshot.turnBufferMs ?? 0 };

    // 1. Prune inputs settled by the server (inputSeq <= snapshot.ackSeq)
    this.pendingInputs = this.pendingInputs.filter((input) => input.inputSeq > snapshot.ackSeq);

    // 2. Re-simulate remaining pending inputs from the confirmed server baseline
    let simMovement: PlayerMovementState = {
      x: snapshot.x,
      y: snapshot.y,
      bombExitAllowances: this.bombExitAllowances,
      ...this.steering,
    };

    for (const input of this.pendingInputs) {
      const elapsedMs = Math.min(input.elapsedMs, this.maxProjectionHorizonMs - this.projectedTimeBeyondAuthorityMs);
      if (elapsedMs > 0 && input.direction !== "none") {
        const result = movePlayer({
          movement: simMovement,
          direction: input.direction,
          speed: snapshot.speed,
          elapsedMs,
          collision,
        });
        simMovement = result.movement;
        this.projectedTimeBeyondAuthorityMs += elapsedMs;
      }
    }

    // 3. Compare current visual position to re-simulated position so back-to-back
    //    snapshots blend seamlessly without dropping any in-flight offset.
    const previousVisual = this.getVisualPosition();
    const errX = previousVisual.x - simMovement.x;
    const errY = previousVisual.y - simMovement.y;
    const errDist = Math.hypot(errX, errY);

    this.predictedPosition = { x: simMovement.x, y: simMovement.y };
    this.bombExitAllowances = [...(simMovement.bombExitAllowances ?? [])];
    this.steering = { lastTravelDirection: simMovement.lastTravelDirection ?? "none",
      lastRequestedDirection: simMovement.lastRequestedDirection ?? "none", turnBufferMs: simMovement.turnBufferMs ?? 0 };

    // 4. Blend small errors only when the correction clears the current obstacles.
    if (errDist > 1e-5 && errDist <= this.maxCorrectionDistance &&
      !checkCollision(previousVisual.x, previousVisual.y, collision, this.bombExitAllowances) &&
      !(collision.playerBodies?.length && playerBodyPathBlocked(simMovement, previousVisual, collision.playerBodies))) {
      this.displayOffset = { x: errX, y: errY };
      this.displayOffsetDurationMs = this.maxBlendDurationMs;
      this.displayOffsetRemainingMs = this.maxBlendDurationMs;
    } else {
      this.clearDisplayCorrection();
    }
  }

  private clearDisplayCorrection(): void {
    this.displayOffset = { x: 0, y: 0 };
    this.displayOffsetDurationMs = 0;
    this.displayOffsetRemainingMs = 0;
  }

  /**
   * Applies elimination: immediately stops prediction and snaps to confirmed baseline.
   */
  eliminate(): void {
    this.isEliminated = true;
    this.predictedPosition = { ...this.confirmedPosition };
    this.clearDisplayCorrection();
    this.pendingInputs = [];
    this.activeDirection = "none";
  }

  /**
   * Clears predictor state on room transfer, recovery, disconnect, or match change.
   */
  clear(): void {
    this.pendingInputs = [];
    this.clearDisplayCorrection();
    this.projectedTimeBeyondAuthorityMs = 0;
    this.activeDirection = "none";
    this.activeInputSeq = 0;
  }

  resetToConfirmed(): void {
    this.clear();
    this.predictedPosition = { ...this.confirmedPosition };
    this.movedThisFrame = false;
  }

  getVisualPosition(): Point {
    if (this.displayOffsetRemainingMs <= 0 || this.displayOffsetDurationMs <= 0) {
      return { ...this.predictedPosition };
    }
    const factor = this.displayOffsetRemainingMs / this.displayOffsetDurationMs;
    return {
      x: this.predictedPosition.x + this.displayOffset.x * factor,
      y: this.predictedPosition.y + this.displayOffset.y * factor,
    };
  }

  getPredictedPosition(): Point {
    return { ...this.predictedPosition };
  }

  getConfirmedPosition(): Point {
    return { ...this.confirmedPosition };
  }

  getPendingInputCount(): number {
    return this.pendingInputs.length;
  }

  getDisplayOffset(): Point {
    if (this.displayOffsetRemainingMs <= 0 || this.displayOffsetDurationMs <= 0) {
      return { x: 0, y: 0 };
    }
    const factor = this.displayOffsetRemainingMs / this.displayOffsetDurationMs;
    return {
      x: this.displayOffset.x * factor,
      y: this.displayOffset.y * factor,
    };
  }

  getActiveDirection(): Direction {
    return this.activeDirection;
  }

  /** Where the local character looks while a direction is held. */
  getActiveFacing(): Heading | null {
    return this.activeDirection === "none" ? null : this.facing;
  }

  hasLocalMotion(): boolean {
    return this.activeDirection !== "none" && this.movedThisFrame;
  }
}

export interface RemoteSample {
  matchTimeMs: number;
  x: number;
  y: number;
  path?: readonly Point[] | undefined;
}

export interface RemoteInterpolatorOptions {
  bufferMs?: number; // Approved: 50 ms
  maxRetainedHistoryMs?: number; // default: 1000 ms
}

/**
 * Interpolates remote player positions using the approved 50 ms presentation buffer.
 * Holds position on buffer underrun without guessing future turns.
 * Traverses authoritative path waypoints at corners to prevent cutting through walls.
 */
export class RemotePlayerInterpolator {
  private playerSamples = new Map<string, RemoteSample[]>();

  readonly bufferMs: number;
  readonly maxRetainedHistoryMs: number;

  constructor(options?: RemoteInterpolatorOptions) {
    this.bufferMs = options?.bufferMs ?? DEFAULT_REMOTE_BUFFER_MS;
    this.maxRetainedHistoryMs = options?.maxRetainedHistoryMs ?? 1000;
  }

  /**
   * Adds an authoritative snapshot sample for a remote player.
   */
  addSample(playerId: string, sample: RemoteSample): void {
    let samples = this.playerSamples.get(playerId);
    if (!samples) {
      samples = [];
      this.playerSamples.set(playerId, samples);
    }

    // Insert maintaining ascending matchTimeMs order
    if (samples.length === 0 || sample.matchTimeMs >= samples[samples.length - 1]!.matchTimeMs) {
      samples.push(sample);
    } else {
      let insertIdx = samples.length;
      while (insertIdx > 0 && samples[insertIdx - 1]!.matchTimeMs > sample.matchTimeMs) {
        insertIdx--;
      }
      samples.splice(insertIdx, 0, sample);
    }

    // Prune samples older than maxRetainedHistoryMs from the latest sample
    const latestTime = samples[samples.length - 1]!.matchTimeMs;
    const threshold = latestTime - this.maxRetainedHistoryMs;
    while (samples.length > 2 && samples[0]!.matchTimeMs < threshold) {
      samples.shift();
    }
  }

  /**
   * Returns the interpolated position for a player at presentationTimeMs (which is matchTime - bufferMs).
   * Holds on underrun without guessing future turns.
   */
  getInterpolatedPosition(playerId: string, presentationTimeMs: number): Point | null {
    const samples = this.playerSamples.get(playerId);
    if (!samples || samples.length === 0) {
      return null;
    }

    if (samples.length === 1) {
      return { x: samples[0]!.x, y: samples[0]!.y };
    }

    // 1. Earlier than earliest sample: hold at earliest
    if (presentationTimeMs <= samples[0]!.matchTimeMs) {
      return { x: samples[0]!.x, y: samples[0]!.y };
    }

    // 2. Buffer underrun: later than latest sample: hold at latest
    const latest = samples[samples.length - 1]!;
    if (presentationTimeMs >= latest.matchTimeMs) {
      return { x: latest.x, y: latest.y };
    }

    // 3. Find bounding pair: S0 <= presentationTimeMs <= S1
    let s0 = samples[0]!;
    let s1 = samples[1]!;

    for (let i = 0; i < samples.length - 1; i++) {
      if (samples[i]!.matchTimeMs <= presentationTimeMs && presentationTimeMs <= samples[i + 1]!.matchTimeMs) {
        s0 = samples[i]!;
        s1 = samples[i + 1]!;
        break;
      }
    }

    const timeSpan = s1.matchTimeMs - s0.matchTimeMs;
    if (timeSpan <= 0) {
      return { x: s1.x, y: s1.y };
    }

    const t = Math.max(0, Math.min(1, (presentationTimeMs - s0.matchTimeMs) / timeSpan));

    // 4. Corner / turn waypoint handling:
    // If S1 provides authoritative traversed path waypoints, follow them proportionally
    if (s1.path && s1.path.length >= 2) {
      return interpolateAlongPath(s1.path, t);
    }

    // Standard linear interpolation between samples
    return {
      x: s0.x + t * (s1.x - s0.x),
      y: s0.y + t * (s1.y - s0.y),
    };
  }

  /** Hold the complete preceding publication when paths conflict on screen. */
  getConfirmedPositionAt(playerId: string, presentationTimeMs: number): Point | null {
    const samples = this.playerSamples.get(playerId);
    if (!samples?.length) return null;
    for (let i = samples.length - 1; i > 0; i--) {
      if (samples[i]!.matchTimeMs <= presentationTimeMs) return samples[i]!;
    }
    return samples[0]!;
  }

  /**
   * Returns whether the remote player is actively translating in the interpolation buffer
   * and what logical direction their motion vector indicates.
   */
  getInterpolatedMotion(playerId: string, presentationTimeMs: number): { moving: boolean; facing?: Heading } {
    const samples = this.playerSamples.get(playerId);
    if (!samples || samples.length < 2) {
      return { moving: false };
    }

    const latest = samples[samples.length - 1]!;
    if (presentationTimeMs >= latest.matchTimeMs || presentationTimeMs <= samples[0]!.matchTimeMs) {
      return { moving: false };
    }

    let s0 = samples[0]!;
    let s1 = samples[1]!;

    for (let i = 0; i < samples.length - 1; i++) {
      if (samples[i]!.matchTimeMs <= presentationTimeMs && presentationTimeMs <= samples[i + 1]!.matchTimeMs) {
        s0 = samples[i]!;
        s1 = samples[i + 1]!;
        break;
      }
    }

    const timeSpan = s1.matchTimeMs - s0.matchTimeMs;
    if (timeSpan <= 0) return { moving: false };
    const t = (presentationTimeMs - s0.matchTimeMs) / timeSpan;
    const segment = s1.path && s1.path.length >= 2 ? pathSegmentAt(s1.path, t) : null;
    const dx = segment ? segment.to.x - segment.from.x : s1.x - s0.x;
    const dy = segment ? segment.to.y - segment.from.y : s1.y - s0.y;
    const distSq = dx * dx + dy * dy;
    if (distSq < 0.0001) {
      return { moving: false };
    }

    let facing: Heading;
    if (Math.abs(dx) > Math.abs(dy)) {
      facing = dx > 0 ? "right" : "left";
    } else {
      facing = dy > 0 ? "down" : "up";
    }

    return { moving: true, facing };
  }

  /**
   * Clears samples for a single player (e.g. on elimination or departure).
   */
  clearPlayer(playerId: string): void {
    this.playerSamples.delete(playerId);
  }

  /**
   * Clears all samples for all players (e.g. on match end, recovery, disconnect).
   */
  clear(): void {
    this.playerSamples.clear();
  }

  getSampleCount(playerId: string): number {
    return this.playerSamples.get(playerId)?.length ?? 0;
  }
}

/**
 * Interpolates along a multi-segment path by fraction t in [0, 1].
 * Prevents straight interpolation from cutting corners through walls.
 */
function interpolateAlongPath(path: readonly Point[], t: number): Point {
  if (path.length === 0) return { x: 0, y: 0 };
  if (path.length === 1 || t <= 0) return { x: path[0]!.x, y: path[0]!.y };
  if (t >= 1) return { x: path[path.length - 1]!.x, y: path[path.length - 1]!.y };

  const segment = pathSegmentAt(path, t);
  return segment ? {
    x: segment.from.x + segment.fraction * (segment.to.x - segment.from.x),
    y: segment.from.y + segment.fraction * (segment.to.y - segment.from.y),
  } : { ...path[0]! };
}

// Position and animation use the same segment at a turn, including routes whose
// final displacement is zero. Ignore repeated waypoints from stationary steps.
function pathSegmentAt(path: readonly Point[], t: number): { from: Point; to: Point; fraction: number } | null {

  // Calculate segment lengths
  let totalLength = 0;
  const segmentLengths: number[] = [];

  for (let i = 0; i < path.length - 1; i++) {
    const segDist = Math.hypot(path[i + 1]!.x - path[i]!.x, path[i + 1]!.y - path[i]!.y);
    segmentLengths.push(segDist);
    totalLength += segDist;
  }

  if (totalLength <= 1e-6) {
    return null;
  }

  const targetDist = t * totalLength;
  let accumulated = 0;

  for (let i = 0; i < segmentLengths.length; i++) {
    const segLen = segmentLengths[i]!;
    if (segLen > 0 && accumulated + segLen >= targetDist) {
      const segT = (targetDist - accumulated) / segLen;
      const p0 = path[i]!;
      const p1 = path[i + 1]!;
      return { from: p0, to: p1, fraction: segT };
    }
    accumulated += segLen;
  }

  return null;
}

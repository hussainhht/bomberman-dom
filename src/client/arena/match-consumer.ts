import { GusIdleController } from "./gus-parade-idle.js";
import { WalterIdleController } from "./walter-purity-idle.js";
import { JesseIdleController } from "./jesse-idle.js";
// Authoritative match state consumer and presenter.
// Implements the Approved snapshot and publication policies from MATCH_SYNC.md,
// TIMING.md, and MESSAGES.md:
// - Atomic full-snapshot application with sequence validation (duplicate/stale rejection).
// - Live-state gap recovery marking capture incomplete.
// - Integration with LocalMovementPredictor and RemotePlayerInterpolator.
// - Authoritative bombs, flames, destroyed blocks, and pickups.
// - Transient transition preservation for short-lived explosions.
// - Immediate application of confirmed lives, protection, elimination, and outcome.
// - Frozen presentation flush on match end.

import type { Point, MovementCollision } from "../../game/movement-compat.js";
import { playerBodiesOverlap } from "../../game/movement.js";
import { cellCenter } from "./geometry.js";
import { placeCombatLabels } from "./combat-presentation.js";
import { playerIdleFrame, walterIdleOffsetY } from "./player-animation.js";
import {
  LocalMovementPredictor,
  RemotePlayerInterpolator,
} from "./movement-sync.js";
import type { FixturePlayer, FixtureEntity, FixtureUpgrades } from "./fixture.js";
import { URGENT_FUSE_MS } from "./combat-fixture.js";
import type { FixtureBomb, FixtureEffect, FixtureFlame, FixturePickup, FixtureWarning } from "./combat-fixture.js";
import { formatRemainingMatchTime } from "../hud/match-timer.js";
import type { AbilityEffectRecord, PlayerAbilityState } from "../../shared/abilities.js";
import type { GameMode } from "../../shared/game-mode.js";
import type { StandingRecord } from "../../shared/standings.js";

export const MATCH_TIME_LIMIT_MS = 300_000;


export interface AuthoritativePlayerRecord {
  id: string;
  nickname: string;
  characterId: string;
  appearance: "walter" | "jesse" | "hank" | "gus" | "mike" | "saul" | "tuco" | "skyler";
  x: number;
  y: number;
  facing: "up" | "down" | "left" | "right";
  lives: number;
  eliminated: boolean;
  protectedUntilMs: number;
  bombCapacity: number;
  placedBombs: number;
  flameRange: number;
  speedTilesPerSecond: number;
  speedLevel: number;
  /** Logical time when a collected poison debuff ends. Movement uses the reduced speed until then. */
  poisonUntilMs?: number | undefined;
  /** Upgrades actually gained, so a death can return one of them. */
  collectedUpgrades?: ("bomb_capacity" | "flame_range" | "speed")[] | undefined;
  ackSeq?: number | undefined;
  bombExitAllowances?: string[] | undefined;
  lastTravelDirection?: "up" | "down" | "left" | "right" | "none" | undefined;
  lastRequestedDirection?: "up" | "down" | "left" | "right" | "none" | undefined;
  turnBufferMs?: number | undefined;
  path?: Point[] | undefined;
  /** Bad Blood only. Classic records never carry it. */
  ability?: PlayerAbilityState | undefined;
}

export interface AuthoritativeBombRecord {
  id: string;
  ownerPlayerId: string;
  x: number;
  y: number;
  placedAtMs: number;
  explodeAtMs: number;
  range: number;
  /** Placed bombs do not move. Rain bombs use the same stationary placement. */
  stationary?: boolean;
  source?: "player" | "rain";
  /** Bad Blood only: a remote charge, or a longer blast. Fakes are never labelled. */
  variant?: "remote" | "blowout" | undefined;
}

export interface AuthoritativeWarningRecord {
  id: string;
  x: number;
  y: number;
  warnAtMs: number;
  detonateAtMs: number;
}

export interface AuthoritativeFlameRecord {
  id: string;
  cells: { x: number; y: number }[];
  startedAtMs: number;
  endsAtMs: number;
}

export interface AuthoritativePickupRecord {
  id: string;
  x: number;
  y: number;
  kind: "bomb_capacity" | "flame_range" | "speed" | "poison";
  /** Cosmetic only. Both skins grant +1 bomb capacity. */
  skin?: "meth" | "fulminated_mercury" | undefined;
}

export interface AuthoritativeOutcomeRecord {
  kind: "winner" | "draw";
  winnerPlayerId: string | null;
  reason: "last_player_standing" | "no_survivors" | "time_limit" | "only_bots_left";
  endedAtMatchTimeMs: number;
  /** Final ranking, first place first. Older recordings lack it. */
  standings?: readonly Readonly<StandingRecord>[] | undefined;
}

export interface AuthoritativeTransition {
  kind: "detonation" | "block_destroyed" | "pickup_spawned" | "pickup_collected";
  matchTimeMs: number;
  bombId?: string | undefined;
  blockId?: string | undefined;
  pickupId?: string | undefined;
  flameCells?: { x: number; y: number }[] | undefined;
}

export interface GameStartPayload {
  rulesVersion?: string;
  gameMode?: GameMode;
  map: {
    settingId: string;
    columns: number;
    rows: number;
    walls: string[];
    blocks?: Record<string, { x: number; y: number }>;
  };
  state: {
    players: Record<string, AuthoritativePlayerRecord>;
    blocks?: Record<string, { x: number; y: number }>;
    bombs?: Record<string, AuthoritativeBombRecord>;
    flames?: Record<string, AuthoritativeFlameRecord>;
    powerups?: Record<string, AuthoritativePickupRecord>;
    warnings?: Record<string, AuthoritativeWarningRecord>;
    effects?: Record<string, AbilityEffectRecord>;
    outcome?: AuthoritativeOutcomeRecord | null;
  };
}

export interface GameUpdatePayload {
  state: {
    players: Record<string, AuthoritativePlayerRecord>;
    blocks?: Record<string, { x: number; y: number }>;
    bombs?: Record<string, AuthoritativeBombRecord>;
    flames?: Record<string, AuthoritativeFlameRecord>;
    powerups?: Record<string, AuthoritativePickupRecord>;
    warnings?: Record<string, AuthoritativeWarningRecord>;
    effects?: Record<string, AbilityEffectRecord>;
    outcome?: AuthoritativeOutcomeRecord | null;
  };
  transitions?: AuthoritativeTransition[] | undefined;
}

export interface GameEndPayload {
  state: {
    players: Record<string, AuthoritativePlayerRecord>;
    blocks?: Record<string, { x: number; y: number }>;
    bombs?: Record<string, AuthoritativeBombRecord>;
    flames?: Record<string, AuthoritativeFlameRecord>;
    powerups?: Record<string, AuthoritativePickupRecord>;
    warnings?: Record<string, AuthoritativeWarningRecord>;
    effects?: Record<string, AbilityEffectRecord>;
    outcome: AuthoritativeOutcomeRecord;
  };
  transitions?: AuthoritativeTransition[] | undefined;
}

/** Shared by live play and replay. */
export function abilityEffectEntities(effects: Iterable<Readonly<AbilityEffectRecord>>): FixtureEffect[] {
  return Array.from(effects, effect => ({
    id: effect.id, kind: "effect" as const, effect: effect.kind,
    ...(effect.pickup ? { pickup: effect.pickup } : {}), ...cellCenter(effect.x, effect.y),
  }));
}

export function abilityConditions(ability: Readonly<PlayerAbilityState> | undefined, matchTimeMs: number) {
  if (!ability) return {};
  return {
    hasted: ability.hasteUntilMs > matchTimeMs,
    slowed: ability.slowUntilMs > matchTimeMs,
    surging: ability.surgeUntilMs > matchTimeMs,
  };
}

/** Receives only the publications accepted by this consumer. */
export interface MatchCapturePort {
  startCapture(matchId: string, seq: number, tick: number, matchTimeMs: number, payload: GameStartPayload): void;
  recordUpdate(seq: number, tick: number, matchTimeMs: number, payload: GameUpdatePayload): void;
  recordEnd(seq: number, tick: number, matchTimeMs: number, payload: GameEndPayload, isGapIncomplete: boolean): void;
  abortCapture(): void;
}

export interface MatchConsumerOptions {
  localPlayerId: string;
  movementPredictor?: LocalMovementPredictor | undefined;
  remoteInterpolator?: RemotePlayerInterpolator | undefined;
  captureSession?: MatchCapturePort | undefined;
}

/**
 * Manages authoritative match state, applying updates atomically,
 * rejecting stale/duplicate sequences, tracking gap recovery,
 * and presenting synchronized entities for Rel3c DOM rendering.
 */
export class AuthoritativeMatchConsumer {
  readonly movementPredictor: LocalMovementPredictor;
  readonly remoteInterpolator: RemotePlayerInterpolator;
  readonly captureSession?: MatchCapturePort | undefined;

  private readonly gusIdle = new GusIdleController();
  private readonly walterIdle = new WalterIdleController();
  private readonly jesseIdle = new JesseIdleController();
  private localPlayerId: string;
  private matchId: string | null = null;
  private lastSeq = -1;
  private lastTick = 0;
  private matchTimeMs = 0;
  private presentationTimeMs = 0;
  private presentationStarted = false;
  private walkPhaseMs = new Map<string, number>();
  private walkMoving = new Map<string, boolean>();
  private lastStepDtMs = 0;
  private captureIncomplete = false;
  private isFinished = false;

  private mapColumns = 13;
  private mapRows = 11;
  private mapSettingId = "super_meth_lab";
  private wallRows: readonly string[] = [];
  private walls = new Set<string>(); // "col,row"
  private blocks = new Map<string, { id: string; x: number; y: number }>();
  private players = new Map<string, AuthoritativePlayerRecord>();
  private readonly playerBodies: Point[] = [];
  private bombs = new Map<string, AuthoritativeBombRecord>();
  private flames = new Map<string, AuthoritativeFlameRecord>();
  private pickups = new Map<string, AuthoritativePickupRecord>();
  private warnings = new Map<string, AuthoritativeWarningRecord>();
  private effects = new Map<string, AbilityEffectRecord>();
  private readonly ownFakes = new Set<string>();
  private preservedTransitions: AuthoritativeTransition[] = [];
  private outcome: AuthoritativeOutcomeRecord | null = null;

  constructor(options: MatchConsumerOptions) {
    this.localPlayerId = options.localPlayerId;
    this.movementPredictor = options.movementPredictor ?? new LocalMovementPredictor();
    this.remoteInterpolator = options.remoteInterpolator ?? new RemotePlayerInterpolator();
    this.captureSession = options.captureSession;
  }

  /**
   * Applies the initial authoritative match data (game:start).
   */
  applyGameStart(
    matchId: string,
    seq: number,
    tick: number,
    matchTimeMs: number,
    payload: GameStartPayload,
    localPlayerId = this.localPlayerId,
  ): boolean {
    this.localPlayerId = localPlayerId;
    this.matchId = matchId;
    this.jesseIdle.reset(matchId);
    this.walterIdle.reset(matchId);
    this.gusIdle.reset(matchId);
    this.lastSeq = seq;
    this.lastTick = tick;
    this.matchTimeMs = matchTimeMs;
    this.presentationTimeMs = Math.max(0, matchTimeMs - this.remoteInterpolator.bufferMs);
    this.presentationStarted = false;
    this.walkPhaseMs.clear();
    this.walkMoving.clear();
    this.lastStepDtMs = 0;
    this.remoteInterpolator.clear();
    this.captureIncomplete = false;
    this.isFinished = false;
    this.outcome = null;
    this.preservedTransitions = [];

    // Parse map geometry
    this.mapColumns = payload.map.columns;
    this.mapRows = payload.map.rows;
    this.mapSettingId = payload.map.settingId;
    this.wallRows = [...payload.map.walls];
    this.walls.clear();
    for (let r = 0; r < payload.map.walls.length; r++) {
      const rowStr = payload.map.walls[r]!;
      for (let c = 0; c < rowStr.length; c++) {
        if (rowStr[c] === "#") {
          this.walls.add(`${c},${r}`);
        }
      }
    }

    // Populate initial blocks
    this.blocks.clear();
    const initBlocks = payload.state.blocks ?? payload.map.blocks ?? {};
    for (const [id, pos] of Object.entries(initBlocks)) {
      this.blocks.set(id, { id, x: pos.x, y: pos.y });
    }

    this.applyPlayerSnapshot(payload.state.players, matchTimeMs);
    const local = this.players.get(this.localPlayerId);
    if (local) {
      this.movementPredictor.init({
        x: local.x,
        y: local.y,
        matchTimeMs,
        speed: local.speedTilesPerSecond,
        lastTravelDirection: local.lastTravelDirection,
        lastRequestedDirection: local.lastRequestedDirection,
        turnBufferMs: local.turnBufferMs,
      });
    }
    if (!local || local.eliminated || local.lives === 0) {
      this.movementPredictor.eliminate();
    }

    // Clear dynamic entities
    this.bombs.clear();
    this.flames.clear();
    this.pickups.clear();
    this.warnings.clear();
    this.effects.clear();
    this.ownFakes.clear();

    if (this.captureSession) {
      this.captureSession.startCapture(matchId, seq, tick, matchTimeMs, payload);
    }

    return true;
  }

  /**
   * Applies an authoritative update snapshot (game:update).
   * Validates sequence order: ignores stale/duplicate sequences,
   * recovers atomically on gaps (marking capture incomplete).
   */
  applyGameUpdate(
    matchId: string,
    seq: number,
    tick: number,
    matchTimeMs: number,
    payload: GameUpdatePayload,
  ): boolean {
    if (this.isFinished) return false;
    if (this.matchId && matchId !== this.matchId) return false;

    // Sequence check per MATCH_SYNC.md
    if (seq <= this.lastSeq) {
      // Stale or duplicate update, ignore
      return false;
    }

    if (seq > this.lastSeq + 1) {
      // Gap detected with full snapshot: recover live baseline, mark capture incomplete
      this.captureIncomplete = true;
    }

    this.lastSeq = seq;
    this.lastTick = tick;
    this.matchTimeMs = Math.max(this.matchTimeMs, matchTimeMs);
    // Anchor once, then advance only by frame elapsed time. Re-anchoring every
    // packet turns early/batched delivery into a visible jump in remote motion.
    // Rebase after a long stall rather than sampling history already evicted.
    if (!this.presentationStarted || this.matchTimeMs - this.presentationTimeMs > this.remoteInterpolator.maxRetainedHistoryMs) {
      this.presentationTimeMs = Math.max(0, this.matchTimeMs - this.remoteInterpolator.bufferMs);
      this.presentationStarted = true;
    }

    // Atomically replace dynamic entities
    this.applyStatePayload(payload.state, matchTimeMs);

    // Preserve transient transitions
    if (payload.transitions && payload.transitions.length > 0) {
      this.preservedTransitions.push(...payload.transitions);
      // Keep transitions bounded
      if (this.preservedTransitions.length > 100) {
        this.preservedTransitions = this.preservedTransitions.slice(-50);
      }
    }

    if (this.captureSession) {
      this.captureSession.recordUpdate(seq, tick, matchTimeMs, payload);
    }

    return true;
  }

  /**
   * Applies the final authoritative game outcome (game:end).
   * Freezes final match time, applies the outcome record, and stops local prediction.
   */
  applyGameEnd(
    matchId: string,
    seq: number,
    tick: number,
    matchTimeMs: number,
    payload: GameEndPayload,
  ): boolean {
    if (this.matchId && matchId !== this.matchId) return false;
    if (this.isFinished || seq <= this.lastSeq) return false;
    if (seq > this.lastSeq + 1) this.captureIncomplete = true;

    this.lastSeq = seq;
    this.lastTick = tick;
    this.matchTimeMs = matchTimeMs;
    this.isFinished = true;
    this.outcome = payload.state.outcome;

    this.applyStatePayload(payload.state, matchTimeMs);

    // Stop local prediction immediately upon match end
    this.movementPredictor.eliminate();

    if (this.captureSession) {
      this.captureSession.recordEnd(seq, tick, matchTimeMs, payload, this.captureIncomplete);
    }

    return true;
  }

  private applyStatePayload(
    state: GameUpdatePayload["state"],
    matchTimeMs: number,
  ): void {
    // 1. Update blocks
    this.blocks.clear();
    if (state.blocks) {
      for (const [id, pos] of Object.entries(state.blocks)) {
        this.blocks.set(id, { id, x: pos.x, y: pos.y });
      }
    }

    // 2. Update players
    this.applyPlayerSnapshot(state.players, matchTimeMs);

    // 3. Update bombs
    this.bombs.clear();
    if (state.bombs) {
      for (const [id, bomb] of Object.entries(state.bombs)) {
        this.bombs.set(id, { ...bomb, id });
      }
    }

    // Reconcile only once players, bombs, and blocks all represent this snapshot.
    const local = this.players.get(this.localPlayerId);
    if (!local || local.eliminated || local.lives === 0) {
      this.movementPredictor.eliminate();
    } else {
      this.movementPredictor.onServerSnapshot({
        x: local.x,
        y: local.y,
        speed: local.speedTilesPerSecond,
        ackSeq: local.ackSeq ?? 0,
        matchTimeMs,
        bombExitAllowances: local.bombExitAllowances,
        lastTravelDirection: local.lastTravelDirection,
        lastRequestedDirection: local.lastRequestedDirection,
        turnBufferMs: local.turnBufferMs,
      }, this.getCollisionQuery());
    }

    // 4. Update flames
    this.flames.clear();
    if (state.flames) {
      for (const [id, flame] of Object.entries(state.flames)) {
        this.flames.set(id, { ...flame, id });
      }
    }

    // 5. Update pickups
    this.pickups.clear();
    if (state.powerups) {
      for (const [id, pickup] of Object.entries(state.powerups)) {
        this.pickups.set(id, { ...pickup, id });
      }
    }

    this.warnings.clear();
    if (state.warnings) {
      for (const [id, warning] of Object.entries(state.warnings)) {
        this.warnings.set(id, { ...warning, id });
      }
    }

    this.effects.clear();
    for (const [id, effect] of Object.entries(state.effects ?? {})) this.effects.set(id, { ...effect, id });
  }

  private applyPlayerSnapshot(players: GameUpdatePayload["state"]["players"], matchTimeMs: number): void {
    for (const id of this.players.keys()) {
      if (!Object.hasOwn(players, id)) this.remoteInterpolator.clearPlayer(id);
    }
    this.players.clear();
    this.playerBodies.length = 0;
    for (const [id, record] of Object.entries(players)) {
      const player = { ...record, id };
      this.players.set(id, player);
      // Keep a local confirmed sample on the same timeline as the remote sprites.
      this.remoteInterpolator.addSample(id, { matchTimeMs, x: player.x, y: player.y, path: player.path });
      if (id !== this.localPlayerId && !player.eliminated && player.lives > 0) {
        this.playerBodies.push(player);
      }
    }
  }

  /**
   * Uses the latest confirmed terrain, bombs, and living remote player bodies.
   */
  getCollisionQuery(): MovementCollision {
    const walls = this.walls;
    const blocks = this.blocks;
    const bombs = this.bombs;

    return {
      mapWidth: this.mapColumns,
      mapHeight: this.mapRows,
      playerBodies: this.playerBodies,
      isBlocked(col, row) {
        const key = `${col},${row}`;
        if (walls.has(key)) return true;
        for (const block of blocks.values()) {
          if (Math.floor(block.x) === col && Math.floor(block.y) === row) {
            return true;
          }
        }
        return false;
      },
      hasBomb(col, row) {
        for (const bomb of bombs.values()) {
          if (Math.floor(bomb.x) === col && Math.floor(bomb.y) === row) {
            return true;
          }
        }
        return false;
      },
    };
  }

  /**
   * Returns current formatted remaining match time ("05:00", "04:59" ... "00:00").
   */
  getFormattedRemainingTime(): string {
    return formatRemainingMatchTime(this.matchTimeMs, MATCH_TIME_LIMIT_MS);
  }

  /**
   * Pace remote display on the match timeline using frame elapsed time. Browser
   * uptime has a different origin and must never be used as a match timestamp.
   * Stop at the newest confirmed sample when delivery stalls.
   */
  advancePresentation(elapsedMs: number): void {
    if (this.isFinished || !Number.isFinite(elapsedMs) || elapsedMs <= 0) return;
    // Keep exact 1:1 pacing across normal packet jitter; gently servo back only
    // when genuine lag/stall drift exceeds 85 ms so motion never teleports.
    const target = Math.max(0, this.matchTimeMs - this.remoteInterpolator.bufferMs);
    const drift = target - this.presentationTimeMs;
    const rate = Math.abs(drift) > 85 ? Math.max(0.92, Math.min(1.08, 1 + drift / 320)) : 1;
    this.presentationTimeMs = Math.min(this.matchTimeMs, this.presentationTimeMs + elapsedMs * rate);
    this.lastStepDtMs += elapsedMs;
  }

  alignPresentationToAuthority(): void {
    this.presentationTimeMs = this.matchTimeMs;
  }

  /** Serializable authoritative map identity/dimensions for presentation only. */
  getMapPresentation() {
    return { settingId: this.mapSettingId, columns: this.mapColumns, rows: this.mapRows };
  }

  getWallRows(): readonly string[] {
    return this.wallRows;
  }

  /**
   * Projects scene entities for DOM/CSS rendering. A caller can render
   * authoritative walls separately from the same grid using getWallRows().
   * An explicit presentationTimeMs is elapsed match time, not browser uptime.
   */
  getSceneEntities(presentationTimeMs?: number, includeWalls = true, includeCollisionDebug = false, paused = false): FixtureEntity[] {
    const entities: FixtureEntity[] = [];
    this.jesseIdle.retain(Array.from(this.players.keys()));
    this.walterIdle.retain(Array.from(this.players.keys()));
    this.gusIdle.retain(Array.from(this.players.keys()));
    const pTime = presentationTimeMs ?? this.presentationTimeMs;
    const strideDt = presentationTimeMs === undefined && !paused && !this.isFinished ? this.lastStepDtMs : 0;
    if (presentationTimeMs === undefined) this.lastStepDtMs = 0;

    // 1. Solid Walls
    if (includeWalls) {
      for (const key of this.walls) {
        const [colStr, rowStr] = key.split(",");
        const col = Number.parseInt(colStr ?? "", 10);
        const row = Number.parseInt(rowStr ?? "", 10);
        entities.push({
          id: `wall-${col}-${row}`,
          kind: "wall",
          ...cellCenter(col, row),
        });
      }
    }

    // 2. Destructible Blocks
    for (const block of this.blocks.values()) {
      entities.push({
        id: block.id,
        kind: "block",
        ...cellCenter(Math.floor(block.x), Math.floor(block.y)),
      });
    }

    // 3. Bomb-rain warnings, then stationary bombs
    for (const warning of this.warnings.values()) {
      entities.push({
        id: warning.id,
        kind: "warning",
        ...cellCenter(warning.x, warning.y),
      } as FixtureWarning);
    }

    for (const bomb of this.bombs.values()) {
      entities.push({
        id: bomb.id,
        kind: "bomb",
        ...cellCenter(Math.floor(bomb.x), Math.floor(bomb.y)),
        ...(bomb.explodeAtMs - this.matchTimeMs <= URGENT_FUSE_MS ? { urgent: true } : {}),
        ...(bomb.variant ? { variant: bomb.variant } : {}),
        ...(this.ownFakes.has(bomb.id) ? { ownFake: true } : {}),
      } as FixtureBomb);
    }

    entities.push(...abilityEffectEntities(this.effects.values()));

    // 4. Flames (expand multi-cell explosions)
    for (const flame of this.flames.values()) {
      for (const cell of flame.cells) {
        entities.push({
          id: `${flame.id}-${cell.x}-${cell.y}`,
          kind: "flame",
          ...cellCenter(cell.x, cell.y),
        } as FixtureFlame);
      }
    }

    // 5. Pickups
    for (const pickup of this.pickups.values()) {
      entities.push({
        id: pickup.id,
        kind: "pickup",
        pickup: pickup.kind,
        ...(pickup.skin ? { skin: pickup.skin } : {}),
        ...cellCenter(Math.floor(pickup.x), Math.floor(pickup.y)),
      } as FixturePickup);
    }

    // 6. Players: local uses predicted visual position; remote uses interpolated position
    const firstPlayerIndex = entities.length;
    let localEntity: FixturePlayer | undefined;
    for (const p of this.players.values()) {
      let x = p.x;
      let y = p.y;
      let facing: "up" | "right" | "down" | "left" = p.facing;
      let moving = false;

      if (p.id === this.localPlayerId) {
        if (!p.eliminated && p.lives > 0 && !this.isFinished && !paused) {
          const vis = this.movementPredictor.getVisualPosition();
          x = vis.x;
          y = vis.y;
          const activeDir = this.movementPredictor.getActiveDirection();
          if (activeDir !== "none") {
            moving = this.movementPredictor.hasLocalMotion();
            facing = activeDir;
          }
        }
      } else {
        if (!p.eliminated && p.lives > 0 && !this.isFinished && !paused) {
          const interp = this.remoteInterpolator.getInterpolatedPosition(p.id, pTime);
          if (interp) {
            x = interp.x;
            y = interp.y;
          }
          const motion = this.remoteInterpolator.getInterpolatedMotion(p.id, pTime);
          moving = motion.moving;
          if (motion.facing && motion.facing !== "none") {
            facing = motion.facing;
          }
        }
      }

      const jessePose = p.appearance === "jesse"
        ? this.jesseIdle.sample(p.id, this.matchTimeMs, moving, p.eliminated, facing) : null;
      const walterPose = p.appearance === "walter"
        ? this.walterIdle.sample(p.id, this.matchTimeMs, moving, p.eliminated, facing) : null;
      const gusPose = p.appearance === "gus"
        ? this.gusIdle.sample(p.id, this.matchTimeMs, moving, p.eliminated, facing) : null;
      let walkFrame = 0;
      if (moving && !p.eliminated) {
        if (presentationTimeMs !== undefined) {
          walkFrame = Math.floor((pTime / 120) % 6);
        } else {
          const wasMoving = this.walkMoving.get(p.id) ?? false;
          const speedScale = Math.max(0.75, Math.min(1.65, (p.speedTilesPerSecond || 3) / 3));
          // Start immediately on stride pose 1 when stepping out from idle so
          // pressing a direction key gives instant visual feedback.
          const prevPhase = wasMoving ? (this.walkPhaseMs.get(p.id) ?? 120) : 120;
          const nextPhase = (prevPhase + strideDt * speedScale) % 720;
          this.walkPhaseMs.set(p.id, nextPhase);
          walkFrame = Math.floor(nextPhase / 120) % 6;
        }
      } else if (presentationTimeMs === undefined) {
        this.walkPhaseMs.set(p.id, 0);
      }
      if (presentationTimeMs === undefined) this.walkMoving.set(p.id, moving && !p.eliminated);
      const frame = !moving && !p.eliminated
        ? gusPose?.frame ?? walterPose?.frame ?? jessePose?.frame ?? playerIdleFrame(p.appearance, this.matchTimeMs)
        : moving ? walkFrame : 0;
      const isProtected = p.protectedUntilMs > this.matchTimeMs;

      const upgrades: FixtureUpgrades = {
        bombCapacity: p.bombCapacity,
        placedBombs: p.placedBombs,
        flameRange: p.flameRange,
        speedLevel: p.speedLevel,
      };

      const player: FixturePlayer = {
        id: p.id,
        kind: "player",
        name: p.nickname,
        character: p.characterId.includes("walter")
          ? "Walter White"
          : p.characterId.includes("jesse")
            ? "Jesse"
            : p.characterId.includes("hank")
              ? "Hank"
              : p.characterId.includes("mike")
                ? "Mike"
                : p.characterId.includes("saul")
                  ? "Saul Goodman"
                  : p.characterId.includes("tuco")
                    ? "Tuco Salamanca"
                    : p.characterId.includes("skyler")
                      ? "Skyler White"
                      : "Gus Fring",
        appearance: p.appearance,
        lives: p.lives,
        eliminated: p.eliminated || p.lives === 0,
        protected: isProtected,
        poisoned: (p.poisonUntilMs ?? 0) > this.matchTimeMs,
        ...abilityConditions(p.ability, this.matchTimeMs),
        upgrades,
        x,
        y,
        ...(includeCollisionDebug ? { collisionCenter: { x: p.x, y: p.y } } : {}),
        facing,
        moving,
        frame,
        ...(jessePose ? { idleAnimation: jessePose.variant } : {}),
        ...(walterPose ? { idleAnimation: walterPose.variant } : {}),
        ...(gusPose ? { idleAnimation: gusPose.variant } : {}),
        ...(p.appearance === "walter" ? { idleOffsetY: !moving && !p.eliminated && walterPose?.variant !== "purity"
          ? walterIdleOffsetY(this.matchTimeMs) : 0 } : {}),
      };
      entities.push(player);
      if (p.id === this.localPlayerId) localEntity = player;
    }

    if (!this.isFinished && presentedBodiesOverlap(entities, firstPlayerIndex)) {
      // A local projection can lead the buffered remote players. First try
      // putting the local player on their timeline.
      if (localEntity && !localEntity.eliminated) {
        const buffered = this.remoteInterpolator.getInterpolatedPosition(this.localPlayerId, pTime);
        if (buffered) { localEntity.x = buffered.x; localEntity.y = buffered.y; }
      }
      // Independent path fractions can also conflict between remote players.
      // Hold an actual shared publication until the displayed paths are clear.
      if (presentedBodiesOverlap(entities, firstPlayerIndex)) {
        for (let i = firstPlayerIndex; i < entities.length; i++) {
          const entity = entities[i]!;
          if (entity.kind !== "player" || entity.eliminated) continue;
          const confirmed = this.remoteInterpolator.getConfirmedPositionAt(entity.id, pTime);
          if (confirmed) { entity.x = confirmed.x; entity.y = confirmed.y; }
          entity.moving = false;
        }
      }
    }

    placeCombatLabels(entities, firstPlayerIndex, this.mapColumns, this.mapRows);
    return entities;
  }

  /** The server names a fake only to the player who left it. */
  markOwnFake(bombId: string): void {
    this.ownFakes.add(bombId);
  }

  getPlayers(): AuthoritativePlayerRecord[] {
    return Array.from(this.players.values());
  }

  getPlayer(id: string): AuthoritativePlayerRecord | undefined {
    return this.players.get(id);
  }

  getOutcome(): AuthoritativeOutcomeRecord | null {
    return this.outcome;
  }

  isMatchFinished(): boolean {
    return this.isFinished;
  }

  isCaptureIncomplete(): boolean {
    return this.captureIncomplete;
  }

  getMatchTimeMs(): number {
    return this.matchTimeMs;
  }

  getLastSeq(): number {
    return this.lastSeq;
  }

  getPreservedTransitions(): readonly AuthoritativeTransition[] {
    return this.preservedTransitions;
  }

  /**
   * Resets consumer state, clearing entities and prediction/interpolation buffers.
   */
  clear(): void {
    this.captureSession?.abortCapture();
    this.jesseIdle.reset();
    this.walterIdle.reset();
    this.gusIdle.reset();
    this.matchId = null;
    this.mapSettingId = "super_meth_lab";
    this.mapColumns = 13;
    this.mapRows = 11;
    this.wallRows = [];
    this.lastSeq = -1;
    this.lastTick = 0;
    this.matchTimeMs = 0;
    this.presentationTimeMs = 0;
    this.presentationStarted = false;
    this.walkPhaseMs.clear();
    this.walkMoving.clear();
    this.lastStepDtMs = 0;
    this.captureIncomplete = false;
    this.isFinished = false;
    this.outcome = null;
    this.preservedTransitions = [];
    this.walls.clear();
    this.blocks.clear();
    this.players.clear();
    this.playerBodies.length = 0;
    this.bombs.clear();
    this.flames.clear();
    this.pickups.clear();
    this.warnings.clear();
    this.movementPredictor.clear();
    this.remoteInterpolator.clear();
  }
}

function presentedBodiesOverlap(entities: readonly FixtureEntity[], firstPlayerIndex: number): boolean {
  for (let i = firstPlayerIndex; i < entities.length; i++) {
    const a = entities[i]!;
    if (a.kind !== "player" || a.eliminated || a.lives === 0) continue;
    for (let j = i + 1; j < entities.length; j++) {
      const b = entities[j]!;
      if (b.kind === "player" && !b.eliminated && b.lives > 0 && playerBodiesOverlap(a, b)) return true;
    }
  }
  return false;
}

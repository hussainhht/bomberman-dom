import { DEFAULT_MAP_SIZE, type MapId, type MapSize } from "../shared/constants.js";
import { PROTOCOL_VERSION } from "../shared/protocol/common.js";
import type { GameMapData, GamePlayers, GameStartMessage, GameUpdateMessage, MoveDirection } from "../shared/protocol/game.js";
import { assignSpawns, generateMap, getTile } from "../game/map.js";
import { BASE_SPEED_TILES_PER_SECOND, movePlayer, type MovementCollision, type MovementState } from "../game/movement.js";
import {
  buildPlayerMovementSnapshot,
  isMovementInputExpired,
  movementExpiryServerTimeMs,
  nextFacing,
  type Facing,
} from "../game/movementSnapshot.js";

// Server adapter for the movement slice of a match (C5). It owns admission, the fixed
// step schedule and publication data; every position comes from Qasim's movePlayer and
// buildPlayerMovementSnapshot in src/game. It reads no clock, randomness or sockets:
// the caller supplies server-process monotonic time and the seed. The planned
// createMatch/stepMatch/getMatchSnapshot (INTERFACES.md) would replace this adapter.

// Approved TIMING.md values: 60 fixed steps/s, a routine snapshot every third step,
// and at most 1,000 ms (60 steps) of retained backlog.
export const STEP_INTERVAL_MS = 1000 / 60;
export const PUBLISH_EVERY_STEPS = 3;
export const MAX_BACKLOG_STEPS = 60;
// Order-preserving bound on admitted-but-unapplied intentions per player (budget Open).
export const MAX_PENDING_INTENTS = 16;
export const RULES_VERSION = "movement-slice-1";
// Approved GAME_RULES.md match limit: 300,000 ms of logical match time from arena time 0
// (step 18,000 at 60 steps/s). It is published in the initial configuration so every
// client shows the same HUD limit. This movement slice does not enforce it: the timeout
// outcome belongs to Qasim's B5 rules and the final state to the not-yet-built game:end.
export const MATCH_LIMIT_MS = 300_000;
export const LAYOUT_ID = "generic_pillars";

export type MovementIntent = { inputSeq: number; direction: MoveDirection };
export type MovementDisposition =
  | { status: "accepted"; inputSeq: number }
  | { status: "ignored"; reason: "not_participant" | "departed" | "stale_sequence" };

export type MovementMatchOptions = {
  matchId: string;
  roomId: string;
  settingId: MapId;
  // Square grid chosen in the lobby before the countdown. Defaults to 15×15.
  mapSize?: MapSize;
  // Final roster in room admission order (2-4 players); identity is the server UUID.
  players: readonly { id: string; nickname: string }[];
  seed: number;
  // Server-process monotonic time of tick 0.
  startedAtMs: number;
};

type QueuedIntent = MovementIntent & { receivedAtMs: number };
type Participant = {
  id: string;
  nickname: string;
  active: boolean;
  movement: MovementState;
  facing: Facing;
  direction: MoveDirection;
  queue: QueuedIntent[];
  acceptedInputSeq: number;
  settledInputSeq: number;
  appliedAtMatchTimeMs: number;
  acceptedAtServerTimeMs: number;
};

export function createMovementMatch(options: MovementMatchOptions) {
  const { matchId, roomId, startedAtMs } = options;
  const mapSize = options.mapSize ?? DEFAULT_MAP_SIZE;
  const tiles = generateMap(options.seed, mapSize);
  const spawns = assignSpawns(options.players.map((player) => player.id), mapSize);
  // Walls, intact blocks and anything outside the grid stop movement; the rule module
  // owns everything else (body size, sweeps, corner assistance). No bombs exist yet.
  const collision: MovementCollision = {
    isSolid: (cellX, cellY) => getTile(tiles, cellX, cellY) !== "floor",
    hasBomb: () => false,
  };
  const participants = new Map<string, Participant>();
  for (const [index, player] of options.players.entries()) {
    const spawn = spawns[index]!;
    participants.set(player.id, {
      id: player.id,
      nickname: player.nickname,
      active: true,
      // The start cell becomes its centre exactly once (CONVENTIONS.md anchors).
      movement: { x: spawn.x + 0.5, y: spawn.y + 0.5, bombExitCells: [] },
      facing: "down",
      direction: "none",
      queue: [],
      acceptedInputSeq: 0,
      settledInputSeq: 0,
      appliedAtMatchTimeMs: 0,
      acceptedAtServerTimeMs: startedAtMs,
    });
  }

  let tick = 0;
  let nextSeq = 1;
  // Whole steps dropped by the backlog cap: they shift the server-time schedule only.
  let skippedSteps = 0;
  let discardedSteps = 0;

  // Indexed on the server clock, never accumulated, so equal supplied times give equal steps.
  const stepStartMs = (index: number) => startedAtMs + (index + skippedSteps) * STEP_INTERVAL_MS;
  const matchTimeMs = () => tick * STEP_INTERVAL_MS;

  function players(): GamePlayers {
    const out: GamePlayers = {};
    for (const p of participants.values()) {
      const snapshot = buildPlayerMovementSnapshot({
        position: { x: p.movement.x, y: p.movement.y },
        facing: p.facing,
        direction: p.direction,
        settledInputSeq: p.settledInputSeq,
        acceptedInputSeq: p.acceptedInputSeq,
        appliedAtMatchTimeMs: p.appliedAtMatchTimeMs,
        acceptedAtServerTimeMs: p.acceptedAtServerTimeMs,
      });
      out[p.id] = { nickname: p.nickname, speedTilesPerSecond: BASE_SPEED_TILES_PER_SECOND, ...snapshot };
    }
    return out;
  }

  function mapData(): GameMapData {
    const starts: GameMapData["starts"] = {};
    for (const spawn of spawns) starts[spawn.playerId] = { x: spawn.x, y: spawn.y };
    const blocks: GameMapData["blocks"] = [];
    tiles.tiles.forEach((row, y) =>
      row.forEach((tile, x) => {
        if (tile === "block") blocks.push({ x, y });
      }),
    );
    return {
      settingId: options.settingId,
      layoutId: LAYOUT_ID,
      columns: tiles.width,
      rows: tiles.height,
      walls: tiles.tiles.map((row) => row.map((tile) => (tile === "wall" ? "#" : ".")).join("")),
      blocks,
      starts,
    };
  }

  function applyDirection(p: Participant, direction: MoveDirection, atMatchTimeMs: number): void {
    p.direction = direction;
    p.appliedAtMatchTimeMs = atMatchTimeMs;
  }

  // The caller has already shown that this connection belongs to this match; the
  // player identity here is the connection's, never a message field.
  function submit(playerId: string, intent: MovementIntent, receivedAtMs: number): MovementDisposition {
    const p = participants.get(playerId);
    if (!p) return { status: "ignored", reason: "not_participant" };
    if (!p.active) return { status: "ignored", reason: "departed" };
    // Duplicate or older movement can neither change direction nor renew its expiry.
    if (intent.inputSeq <= p.acceptedInputSeq) return { status: "ignored", reason: "stale_sequence" };
    if (p.queue.length >= MAX_PENDING_INTENTS) {
      // Coalesce rather than grow: the oldest pending intention is superseded, which
      // settles it. Applying order of the remaining intentions is unchanged.
      p.settledInputSeq = p.queue.shift()!.inputSeq;
    }
    p.acceptedInputSeq = intent.inputSeq;
    p.acceptedAtServerTimeMs = receivedAtMs;
    p.queue.push({ inputSeq: intent.inputSeq, direction: intent.direction, receivedAtMs });
    return { status: "accepted", inputSeq: intent.inputSeq };
  }

  // Departure clears input and stops the body; forfeiture rules belong to C7.
  function depart(playerId: string): boolean {
    const p = participants.get(playerId);
    if (!p?.active) return false;
    p.active = false;
    p.queue.length = 0;
    p.settledInputSeq = p.acceptedInputSeq;
    applyDirection(p, "none", matchTimeMs());
    return true;
  }

  const hasDue = (nowMs: number) => stepStartMs(tick + 1) <= nowMs;

  function pendingSteps(nowMs: number): number {
    let count = Math.max(0, Math.floor((nowMs - stepStartMs(tick)) / STEP_INTERVAL_MS));
    while (stepStartMs(tick + count + 1) <= nowMs) count++;
    while (count > 0 && stepStartMs(tick + count) > nowMs) count--;
    return count;
  }

  // Once per scheduler pass, before any step: cap the backlog and clear input that has
  // expired as of the current server time, so old work cannot restore it.
  function beginPass(nowMs: number): void {
    const pending = pendingSteps(nowMs);
    if (pending > MAX_BACKLOG_STEPS) {
      const drop = pending - MAX_BACKLOG_STEPS;
      skippedSteps += drop;
      discardedSteps += drop;
    }
    for (const p of participants.values()) {
      if (!p.active || (p.direction === "none" && p.queue.length === 0)) continue;
      if (!isMovementInputExpired(movementExpiryServerTimeMs(p.acceptedAtServerTimeMs), nowMs)) continue;
      p.queue.length = 0;
      p.settledInputSeq = p.acceptedInputSeq;
      applyDirection(p, "none", matchTimeMs());
    }
  }

  // One fixed step of exactly 1,000/60 ms of logical time. Inputs received after the
  // step began wait for the next one; movement is bounded by the input's expiry.
  function runStep(): void {
    const startMs = stepStartMs(tick);
    const endMs = stepStartMs(tick + 1);
    const beginMatchMs = matchTimeMs();
    for (const p of participants.values()) {
      if (!p.active) continue;
      while (p.queue.length > 0 && p.queue[0]!.receivedAtMs <= startMs) {
        const intent = p.queue.shift()!;
        p.settledInputSeq = intent.inputSeq;
        applyDirection(p, intent.direction, beginMatchMs);
      }
      if (p.direction === "none") continue;
      const expiresAtMs = movementExpiryServerTimeMs(p.acceptedAtServerTimeMs);
      const activeMs = Math.min(STEP_INTERVAL_MS, expiresAtMs - startMs);
      if (activeMs > 0) {
        p.facing = nextFacing(p.facing, p.direction);
        p.movement = movePlayer({
          movement: p.movement,
          direction: p.direction,
          speed: BASE_SPEED_TILES_PER_SECOND,
          elapsedMs: activeMs,
          collision,
        }).movement;
      }
      if (expiresAtMs <= endMs) applyDirection(p, "none", (tick + 1) * STEP_INTERVAL_MS);
    }
    tick += 1;
  }

  function updateMessage(): GameUpdateMessage {
    return {
      protocolVersion: PROTOCOL_VERSION,
      type: "game:update",
      roomId,
      matchId,
      seq: nextSeq++,
      tick,
      matchTimeMs: matchTimeMs(),
      payload: { state: { players: players() } },
    };
  }

  // Executes one due step and returns the shared publication it completes, if any.
  function stepOnce(nowMs: number): GameUpdateMessage | undefined {
    if (!hasDue(nowMs)) return undefined;
    runStep();
    return tick % PUBLISH_EVERY_STEPS === 0 ? updateMessage() : undefined;
  }

  function advance(nowMs: number, maxSteps = Number.POSITIVE_INFINITY): GameUpdateMessage[] {
    beginPass(nowMs);
    const published: GameUpdateMessage[] = [];
    for (let done = 0; done < maxSteps && hasDue(nowMs); done++) {
      const message = stepOnce(nowMs);
      if (message) published.push(message);
    }
    return published;
  }

  return {
    matchId,
    roomId,
    get tick() {
      return tick;
    },
    get matchTimeMs() {
      return matchTimeMs();
    },
    get discardedSteps() {
      return discardedSteps;
    },
    participantIds: () => [...participants.keys()],
    activeCount: () => [...participants.values()].filter((p) => p.active).length,
    isActive: (playerId: string) => participants.get(playerId)?.active === true,
    // Server-clock moment at which the next step completes, for scheduling.
    nextDueAtMs: () => stepStartMs(tick + 1),
    startMessage(): GameStartMessage {
      return {
        protocolVersion: PROTOCOL_VERSION,
        type: "game:start",
        roomId,
        matchId,
        seq: 0,
        tick: 0,
        matchTimeMs: 0,
        payload: {
          rulesVersion: RULES_VERSION,
          configuration: { matchLimitMs: MATCH_LIMIT_MS },
          map: mapData(),
          state: { players: players() },
        },
      };
    },
    players,
    submit,
    depart,
    hasDue,
    beginPass,
    stepOnce,
    advance,
  };
}

export type MovementMatch = ReturnType<typeof createMovementMatch>;

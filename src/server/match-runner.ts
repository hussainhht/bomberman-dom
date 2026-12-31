import type { WebSocket } from "ws";
import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { botInputs } from "../game/bots.js";
import {
  clearMatchMovement, createMatch, getMatchSnapshot, returnPlayer, standInForPlayer, stepMatch, STEP_INTERVAL_MS,
  type MatchState, type StepMatchResult,
} from "../game/match.js";
import { DEFAULT_GAME_MODE } from "../shared/game-mode.js";
import { isCounterId, type CommonMessage } from "../shared/protocol/common.js";
import { isMoveDirection } from "../shared/protocol/game.js";
import { readPauseRequest, type MatchPauseState } from "../shared/protocol/pause.js";
import { createFixedStepDriver, createFixedStepTimeline, type FixedStepRoom, type StepInterval } from "./fixed-step.js";
import { MatchInputs } from "./match-inputs.js";
import { MatchPause, type PauseTiming } from "./match-pause.js";
import { rejection, send, sendError, sendResult, type RequestResult } from "./realtime/replies.js";
import { isReleased, type ConnectedClient, type ServerRoom, type ServerRoomPlayer } from "./room.js";

export type ActiveMatch = {
  scheduled: FixedStepRoom;
  timeline: ReturnType<typeof createFixedStepTimeline>;
  inputs: MatchInputs;
  pause: MatchPause;
  // Confirmed route since the previous publication, not just the latest tick.
  movementPaths: Map<string, { x: number; y: number }[]>;
};

export type MatchRunnerOptions = {
  /** Wall pacing. Each executed logical step still advances one tick. */
  stepIntervalMs?: number | undefined;
  publishIntervalTicks?: number | undefined;
  workMs?: (() => number) | undefined;
  autoSchedule?: boolean | undefined;
};

const NO_STEPS = { pendingSteps: 0, discardedSteps: 0 };

/**
 * Runs the matches of all rooms: their clock, what people press, the pauses and
 * everything that is sent about a match. Only this module writes `room.match`
 * and `room.activeMatch`; the rules themselves are in src/game.
 */
export class MatchRunner {
  private readonly stepIntervalMs: number;
  private readonly publishIntervalTicks: number;
  private readonly scheduler: ReturnType<typeof createFixedStepDriver>;

  constructor(private readonly server: {
    nowMs(): number;
    createSeed(): number;
    pauseTiming: PauseTiming;
    /** How long a rematch keeps places for the people of the finished match. */
    rematchReservationMs: number;
    broadcast(room: ServerRoom, message: Record<string, unknown>): void;
    /** Whose connection to this room is open. */
    connectedPlayerIds(room: ServerRoom): Set<string>;
    /** The room shows its results, and everyone has been told. */
    ended(room: ServerRoom): void;
  }, { stepIntervalMs, publishIntervalTicks, workMs, autoSchedule }: MatchRunnerOptions) {
    this.stepIntervalMs = stepIntervalMs ?? STEP_INTERVAL_MS;
    if (!Number.isFinite(this.stepIntervalMs) || this.stepIntervalMs <= 0) throw new Error("Invalid match scheduler interval");
    if (Object.values(server.pauseTiming).some(value => !Number.isFinite(value) || value <= 0)) {
      throw new Error("Invalid match pause timing");
    }
    this.publishIntervalTicks = publishIntervalTicks ?? 3;
    this.scheduler = createFixedStepDriver({
      nowMs: server.nowMs, workMs: workMs ?? (() => performance.now()), autoSchedule: autoSchedule ?? true,
    });
  }

  start(room: ServerRoom): void {
    room.matchSeq = 1;
    const match = createMatch({
      matchId: `match_${randomUUID()}`,
      roster: [
        ...room.players.map(({ id, nickname, characterId }) => ({ id, nickname, characterId })),
        ...room.bots.map(bot => ({ ...bot, bot: true })),
      ],
      mapId: room.mapId,
      mapSize: room.mapSize,
      gameMode: room.gameMode ?? DEFAULT_GAME_MODE,
      seeds: { map: this.server.createSeed(), drops: this.server.createSeed() },
    });
    room.match = match;

    // The initial state is the wall anchor for this match. A delayed lobby
    // callback creates a fresh timeline with no pre-start debt.
    const active: ActiveMatch = {
      scheduled: {
        nextDueAtMs: () => active.pause.frozen ? active.pause.deadlineMs : Math.min(active.timeline.nextDueAtMs(), active.pause.deadlineMs),
        pendingSteps: now => active.pause.frozen ? 0 : active.timeline.pendingSteps(now),
        beginPass: now => {
          active.pause.advance(now);
          if (room.activeMatch !== active || active.pause.frozen) return NO_STEPS;
          return active.timeline.capBacklog(now);
        },
        step: (now, catchingUp) => this.step(room, active.timeline.takeStep(), catchingUp ? now : undefined),
      },
      timeline: createFixedStepTimeline(this.server.nowMs(), this.stepIntervalMs),
      inputs: new MatchInputs(),
      pause: this.createPause(room),
      movementPaths: new Map(),
    };
    room.activeMatch = active;
    // Before anything is sent: if that closes every connection, the match has to be there to be removed.
    this.scheduler.add(active.scheduled);
    this.server.broadcast(room, this.startMessage(match, active.pause, room));
  }

  stop(room: ServerRoom): void {
    if (room.activeMatch) this.scheduler.remove(room.activeMatch.scheduled);
    room.activeMatch = undefined;
    room.match = undefined;
  }

  move(client: ConnectedClient, room: ServerRoom | undefined, msg: CommonMessage, receivedAtMs: number): void {
    const active = room?.activeMatch;
    if (!client.playerId || !room || !active || (msg.roomId !== undefined && msg.roomId !== room.id) ||
        msg.matchId !== room.match?.matchId || active.pause.frozen) return;

    const { direction, inputSeq } = msg.payload;
    if (!isMoveDirection(direction) || typeof inputSeq !== "number" || !Number.isSafeInteger(inputSeq)) return;
    active.inputs.move(client.playerId, direction, inputSeq, receivedAtMs);
  }

  /** Bombs and abilities are single presses: one request, one private answer, never resent. */
  press(kind: "bomb" | "ability", client: ConnectedClient, room: ServerRoom | undefined, msg: CommonMessage, receivedAtMs: number): void {
    const { playerId, socket } = client;
    const { requestId } = msg;
    if (!client.roomId || !playerId || typeof requestId !== "string" || !requestId) return;
    const active = room?.activeMatch;
    if (!room || !active || (msg.roomId !== undefined && msg.roomId !== room.id) || msg.matchId !== room.match?.matchId) {
      sendResult(socket, requestId, rejection("MATCH_NOT_ACTIVE", "No active match in progress."));
    } else if (active.pause.frozen) {
      sendResult(socket, requestId, rejection("MATCH_PAUSED", "The match is paused."));
    } else if (!active.inputs.press(kind, { playerId, socket, requestId }, receivedAtMs)) {
      sendResult(socket, requestId, rejection("SERVER_BUSY", "Too many pending match inputs."));
    }
  }

  controlPause(client: ConnectedClient, room: ServerRoom | undefined, msg: CommonMessage, now: number): void {
    const { requestId } = msg;
    if (!isCounterId(requestId, "req")) {
      sendError(client.socket, null, "INVALID_REQUEST", "Pause controls require a valid request ID.");
      return;
    }
    const request = readPauseRequest(msg);
    if (!request) {
      sendResult(client.socket, requestId, rejection("INVALID_REQUEST", "Invalid pause control."));
      return;
    }
    sendResult(client.socket, requestId, client.pauseReplies.answer(request, now, (): RequestResult => {
      if (!room?.activeMatch || room.id !== request.roomId || room.match?.matchId !== request.matchId) {
        return rejection("MATCH_NOT_ACTIVE", "No active match in this room.");
      }
      return room.activeMatch.pause.apply(client.playerId, request, now);
    }));
  }

  /** The seat is kept, but nothing the closed connection sent may still act. */
  connectionLost(room: ServerRoom, playerId: string): void {
    room.activeMatch?.inputs.forget(playerId);
    room.activeMatch?.pause.rosterChanged(this.server.nowMs());
  }

  /** The match does not wait: a bot has the character from now on. */
  standIn(room: ServerRoom, playerId: string): void {
    if (room.match) room.match = standInForPlayer(room.match, playerId);
  }

  /** Someone is back on their seat and sees the match from its current moment on. */
  welcomeBack(room: ServerRoom, playerId: string, socket: WebSocket): void {
    if (!room.match || !room.activeMatch) return;
    room.activeMatch.inputs.forget(playerId);
    room.match = returnPlayer(room.match, playerId);
    send(socket, this.startMessage(room.match, room.activeMatch.pause, room));
    room.activeMatch?.pause.rosterChanged(this.server.nowMs()); // Gone if this connection closed while we were sending.
  }

  runPass(): void {
    this.scheduler.runPass();
  }

  statistics() {
    return this.scheduler.statistics();
  }

  dispose(): void {
    this.scheduler.dispose();
  }

  /** People with a seat, connected or not, who are still alive in the match. */
  private alive({ activeMatch, match, players }: ServerRoom): ServerRoomPlayer[] {
    if (!activeMatch || !match) return [];
    return players.filter(({ id }) => {
      const player = match.players[id];
      return player && !player.eliminated && player.lives > 0;
    });
  }

  private createPause(room: ServerRoom): MatchPause {
    return new MatchPause(this.server.pauseTiming, {
      voters: () => {
        const connectedIds = this.server.connectedPlayerIds(room);
        return this.alive(room).filter(({ id }) => connectedIds.has(id));
      },
      mayReturn: () => this.alive(room).length > 0,
      publish: now => {
        const { activeMatch, match } = room;
        if (!activeMatch || !match) return;
        const { state: pause, revision } = activeMatch.pause;
        this.server.broadcast(room, {
          protocolVersion: 1, type: "game:pause-state", roomId: room.id, matchId: match.matchId,
          revision, tick: match.tick, matchTimeMs: match.matchTimeMs, serverTimeMs: now,
          payload: { pause },
        });
        this.scheduler.reschedule();
      },
      stopInputs: () => {
        const { activeMatch, match } = room;
        if (!activeMatch || !match) return;
        room.match = clearMatchMovement(match, activeMatch.inputs.admittedMovementSeq);
        for (const pending of activeMatch.inputs.clear()) {
          sendResult(pending.socket, pending.requestId, rejection("MATCH_PAUSED", "The match paused before this could happen."));
        }
      },
      // The retired movement sequences are news even if this tick already has a normal snapshot.
      publishFrozen: () => this.publish(room, []),
      restartClock: now => {
        if (room.activeMatch) room.activeMatch.timeline = createFixedStepTimeline(now, this.stepIntervalMs);
      },
    });
  }

  /** Everything a client needs to show this match from its current moment on. */
  private startMessage(match: MatchState, pause: { state: MatchPauseState; revision: number }, room: ServerRoom, over = false): Record<string, unknown> {
    const state = getMatchSnapshot(match);
    if (match.tick > 0) for (const player of Object.values(state.players)) player.path = [{ x: player.x, y: player.y }];
    const { settingId, columns, rows, walls } = match.map;
    return {
      protocolVersion: 1, type: "game:start", roomId: room.id, matchId: match.matchId,
      seq: room.matchSeq, tick: match.tick, matchTimeMs: match.matchTimeMs, serverTimeMs: this.server.nowMs(),
      payload: {
        rulesVersion: "draft-1", gameMode: match.gameMode,
        map: { settingId, columns, rows, walls, blocks: state.blocks },
        state, pause: pause.state, pauseRevision: pause.revision, ...(over ? { over } : {}),
      },
    };
  }

  private step(room: ServerRoom, interval: StepInterval, catchUpNowMs: number | undefined): void {
    const active = room.activeMatch;
    if (!active || !room.match || room.phase !== "playing") return;

    const tick = room.match.tick + 1;
    const inputs = active.inputs.take(interval.startMs);
    // Bots press the same buttons as people and get the same answers.
    for (const { id } of [...room.bots, ...room.players.filter(member => member.away)]) {
      inputs.push(...botInputs(room.match, room.match.players[id]!, room.botDifficulty));
    }

    const { state, inputResults, important, transitions } = stepMatch(room.match, {
      tick, inputs, movementInterval: { ...interval, ...(catchUpNowMs !== undefined ? { catchUpNowMs } : {}) },
    });
    for (const [id, player] of Object.entries(state.players)) {
      const previous = room.match.players[id]!;
      let path = active.movementPaths.get(id);
      if (!path) {
        path = [{ x: previous.x, y: previous.y }];
        active.movementPaths.set(id, path);
      }
      for (const point of player.path ?? []) {
        const last = path[path.length - 1]!;
        if (last.x !== point.x || last.y !== point.y) path.push({ ...point });
      }
    }
    room.match = state;

    // Answer the bomb and ability requests resolved by this step.
    for (const result of inputResults) {
      if (result.kind === "move") continue;
      const pending = active.inputs.answer(result.playerId, result.requestId);
      if (!pending) continue;
      sendResult(pending.socket, result.requestId, result.status === "accepted"
        ? { status: "accepted", data: result.data } : rejection(result.code, result.message));
    }

    // Either send, the answers above or a vote that ends here, can close the last connection and with it the match.
    if (room.match && !room.match.outcome && important) active.pause.checkVoters(this.server.nowMs());
    if (room.match?.outcome || tick % this.publishIntervalTicks === 0 || important || transitions.length) {
      this.publish(room, transitions);
    }
  }

  private publish(room: ServerRoom, transitions: StepMatchResult["transitions"]): void {
    const { activeMatch: active, match } = room;
    if (!active || !match) return;
    const { matchId, tick, matchTimeMs, outcome } = match;
    const snapshot = getMatchSnapshot(match);
    for (const [id, player] of Object.entries(snapshot.players)) {
      player.path = active.movementPaths.get(id) ?? [{ x: player.x, y: player.y }];
    }
    active.movementPaths.clear();
    const now = this.server.nowMs();
    if (outcome) {
      room.finale = [this.startMessage({ ...match, outcome: null }, { state: { phase: "running" }, revision: active.pause.revision }, room, true)];
      this.stop(room);
      room.phase = "results";
      room.players = room.players.filter(member => !isReleased(member));
      room.rematch = { kept: new Map(room.players.map(({ id, nickname }) => [id, nickname])), keptUntilMs: now + this.server.rematchReservationMs };
      for (const pending of active.inputs.clear()) {
        sendResult(pending.socket, pending.requestId, rejection("MATCH_NOT_ACTIVE", "The match has ended."));
      }
    }
    const message = {
      protocolVersion: 1, type: outcome ? "game:end" : "game:update", roomId: room.id, matchId,
      seq: ++room.matchSeq, tick, matchTimeMs, serverTimeMs: now,
      payload: {
        state: snapshot, transitions: transitions.length > 0 ? transitions : undefined,
        pause: outcome ? { phase: "running" } : active.pause.state,
        pauseRevision: active.pause.revision + (outcome ? 1 : 0),
      },
    };
    this.server.broadcast(room, message);
    if (!outcome) return;
    room.finale!.push(message);
    this.server.ended(room);
  }
}

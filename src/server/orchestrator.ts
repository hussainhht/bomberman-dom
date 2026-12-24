// Server-side authoritative match and room orchestrator.
// Implements the Approved game server contracts from INTERFACES.md,
// MESSAGES.md, TIMING.md, and GAME_RULES.md:
// - Validates message envelopes with parseCommonMessage.
// - Assigns server-generated player UUIDv4 and 6-letter room display codes.
// - Enforces nickname validation, room-local uniqueness, and 4-player capacity.
// - Handles public Quick play, create lobby, and code admission.
// - Room-scoped chat with length/byte checks and chat_N numbering.
// - Shared countdown synchronization (Game starts in X).
// - Authoritative match ticks (60 Hz) calling deterministic match rules in src/game/match.ts.
// - Snapshot publications (game:start, game:update every 3 ticks or on transitions, game:end).
// - Correlated private request:result responses for join, chat, and bombs.
// - Connection closure and departure forfeiture.

import type { WebSocket, WebSocketServer } from "ws";
import { randomInt, randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { isCounterId, parseCommonMessage, type CommonMessage } from "../shared/protocol/common.js";
import { nicknameKey, validateNickname } from "../shared/nickname.js";
import { DEFAULT_GAME_MODE, type GameMode } from "../shared/game-mode.js";
import { seatBots, type BotCount } from "../shared/bots.js";
import { botInputs } from "../game/bots.js";
import {
  clearMatchMovement, createMatch, getMatchSnapshot, settleFrozenDepartures, stepMatch,
  type MatchState, type MatchInput, type StepMatchResult,
} from "../game/match.js";
import { movementExpiryServerTimeMs } from "../game/movementSnapshot.js";
import { createLobbyStepper, DEFAULT_LOBBY_MOTION } from "./lobby-movement.js";
import { isLobbyMove, type LobbyPositions } from "../shared/protocol/lobby-movement.js";
import { isClockPingMessage, createClockPongMessage } from "../shared/protocol/clock.js";
import { isMoveDirection } from "../shared/protocol/game.js";
import { createRoomExpiredMessage } from "../shared/protocol/lifecycle.js";
import { isLobbySolid, LOBBY_SPAWNS } from "../shared/lobby-world.js";
import {
  CHARACTER_IDS,
  DEFAULT_MAP_ID,
  DEFAULT_MAP_SIZE,
  MAX_PLAYERS,
  isCharacterId,
  type MapId,
  type MapSize,
} from "../shared/constants.js";
import { isLobbyControlMessage } from "../shared/protocol/lobby-controls.js";
import { isMapVoteMessage } from "../shared/protocol/map-vote.js";
import { isCharacterSelectMessage } from "../shared/protocol/character.js";
import { cloneMapVote, createMapVote, resolveMapVoteWinner, type MapVoteState } from "../shared/map-vote.js";
import { CHAT_TEXT_FEEDBACK, validateChatText } from "../shared/chat.js";
import { createChatAllowance, type ChatAllowance } from "./chat.js";
import { createHeartbeat } from "./heartbeat.js";
import { generateRoomCode } from "./room-codes.js";
import { createFixedStepDriver, createFixedStepTimeline, STEP_INTERVAL_MS, type FixedStepRoom, type StepInterval } from "./fixed-step.js";
import { isPauseRequestType, readPauseRequest, type MatchPauseState, type PauseRequest } from "../shared/protocol/pause.js";

type RequestResult =
  | { status: "accepted"; data: Record<string, unknown> }
  | { status: "rejected"; code: string; message: string };

type CachedPauseResult = { meaning: string; atMs: number; result: RequestResult };

export interface ConnectedClient {
  socket: WebSocket;
  playerId: string | null;
  roomId: string | null;
  nickname: string | null;
  characterId: string | null;
  chatAllowance: ChatAllowance;
  lastPauseRequest: number;
  completedPauseRequests: Map<string, CachedPauseResult>;
}

export interface ServerRoomPlayer {
  id: string;
  nickname: string;
  characterId: string;
}

type QueuedMatchInput = { input: MatchInput; receivedAtMs: number };
type PendingCombatRequest = { playerId: string; socket: WebSocket; requestId: string };
type ActiveMatch = {
  scheduled: FixedStepRoom;
  timeline: ReturnType<typeof createFixedStepTimeline>;
  queuedInputs: QueuedMatchInput[];
  admittedMovementSeq: Map<string, number>;
  pendingInputCounts: Map<string, number>;
  pendingRequests: Map<string, PendingCombatRequest>;
  departedPlayerIds: Set<string>;
  // Confirmed route since the previous publication, not just the latest tick.
  movementPaths: Map<string, { x: number; y: number }[]>;
  pause: MatchPauseState;
  pauseRevision: number;
  nextVoteId: number;
  pauseRequestedAtMs: Map<string, number>;
};

export interface ServerRoom {
  id: string;
  code: string;
  visibility: "public" | "private";
  mapId: MapId;
  mapSize: MapSize;
  /** Null until this room's host has chosen. */
  gameMode: GameMode | null;
  phase: "waiting" | "countdown" | "playing" | "results";
  revision: number;
  /** People only. The first one is the host. */
  players: ServerRoomPlayer[];
  /** How many bots the host wants. People always come first, so fewer may fit. */
  botCount: BotCount;
  bots: ServerRoomPlayer[];
  lobby?: LobbyPositions;
  mapVote?: MapVoteState | undefined;
  waitTimer?: NodeJS.Timeout | undefined;
  waitEndsAtMs?: number | undefined;
  countdownTimer?: NodeJS.Timeout | undefined;
  countdownEndsAtMs?: number | undefined;
  match?: MatchState | undefined;
  activeMatch?: ActiveMatch | undefined;
  matchSeq: number;
  chatCounter: number;
  expiryTimer?: NodeJS.Timeout | undefined;
  rematchRoomId?: string | undefined;
  rematchEligiblePlayerIds?: string[] | undefined;
  rematchReservedUntilMs?: number | undefined;
}

export interface OrchestratorOptions {
  // How long two or three players wait for others before the countdown. Zero skips it.
  lobbyWaitMs?: number;
  countdownDurationMs?: number;
  // Test-only wall pacing. Each executed logical step still advances one tick.
  stepIntervalMs?: number;
  publishIntervalTicks?: number;
  finishedRoomExpiryMs?: number;
  nowMs?: () => number;
  workMs?: () => number;
  autoScheduleMatches?: boolean;
  pauseVoteDurationMs?: number;
  pauseRequestCooldownMs?: number;
  maxPauseDurationMs?: number;
  resumeCountdownMs?: number;
  // Seeds one match's block layout and drops. Tests supply a fixed value.
  createSeed?: () => number;
}

const PAUSE_DEFAULTS = {
  pauseVoteDurationMs: 15_000, pauseRequestCooldownMs: 30_000, maxPauseDurationMs: 60_000, resumeCountdownMs: 3_000,
};
const NO_STEPS = { pendingSteps: 0, discardedSteps: 0 };
const COMPLETED_PAUSE_RESULT_LIMIT = 256;
const COMPLETED_PAUSE_RESULT_LIFETIME_MS = 30_000;

function isFrozen(pause: MatchPauseState): pause is Extract<MatchPauseState, { phase: "paused" | "resuming" }> {
  return pause.phase === "paused" || pause.phase === "resuming";
}

function rejectPause(code: string, message: string): RequestResult {
  return { status: "rejected", code, message };
}

const CHARACTERS = CHARACTER_IDS;
// Only combat intentions are asynchronous in this dispatcher. The other
// requests settle in their receipt handler before another is dispatched.
const MAX_PENDING_COMBAT_INPUTS_PER_CONNECTION = 32;

function combatRequestKey(playerId: string, requestId: string): string {
  return `${playerId}:${requestId}`;
}

function queueCombatInput(active: ActiveMatch, input: MatchInput, receivedAtMs: number): boolean {
  const pending = active.pendingInputCounts.get(input.playerId) ?? 0;
  if (active.departedPlayerIds.has(input.playerId) || pending >= MAX_PENDING_COMBAT_INPUTS_PER_CONNECTION) return false;
  active.pendingInputCounts.set(input.playerId, pending + 1);
  active.queuedInputs.push({ input, receivedAtMs });
  return true;
}

function takeStepInputs(active: ActiveMatch, startMs: number): MatchInput[] {
  let dueCount = 0;
  while (dueCount < active.queuedInputs.length && active.queuedInputs[dueCount]!.receivedAtMs <= startMs) dueCount++;
  if (!dueCount) return [];

  const departures: MatchInput[] = [];
  const intentions: MatchInput[] = [];
  for (const { input } of active.queuedInputs.splice(0, dueCount)) {
    if (input.kind === "departure") {
      departures.push(input);
    } else {
      const pending = active.pendingInputCounts.get(input.playerId)!;
      if (pending === 1) active.pendingInputCounts.delete(input.playerId);
      else active.pendingInputCounts.set(input.playerId, pending - 1);
      intentions.push(input);
    }
  }
  return departures.concat(intentions);
}

export class GameOrchestrator {
  private wss: WebSocketServer;
  private clients = new Map<WebSocket, ConnectedClient>();
  private rooms = new Map<string, ServerRoom>();
  private roomByCode = new Map<string, string>();
  private lobbyWaitMs: number;
  private countdownDurationMs: number;
  private stepIntervalMs: number;
  private publishIntervalTicks: number;
  private finishedRoomExpiryMs: number;
  private pauseConfig: typeof PAUSE_DEFAULTS;
  private nowMs: () => number;
  private createSeed: () => number;
  private sockets = new Map<string, WebSocket>();
  private nextSocketId = 1;
  private heartbeat: ReturnType<typeof createHeartbeat>;
  private heartbeatTimer: ReturnType<typeof setInterval>;
  private matchScheduler: ReturnType<typeof createFixedStepDriver>;
  private lobbyMovement = createLobbyStepper<ServerRoom>(DEFAULT_LOBBY_MOTION, {
    getRoom: id => this.rooms.get(id), deadline: room => room.countdownEndsAtMs ?? null,
    isSolid: isLobbySolid, spawn: index => LOBBY_SPAWNS[index % LOBBY_SPAWNS.length]!,
  });
  private lobbyTimer: ReturnType<typeof setInterval>;

  constructor(wss: WebSocketServer, options: OrchestratorOptions = {}) {
    this.wss = wss;
    this.lobbyWaitMs = options.lobbyWaitMs ?? 20_000;
    this.countdownDurationMs = options.countdownDurationMs ?? 10_000;
    this.stepIntervalMs = options.stepIntervalMs ?? STEP_INTERVAL_MS;
    if (!Number.isFinite(this.stepIntervalMs) || this.stepIntervalMs <= 0) throw new Error("Invalid match scheduler interval");
    this.publishIntervalTicks = options.publishIntervalTicks ?? 3;
    this.finishedRoomExpiryMs = options.finishedRoomExpiryMs ?? 60_000;
    this.pauseConfig = {
      pauseVoteDurationMs: options.pauseVoteDurationMs ?? PAUSE_DEFAULTS.pauseVoteDurationMs,
      pauseRequestCooldownMs: options.pauseRequestCooldownMs ?? PAUSE_DEFAULTS.pauseRequestCooldownMs,
      maxPauseDurationMs: options.maxPauseDurationMs ?? PAUSE_DEFAULTS.maxPauseDurationMs,
      resumeCountdownMs: options.resumeCountdownMs ?? PAUSE_DEFAULTS.resumeCountdownMs,
    };
    if (Object.values(this.pauseConfig).some(value => !Number.isFinite(value) || value <= 0)) {
      throw new Error("Invalid match pause timing");
    }
    this.nowMs = options.nowMs ?? (() => performance.now());
    this.createSeed = options.createSeed ?? (() => randomInt(2 ** 32));
    // A lost network never closes the socket by itself. Terminating an
    // unresponsive one runs the normal departure path, so no idle player remains.
    this.heartbeat = createHeartbeat({
      nowMs: this.nowMs,
      ping: (id, token) => {
        const socket = this.sockets.get(id);
        if (socket?.readyState === 1 /* OPEN */) socket.ping(token);
      },
      expire: id => this.sockets.get(id)?.terminate(),
    });
    this.heartbeatTimer = setInterval(() => this.heartbeat.maintain(), 1_000);
    this.heartbeatTimer.unref();
    this.matchScheduler = createFixedStepDriver({
      nowMs: this.nowMs, workMs: options.workMs ?? (() => performance.now()), autoSchedule: options.autoScheduleMatches ?? true,
    });

    this.bindServer();
    this.lobbyTimer = setInterval(() => {
      for (const room of this.lobbyMovement.advance(this.nowMs())) this.publishRoomUpdate(room);
    }, DEFAULT_LOBBY_MOTION.stepMs);
    this.lobbyTimer.unref();
  }

  private bindServer(): void {
    this.wss.on("connection", (socket) => {
      const client: ConnectedClient = {
        socket,
        playerId: null,
        roomId: null,
        nickname: null,
        characterId: null,
        chatAllowance: createChatAllowance(),
        lastPauseRequest: 0,
        completedPauseRequests: new Map(),
      };
      this.clients.set(socket, client);
      const socketId = String(this.nextSocketId++);
      this.sockets.set(socketId, socket);
      this.heartbeat.add(socketId);
      socket.on("pong", data => this.heartbeat.pong(socketId, data.toString()));

      socket.on("message", (data) => {
        if (!this.heartbeat.allow(socketId)) return;
        const receivedAtMs = this.nowMs();
        const text = typeof data === "string" ? data : data.toString("utf8");
        this.handleRawMessage(client, text, receivedAtMs);
      });

      socket.on("close", () => {
        this.heartbeat.remove(socketId);
        this.sockets.delete(socketId);
        this.handleClientDeparture(client, this.nowMs());
        this.clients.delete(socket);
      });

      socket.on("error", () => {
        // Socket errors stay local
      });
    });
  }

  private send(socket: WebSocket, message: Record<string, unknown>): void {
    if (socket.readyState === 1 /* OPEN */) {
      socket.send(JSON.stringify(message));
    }
  }

  private sendError(socket: WebSocket, requestId: string | null, code: string, message: string): void {
    this.send(socket, {
      protocolVersion: 1,
      type: "system:error",
      requestId,
      payload: { code, message },
    });
  }

  private sendResult(
    socket: WebSocket,
    requestId: string,
    result: RequestResult,
  ): void {
    this.send(socket, {
      protocolVersion: 1,
      type: "request:result",
      requestId,
      payload: result,
    });
  }

  private broadcastToRoom(roomId: string, message: Record<string, unknown>): void {
    let text: string | undefined;
    for (const client of this.clients.values()) {
      if (client.roomId === roomId && client.socket.readyState === 1 /* OPEN */) {
        text ??= JSON.stringify(message);
        client.socket.send(text);
      }
    }
  }

  private handleRawMessage(client: ConnectedClient, text: string, receivedAtMs: number): void {
    const parse = parseCommonMessage(text);
    if (!parse.ok) {
      this.sendError(client.socket, null, "INVALID_MESSAGE", "Malformed message envelope.");
      return;
    }

    const msg = parse.message;
    const requestId = typeof msg.requestId === "string" ? msg.requestId : null;

    if (isClockPingMessage(msg)) {
      this.send(client.socket, createClockPongMessage(msg.requestId, receivedAtMs, this.nowMs()));
    } else if (msg.type === "lobby:move") {
      if (isLobbyMove(msg) && client.playerId && client.roomId === msg.roomId) {
        this.lobbyMovement.submit(client.playerId, msg, receivedAtMs);
      }
    } else if (msg.type === "player:join") {
      this.handlePlayerJoin(client, msg, requestId);
    } else if (msg.type === "chat:send") {
      this.handleChatSend(client, msg, requestId);
    } else if (msg.type === "player:move") {
      this.handlePlayerMove(client, msg, receivedAtMs);
    } else if (msg.type === "player:bomb") {
      this.handleCombatRequest("bomb", client, msg, requestId, receivedAtMs);
    } else if (msg.type === "player:ability") {
      this.handleCombatRequest("ability", client, msg, requestId, receivedAtMs);
    } else if (isPauseRequestType(msg.type)) {
      this.handlePauseRequest(client, msg, receivedAtMs);
    } else if (msg.type === "player:leave") {
      this.handlePlayerLeave(client, requestId, receivedAtMs);
    } else if (msg.type === "room:set-map" || msg.type === "room:set-map-size" ||
      msg.type === "room:set-visibility" || msg.type === "room:set-mode" || msg.type === "room:set-bots") {
      this.handleLobbyControl(client, msg, requestId);
    } else if (msg.type === "room:vote-map") {
      this.handleMapVote(client, msg, requestId);
    } else if (msg.type === "room:select-character") {
      this.handleSelectCharacter(client, msg, requestId);
    }
  }

  private handleMapVote(client: ConnectedClient, msg: CommonMessage, requestId: string | null): void {
    if (!requestId || !isMapVoteMessage(msg)) {
      if (requestId) this.sendResult(client.socket, requestId, { status: "rejected", code: "INVALID_REQUEST", message: "Invalid map vote." });
      else this.sendError(client.socket, null, "INVALID_REQUEST", "Map votes require a request ID.");
      return;
    }
    const room = this.rooms.get(msg.roomId);
    if (!room || !client.playerId || client.roomId !== room.id) {
      this.sendResult(client.socket, requestId, { status: "rejected", code: "FORBIDDEN_AUTHORITY", message: "You are not a member of this lobby." });
      return;
    }
    if (room.phase !== "countdown" || !room.mapVote) {
      this.sendResult(client.socket, requestId, { status: "rejected", code: "INVALID_REQUEST", message: "Map voting is not open right now." });
      return;
    }
    if (!room.mapVote.candidates.includes(msg.payload.mapId)) {
      this.sendResult(client.socket, requestId, { status: "rejected", code: "INVALID_REQUEST", message: "Choose one of the three maps up for vote." });
      return;
    }
    room.mapVote.votes[client.playerId] = msg.payload.mapId;
    this.sendResult(client.socket, requestId, { status: "accepted", data: {} });
    this.publishRoomUpdate(room);
  }

  private handleSelectCharacter(client: ConnectedClient, msg: CommonMessage, requestId: string | null): void {
    if (!requestId || !isCharacterSelectMessage(msg)) {
      if (requestId) this.sendResult(client.socket, requestId, { status: "rejected", code: "INVALID_REQUEST", message: "Invalid character selection." });
      else this.sendError(client.socket, null, "INVALID_REQUEST", "Character selection requires a request ID.");
      return;
    }
    const room = this.rooms.get(msg.roomId);
    if (!room || !client.playerId || client.roomId !== room.id) {
      this.sendResult(client.socket, requestId, { status: "rejected", code: "FORBIDDEN_AUTHORITY", message: "You are not a member of this lobby." });
      return;
    }
    if (room.phase !== "waiting" && room.phase !== "countdown") {
      this.sendResult(client.socket, requestId, { status: "rejected", code: "INVALID_REQUEST", message: "Characters are locked once the match starts." });
      return;
    }
    const member = room.players.find((p) => p.id === client.playerId);
    if (!member) {
      this.sendResult(client.socket, requestId, { status: "rejected", code: "FORBIDDEN_AUTHORITY", message: "You are not a member of this lobby." });
      return;
    }
    const nextCharacter = msg.payload.characterId;
    if (member.characterId === nextCharacter) {
      this.sendResult(client.socket, requestId, { status: "accepted", data: { characterId: nextCharacter } });
      return;
    }
    if (room.players.some((p) => p.id !== member.id && p.characterId === nextCharacter)) {
      this.sendResult(client.socket, requestId, { status: "rejected", code: "CHARACTER_TAKEN", message: "That character is already taken." });
      return;
    }
    member.characterId = nextCharacter;
    this.seatBots(room);
    client.characterId = nextCharacter;
    this.sendResult(client.socket, requestId, { status: "accepted", data: { characterId: nextCharacter } });
    this.publishRoomUpdate(room);
  }

  private handleLobbyControl(client: ConnectedClient, msg: CommonMessage, requestId: string | null): void {
    if (!requestId || !isLobbyControlMessage(msg)) {
      if (requestId) this.sendResult(client.socket, requestId, { status: "rejected", code: "INVALID_REQUEST", message: "Invalid lobby option." });
      else this.sendError(client.socket, null, "INVALID_REQUEST", "Lobby options require a request ID.");
      return;
    }
    const room = this.rooms.get(msg.roomId);
    if (!room || client.roomId !== room.id || client.playerId !== room.players[0]?.id) {
      this.sendResult(client.socket, requestId, { status: "rejected", code: "FORBIDDEN_AUTHORITY", message: "Only this room's host can change lobby options." });
      return;
    }
    if (room.phase !== "waiting" && (msg.type !== "room:set-visibility" || room.phase !== "countdown")) {
      this.sendResult(client.socket, requestId, { status: "rejected", code: "INVALID_REQUEST", message: "This lobby option is locked." });
      return;
    }
    if (msg.type === "room:set-map") room.mapId = msg.payload.mapId;
    else if (msg.type === "room:set-map-size") room.mapSize = msg.payload.mapSize;
    else if (msg.type === "room:set-mode") room.gameMode = msg.payload.gameMode;
    else if (msg.type === "room:set-bots") {
      room.botCount = msg.payload.botCount;
      this.seatBots(room);
      this.scheduleStart(room);
    }
    else room.visibility = msg.payload.visibility;
    this.sendResult(client.socket, requestId, { status: "accepted", data: {} });
    this.publishRoomUpdate(room);
  }

  private handlePlayerLeave(client: ConnectedClient, requestId: string | null, receivedAtMs: number): void {
    if (client.roomId) {
      this.handleClientDeparture(client, receivedAtMs);
      client.roomId = null;
    }
    if (requestId) {
      this.sendResult(client.socket, requestId, {
        status: "accepted",
        data: {},
      });
    }
  }

  private handlePlayerJoin(client: ConnectedClient, msg: CommonMessage, requestId: string | null): void {
    if (!requestId) {
      this.sendError(client.socket, null, "INVALID_REQUEST", "Missing requestId on player:join.");
      return;
    }

    const payload = msg.payload as Record<string, unknown>;
    const mode = payload.mode;
    if (mode !== "quick_play" && mode !== "create_lobby" && mode !== "code" && mode !== "rematch") {
      this.sendResult(client.socket, requestId, { status: "rejected", code: "INVALID_REQUEST", message: "Choose Quick play, Create lobby, Join by code, or Rematch." });
      return;
    }

    const validatedNickname = validateNickname(typeof payload.nickname === "string" ? payload.nickname : "");
    if (!validatedNickname.ok) {
      this.sendResult(client.socket, requestId, {
        status: "rejected",
        code: "INVALID_NICKNAME",
        message: validatedNickname.message,
      });
      return;
    }
    const { nickname } = validatedNickname;

    // Select or create room
    let room: ServerRoom | undefined;

    const currentRoom = client.roomId ? this.rooms.get(client.roomId) : undefined;
    if (currentRoom?.phase === "playing") {
      this.sendResult(client.socket, requestId, {
        status: "rejected", code: "MATCH_ALREADY_STARTED", message: "Leave the current match before joining another room.",
      });
      return;
    }
    const isRematch = mode === "rematch" || (currentRoom !== undefined && currentRoom.phase === "results");

    if (isRematch) {
      if (!currentRoom || currentRoom.phase !== "results") {
        this.sendResult(client.socket, requestId, {
          status: "rejected",
          code: "REMATCH_UNAVAILABLE",
          message: "No completed match to rematch.",
        });
        return;
      }

      if (currentRoom.rematchEligiblePlayerIds && !currentRoom.rematchEligiblePlayerIds.includes(client.playerId ?? "")) {
        this.sendResult(client.socket, requestId, {
          status: "rejected",
          code: "REMATCH_INELIGIBLE",
          message: "You are not eligible for this rematch lobby.",
        });
        return;
      }

      if (currentRoom.rematchRoomId) {
        const existingRematch = this.rooms.get(currentRoom.rematchRoomId);
        if (existingRematch) {
          if (existingRematch.phase === "playing" || existingRematch.phase === "results") {
            this.sendResult(client.socket, requestId, {
              status: "rejected",
              code: "REMATCH_ALREADY_STARTED",
              message: "The rematch has already started.",
            });
            return;
          }
          if (existingRematch.players.length >= 4) {
            this.sendResult(client.socket, requestId, {
              status: "rejected",
              code: "ROOM_FULL",
              message: "Rematch lobby is already full.",
            });
            return;
          }
          room = existingRematch;
        } else if (this.nowMs() < (currentRoom.rematchReservedUntilMs ?? 0)) {
          room = this.createRematchRoom(currentRoom);
        } else {
          this.sendResult(client.socket, requestId, {
            status: "rejected",
            code: "REMATCH_EXPIRED",
            message: "Rematch lobby has expired.",
          });
          return;
        }
      } else {
        room = this.createRematchRoom(currentRoom);
      }

      // Remove client from finished room before entering rematch room
      this.handleClientDeparture(client, this.nowMs());
      client.roomId = null;
    } else if (mode === "code") {
      const code = typeof payload.code === "string" ? payload.code.trim().toUpperCase() : "";
      if (!/^[ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/.test(code)) {
        this.sendResult(client.socket, requestId, { status: "rejected", code: "INVALID_CODE", message: "Enter six letters, excluding I and O." });
        return;
      }
      const roomId = this.roomByCode.get(code);
      if (!roomId || !this.rooms.has(roomId)) {
        this.sendResult(client.socket, requestId, {
          status: "rejected",
          code: "ROOM_NOT_FOUND",
          message: "No active room found with code " + code,
        });
        return;
      }
      const candidateRoom = this.rooms.get(roomId)!;
      const isRematchActive = typeof candidateRoom.rematchReservedUntilMs === "number" && this.nowMs() < candidateRoom.rematchReservedUntilMs;
      const isEligibleParticipant = candidateRoom.rematchEligiblePlayerIds?.includes(client.playerId ?? "") ?? false;
      if (isRematchActive && !isEligibleParticipant) {
        const reservedSeats = candidateRoom.rematchEligiblePlayerIds
          ? candidateRoom.rematchEligiblePlayerIds.filter(id => !candidateRoom.players.some(p => p.id === id)).length
          : 0;
        if (candidateRoom.players.length + reservedSeats >= 4) {
          this.sendResult(client.socket, requestId, {
            status: "rejected",
            code: "ROOM_RESERVED",
            message: "Room is currently reserved for rematch participants.",
          });
          return;
        }
      }
      room = candidateRoom;
    } else if (mode === "quick_play") {
      // Find oldest waiting or countdown room with space, respecting rematch reservations
      for (const r of this.rooms.values()) {
        if (r.visibility === "public" && (r.phase === "waiting" || r.phase === "countdown")) {
          const isRematchActive = typeof r.rematchReservedUntilMs === "number" && this.nowMs() < r.rematchReservedUntilMs;
          const reservedSeats = isRematchActive && r.rematchEligiblePlayerIds
            ? r.rematchEligiblePlayerIds.filter(id => !r.players.some(p => p.id === id)).length
            : 0;
          const availableCapacity = 4 - r.players.length - reservedSeats;
          if (availableCapacity > 0) {
            room = r;
            break;
          }
        }
      }
    }

    if (!room) {
      // Create new room
      const roomId = `room_${randomUUID()}`;
      let code = "";
      for (let attempt = 0; attempt < 16; attempt++) {
        const candidate = generateRoomCode();
        if (!this.roomByCode.has(candidate)) { code = candidate; break; }
      }
      if (!code) {
        this.sendResult(client.socket, requestId, { status: "rejected", code: "CODE_ALLOCATION_FAILED", message: "Could not allocate a lobby code. Try again." });
        return;
      }
      room = {
        id: roomId,
        code,
        visibility: mode === "create_lobby" ? "private" : "public",
        mapId: DEFAULT_MAP_ID,
        mapSize: DEFAULT_MAP_SIZE,
        gameMode: null,
        phase: "waiting",
        revision: 0,
        players: [],
        botCount: 0,
        bots: [],
        matchSeq: 0,
        chatCounter: 0,
      };
      this.rooms.set(roomId, room);
      this.roomByCode.set(code, roomId);
    }

    if (room.phase === "playing" || room.phase === "results") {
      this.sendResult(client.socket, requestId, {
        status: "rejected",
        code: mode === "rematch" ? "REMATCH_ALREADY_STARTED" : "MATCH_ALREADY_STARTED",
        message: "Match has already started.",
      });
      return;
    }

    if (room.players.length >= 4) {
      this.sendResult(client.socket, requestId, {
        status: "rejected",
        code: "ROOM_FULL",
        message: "Room is already full.",
      });
      return;
    }

    const nameKey = nicknameKey(nickname);
    if (room.players.some(player => nicknameKey(player.nickname) === nameKey)) {
      this.sendResult(client.socket, requestId, {
        status: "rejected",
        code: "NICKNAME_TAKEN",
        message: "Nickname already taken in this room.",
      });
      return;
    }

    // Assign server UUID and character
    const playerId = client.playerId ?? randomUUID();
    const usedChars = new Set(room.players.map((p) => p.characterId));
    const preferred = isCharacterId(payload.characterId) ? payload.characterId : undefined;
    const characterId = (preferred && !usedChars.has(preferred) ? preferred : undefined)
      ?? CHARACTERS.find((c) => !usedChars.has(c))
      ?? CHARACTERS[0];

    client.playerId = playerId;
    client.roomId = room.id;
    client.nickname = nickname;
    client.characterId = characterId;

    room.players.push({
      id: playerId,
      nickname,
      characterId,
    });
    this.seatBots(room);
    room.revision++;

    // Send accepted result to joining client
    this.sendResult(client.socket, requestId, {
      status: "accepted",
      data: {
        playerId,
        roomId: room.id,
        roomCode: room.code,
        nickname,
        characterId,
      },
    });

    this.scheduleStart(room);

    // Broadcast room:update to all room members
    this.publishRoomUpdate(room);
  }

  private seatBots(room: ServerRoom): void {
    room.bots = seatBots(room.players, room.bots, room.botCount, randomUUID);
  }

  /**
   * GAME_RULES section 1: wait from the second arrival, count down at once for four.
   * Bots fill seats but never start a room by themselves: it takes two people.
   */
  private scheduleStart(room: ServerRoom): void {
    if (room.phase !== "waiting" || room.players.length < 2) return;
    if (room.players.length + room.bots.length >= MAX_PLAYERS || this.lobbyWaitMs <= 0) {
      this.beginCountdown(room);
    } else if (room.waitEndsAtMs === undefined) {
      room.waitEndsAtMs = this.nowMs() + this.lobbyWaitMs;
      room.waitTimer = setTimeout(() => {
        this.beginCountdown(room);
        this.publishRoomUpdate(room);
      }, this.lobbyWaitMs);
    }
  }

  private beginCountdown(room: ServerRoom): void {
    this.clearStartTimers(room);
    room.phase = "countdown";
    // The countdown locks the mode, chosen or not.
    room.gameMode ??= DEFAULT_GAME_MODE;
    room.countdownEndsAtMs = this.nowMs() + this.countdownDurationMs;
    room.mapVote = createMapVote(this.createSeed(), room.countdownEndsAtMs);
    room.countdownTimer = setTimeout(() => this.startMatch(room), this.countdownDurationMs);
  }

  private clearStartTimers(room: ServerRoom): void {
    clearTimeout(room.waitTimer);
    clearTimeout(room.countdownTimer);
    room.waitTimer = undefined;
    room.waitEndsAtMs = undefined;
    room.countdownTimer = undefined;
    room.countdownEndsAtMs = undefined;
    room.mapVote = undefined;
  }

  private createRematchRoom(finishedRoom: ServerRoom): ServerRoom {
    const roomId = `room_${randomUUID()}`;
    let code = "";
    for (let attempt = 0; attempt < 16; attempt++) {
      const candidate = generateRoomCode();
      if (!this.roomByCode.has(candidate)) {
        code = candidate;
        break;
      }
    }
    const newRoom: ServerRoom = {
      id: roomId,
      code: code || generateRoomCode(),
      visibility: finishedRoom.visibility,
      mapId: finishedRoom.mapId,
      mapSize: finishedRoom.mapSize,
      gameMode: finishedRoom.gameMode,
      phase: "waiting",
      revision: 0,
      players: [],
      botCount: finishedRoom.botCount,
      bots: [],
      matchSeq: 0,
      chatCounter: 0,
      rematchEligiblePlayerIds: finishedRoom.rematchEligiblePlayerIds ? [...finishedRoom.rematchEligiblePlayerIds] : undefined,
      rematchReservedUntilMs: finishedRoom.rematchReservedUntilMs,
    };
    finishedRoom.rematchRoomId = roomId;
    this.rooms.set(roomId, newRoom);
    this.roomByCode.set(newRoom.code, roomId);
    return newRoom;
  }

  private publishRoomUpdate(room: ServerRoom): void {
    const now = this.nowMs();
    this.lobbyMovement.sync(room, now);
    room.revision++;
    const playersObj: Record<string, { nickname: string; characterId: string; bot?: true }> = {};
    for (const p of room.players) {
      playersObj[p.id] = { nickname: p.nickname, characterId: p.characterId };
    }
    for (const bot of room.bots) {
      playersObj[bot.id] = { nickname: bot.nickname, characterId: bot.characterId, bot: true };
    }

    this.broadcastToRoom(room.id, {
      protocolVersion: 1,
      type: "room:update",
      roomId: room.id,
      revision: room.revision,
      serverTimeMs: now,
      payload: {
        roomCode: room.code,
        hostPlayerId: room.players[0]?.id ?? null,
        phase: room.phase,
        players: playersObj,
        playerCount: room.players.length + room.bots.length,
        maxPlayers: 4,
        waitEndsAtMs: room.waitEndsAtMs ?? null,
        countdownEndsAtMs: room.countdownEndsAtMs ?? null,
        visibility: room.visibility,
        mapId: room.mapId,
        mapSize: room.mapSize,
        gameMode: room.gameMode,
        botCount: room.botCount,
        ...(room.lobby ? { lobby: room.lobby } : {}),
        ...(room.mapVote ? { mapVote: cloneMapVote(room.mapVote) } : {}),
      },
    });
  }

  private handleChatSend(client: ConnectedClient, msg: CommonMessage, requestId: string | null): void {
    if (!client.roomId || !client.playerId || !client.nickname || (msg.roomId !== undefined && msg.roomId !== client.roomId)) {
      if (requestId) {
        this.sendResult(client.socket, requestId, {
          status: "rejected",
          code: "NOT_IN_ROOM",
          message: "Must join a room before sending chat.",
        });
      }
      return;
    }

    const payload = msg.payload as Record<string, unknown>;
    const validated = validateChatText(typeof payload.text === "string" ? payload.text : "");

    if (!validated.ok) {
      if (requestId) {
        this.sendResult(client.socket, requestId, {
          status: "rejected",
          code: validated.code,
          message: CHAT_TEXT_FEEDBACK[validated.code],
        });
      }
      return;
    }

    const room = this.rooms.get(client.roomId);
    if (!room) return;
    const now = this.nowMs();
    if (!client.chatAllowance.spend(now)) {
      if (requestId) this.sendResult(client.socket, requestId, { status: "rejected", code: "CHAT_RATE_LIMITED", message: "Chat is too fast. Wait a moment before sending again." });
      return;
    }
    const text = validated.text;

    room.chatCounter++;
    const messageId = `chat_${room.chatCounter}`;

    // Broadcast live chat:message
    this.broadcastToRoom(room.id, {
      protocolVersion: 1,
      type: "chat:message",
      roomId: room.id,
      serverTimeMs: now,
      payload: {
        messageId,
        playerId: client.playerId,
        nickname: client.nickname,
        text,
      },
    });

    if (requestId) {
      this.sendResult(client.socket, requestId, {
        status: "accepted",
        data: {
          roomId: room.id,
          messageId,
          text,
        },
      });
    }
  }

  private handlePauseRequest(client: ConnectedClient, message: CommonMessage, now: number): void {
    const { requestId } = message;
    if (!isCounterId(requestId, "req")) {
      this.sendError(client.socket, null, "INVALID_REQUEST", "Pause controls require a valid request ID.");
      return;
    }
    const request = readPauseRequest(message);
    if (!request) {
      this.sendResult(client.socket, requestId, rejectPause("INVALID_REQUEST", "Invalid pause control."));
      return;
    }
    const meaning = JSON.stringify(request);
    const counter = Number(requestId.slice(4));
    const completed = client.completedPauseRequests;
    for (const [id, record] of completed) {
      if (now - record.atMs < COMPLETED_PAUSE_RESULT_LIFETIME_MS) break;
      completed.delete(id);
    }
    if (counter <= client.lastPauseRequest) {
      const record = completed.get(requestId);
      const result = record?.meaning === meaning ? record.result :
        rejectPause("STALE_REQUEST", "This pause request was already used or has expired.");
      this.sendResult(client.socket, requestId, result);
      return;
    }
    client.lastPauseRequest = counter;
    const result = this.applyPauseRequest(client, request, now);
    completed.set(requestId, { meaning, atMs: now, result });
    if (completed.size > COMPLETED_PAUSE_RESULT_LIMIT) completed.delete(completed.keys().next().value!);
    this.sendResult(client.socket, requestId, result);
  }

  private pauseEligiblePlayers(room: ServerRoom): ServerRoomPlayer[] {
    const { activeMatch, match } = room;
    if (!activeMatch || !match) return [];
    const connectedIds = new Set<string>();
    for (const { roomId, playerId, socket } of this.clients.values()) {
      if (roomId === room.id && playerId && socket.readyState === 1) connectedIds.add(playerId);
    }
    return room.players.filter(({ id }) => {
      const player = match.players[id];
      return connectedIds.has(id) && player && !player.eliminated && player.lives > 0 && !activeMatch.departedPlayerIds.has(id);
    });
  }

  private applyPauseRequest(client: ConnectedClient, request: PauseRequest, now: number): RequestResult {
    const room = client.roomId === request.roomId ? this.rooms.get(request.roomId) : undefined;
    if (!room?.activeMatch || room.match?.matchId !== request.matchId) {
      return rejectPause("MATCH_NOT_ACTIVE", "No active match in this room.");
    }
    this.advancePause(room, now);
    const active = room.activeMatch;
    if (!active) return rejectPause("MATCH_NOT_ACTIVE", "The match has ended.");
    this.checkVotingRoster(room, now);
    const roster = this.pauseEligiblePlayers(room);
    const player = roster.find(({ id }) => id === client.playerId);
    if (!player) return rejectPause("PLAYER_NOT_ACTIVE", "Only active players can use pause controls.");
    const pause = active.pause;
    if (request.type === "game:pause-request") {
      if (pause.phase !== "running") return rejectPause("PAUSE_IN_PROGRESS", "A pause request or pause is already in progress.");
      const previous = active.pauseRequestedAtMs.get(player.id);
      const remaining = previous === undefined ? 0 : previous + this.pauseConfig.pauseRequestCooldownMs - now;
      if (remaining > 0) return rejectPause("PAUSE_COOLDOWN", `Wait ${Math.ceil(remaining / 1000)}s before requesting another pause.`);
      active.pauseRequestedAtMs.set(player.id, now);
      const voteId = active.nextVoteId++;
      const vote = {
        phase: "voting" as const, voteId, requesterPlayerId: player.id, requesterNickname: player.nickname,
        eligiblePlayerIds: roster.map(({ id }) => id), acceptedPlayerIds: [player.id],
        deadlineMs: now + this.pauseConfig.pauseVoteDurationMs,
      };
      if (vote.eligiblePlayerIds.length === 1) this.freezeMatch(room, vote, now);
      else this.setPause(room, vote, now);
      return { status: "accepted", data: { voteId } };
    }
    if (request.type === "game:pause-vote") {
      if (pause.phase !== "voting" || pause.voteId !== request.payload.voteId) {
        return rejectPause("PAUSE_VOTE_INACTIVE", "This pause vote is no longer active.");
      }
      if (pause.acceptedPlayerIds.includes(player.id)) return rejectPause("PAUSE_ALREADY_VOTED", "You have already voted.");
      if (!request.payload.accept) {
        this.setPause(room, { phase: "running", reason: "declined" }, now);
      } else {
        const vote = { ...pause, acceptedPlayerIds: [...pause.acceptedPlayerIds, player.id] };
        if (vote.acceptedPlayerIds.length === vote.eligiblePlayerIds.length) this.freezeMatch(room, vote, now);
        else this.setPause(room, vote, now);
      }
    } else {
      if (pause.phase !== "paused" || pause.voteId !== request.payload.voteId) {
        return rejectPause("PAUSE_NOT_ACTIVE", "This pause is no longer available to resume.");
      }
      this.setPause(room, { ...pause, phase: "resuming", deadlineMs: now + this.pauseConfig.resumeCountdownMs }, now);
    }
    return { status: "accepted", data: { voteId: pause.voteId } };
  }

  private setPause(room: ServerRoom, pause: MatchPauseState, now: number): void {
    const { activeMatch, match } = room;
    if (!activeMatch || !match) return;
    activeMatch.pause = pause;
    this.broadcastToRoom(room.id, {
      protocolVersion: 1, type: "game:pause-state", roomId: room.id, matchId: match.matchId,
      revision: ++activeMatch.pauseRevision, tick: match.tick, matchTimeMs: match.matchTimeMs, serverTimeMs: now,
      payload: { pause },
    });
    this.matchScheduler.reschedule();
  }

  private freezeMatch(room: ServerRoom, vote: Extract<MatchPauseState, { phase: "voting" }>, now: number): void {
    const { activeMatch: active, match } = room;
    if (!active || !match) return;
    room.match = clearMatchMovement(match, active.admittedMovementSeq);
    active.queuedInputs = active.queuedInputs.filter(({ input }) => input.kind === "departure");
    active.pendingInputCounts.clear();
    for (const pending of active.pendingRequests.values()) {
      this.sendResult(pending.socket, pending.requestId, rejectPause("MATCH_PAUSED", "The match paused before this could happen."));
    }
    active.pendingRequests.clear();
    const { voteId, requesterPlayerId, requesterNickname, eligiblePlayerIds } = vote;
    this.setPause(room, {
      phase: "paused", voteId, requesterPlayerId, requesterNickname, eligiblePlayerIds,
      deadlineMs: now + this.pauseConfig.maxPauseDurationMs,
    }, now);
    // Publish the exact frozen position and retired movement sequences even if
    // this tick already has a normal running snapshot.
    this.publishMatchState(room, []);
  }

  private checkVotingRoster(room: ServerRoom, now: number): void {
    const pause = room.activeMatch?.pause;
    if (pause?.phase !== "voting") return;
    const eligible = this.pauseEligiblePlayers(room);
    if (eligible.length !== pause.eligiblePlayerIds.length || eligible.some(({ id }) => !pause.eligiblePlayerIds.includes(id))) {
      this.setPause(room, { phase: "running", reason: "roster_changed" }, now);
    }
  }

  private advancePause(room: ServerRoom, now: number): void {
    const { activeMatch: active, match } = room;
    if (!active || !match) return;
    const pause = active.pause;
    if (pause.phase === "voting") {
      if (now >= pause.deadlineMs) this.setPause(room, { phase: "running", reason: "expired" }, now);
      return;
    }
    if (!isFrozen(pause)) return;
    const departures = takeStepInputs(active, now).map(({ playerId }) => playerId);
    if (departures.length) {
      room.match = settleFrozenDepartures(match, departures);
      if (!room.match.outcome) {
        this.setPause(room, { ...pause, eligiblePlayerIds: this.pauseEligiblePlayers(room).map(({ id }) => id) }, now);
      }
      this.publishMatchState(room, []);
      if (!room.activeMatch) return;
    }
    if (now < pause.deadlineMs) return;
    if (active.pause.phase === "paused") {
      this.setPause(room, { ...active.pause, phase: "resuming", deadlineMs: now + this.pauseConfig.resumeCountdownMs }, now);
    } else {
      active.timeline = createFixedStepTimeline(now, this.stepIntervalMs);
      this.setPause(room, { phase: "running", reason: "resumed" }, now);
    }
  }

  private handlePlayerMove(client: ConnectedClient, msg: CommonMessage, receivedAtMs: number): void {
    if (!client.roomId || !client.playerId) return;
    const room = this.rooms.get(client.roomId);
    const active = room?.activeMatch;
    if (!room || !active || (msg.roomId !== undefined && msg.roomId !== room.id) ||
        msg.matchId !== room.match?.matchId || isFrozen(active.pause)) return;

    const { direction, inputSeq } = msg.payload;
    if (!isMoveDirection(direction) || typeof inputSeq !== "number" || !Number.isSafeInteger(inputSeq) ||
        inputSeq <= (active.admittedMovementSeq.get(client.playerId) ?? 0)) return;

    if (queueCombatInput(active, {
      kind: "move", playerId: client.playerId, direction, inputSeq,
      expiresAtServerTimeMs: movementExpiryServerTimeMs(receivedAtMs),
    }, receivedAtMs)) active.admittedMovementSeq.set(client.playerId, inputSeq);
  }

  /** Bombs and abilities are single presses: one request, one private answer, never resent. */
  private handleCombatRequest(kind: "bomb" | "ability", client: ConnectedClient, msg: CommonMessage, requestId: string | null, receivedAtMs: number): void {
    if (!client.roomId || !client.playerId || !requestId) return;
    const room = this.rooms.get(client.roomId);
    const active = room?.activeMatch;
    if (!room || !active || (msg.roomId !== undefined && msg.roomId !== room.id) || msg.matchId !== room.match?.matchId) {
      this.sendResult(client.socket, requestId, {
        status: "rejected",
        code: "MATCH_NOT_ACTIVE",
        message: "No active match in progress.",
      });
      return;
    }
    if (isFrozen(active.pause)) {
      this.sendResult(client.socket, requestId, { status: "rejected", code: "MATCH_PAUSED", message: "The match is paused." });
      return;
    }

    const key = combatRequestKey(client.playerId, requestId);
    if (active.pendingRequests.has(key)) return;
    if (!queueCombatInput(active, { kind, playerId: client.playerId, requestId }, receivedAtMs)) {
      this.sendResult(client.socket, requestId, { status: "rejected", code: "SERVER_BUSY", message: "Too many pending match inputs." });
      return;
    }
    active.pendingRequests.set(key, { playerId: client.playerId, socket: client.socket, requestId });
  }

  private startMatch(room: ServerRoom): void {
    if (room.mapVote) {
      room.mapId = resolveMapVoteWinner(room.mapVote, room.mapId);
      room.mapVote = undefined;
    }
    this.clearStartTimers(room);
    room.phase = "playing";
    this.lobbyMovement.forget(room.id);
    room.matchSeq = 1;

    const matchId = `match_${randomUUID()}`;
    const match = createMatch({
      matchId,
      roster: [...room.players, ...room.bots.map(bot => ({ ...bot, bot: true }))],
      mapId: room.mapId,
      mapSize: room.mapSize,
      gameMode: room.gameMode ?? DEFAULT_GAME_MODE,
      seeds: { map: this.createSeed(), drops: this.createSeed() },
    });
    room.match = match;

    // Broadcast game:start snapshot
    const state = getMatchSnapshot(match);
    const startPayload = {
      rulesVersion: "draft-1",
      gameMode: match.gameMode,
      map: {
        settingId: match.map.settingId,
        columns: match.map.columns,
        rows: match.map.rows,
        walls: match.map.walls,
        blocks: state.blocks,
      },
      state,
    };

    // The initial state is the wall anchor for this match. A delayed lobby
    // callback creates a fresh timeline with no pre-start debt.
    const active: ActiveMatch = {
      scheduled: {
        nextDueAtMs: () => isFrozen(active.pause)
          ? Math.min(active.pause.deadlineMs, active.queuedInputs[0]?.receivedAtMs ?? Infinity)
          : Math.min(active.timeline.nextDueAtMs(), active.pause.phase === "voting" ? active.pause.deadlineMs : Infinity),
        pendingSteps: now => isFrozen(active.pause) ? 0 : active.timeline.pendingSteps(now),
        beginPass: now => {
          this.advancePause(room, now);
          if (room.activeMatch !== active || isFrozen(active.pause)) return NO_STEPS;
          return active.timeline.capBacklog(now);
        },
        step: (now, catchingUp) => this.onMatchTick(room, active.timeline.takeStep(), catchingUp ? now : undefined),
      },
      timeline: createFixedStepTimeline(this.nowMs(), this.stepIntervalMs),
      queuedInputs: [], admittedMovementSeq: new Map(), pendingInputCounts: new Map(),
      pendingRequests: new Map(), departedPlayerIds: new Set(), movementPaths: new Map(),
      pause: { phase: "running" }, pauseRevision: 0, nextVoteId: 1, pauseRequestedAtMs: new Map(),
    };
    room.activeMatch = active;
    this.broadcastToRoom(room.id, {
      protocolVersion: 1,
      type: "game:start",
      roomId: room.id,
      matchId,
      seq: room.matchSeq,
      tick: 0,
      matchTimeMs: 0,
      serverTimeMs: this.nowMs(),
      payload: { ...startPayload, pause: active.pause, pauseRevision: active.pauseRevision },
    });

    this.matchScheduler.add(active.scheduled);
  }

  private onMatchTick(room: ServerRoom, interval: StepInterval, catchUpNowMs: number | undefined): void {
    const active = room.activeMatch;
    if (!active || !room.match || room.phase !== "playing") return;

    const nextTick = room.match.tick + 1;
    const inputs = takeStepInputs(active, interval.startMs);
    // Bots press the same buttons as people and get the same answers.
    for (const bot of room.bots) inputs.push(...botInputs(room.match, room.match.players[bot.id]!));

    const stepResult = stepMatch(room.match, {
      tick: nextTick,
      inputs,
      movementInterval: {
        ...interval, departingPlayerIds: active.departedPlayerIds,
        ...(catchUpNowMs !== undefined ? { catchUpNowMs } : {}),
      },
    });
    for (const [id, player] of Object.entries(stepResult.state.players)) {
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
    room.match = stepResult.state;

    // Answer the bomb and ability requests resolved by this step.
    for (const res of stepResult.inputResults) {
      if (res.kind !== "move") {
        const key = combatRequestKey(res.playerId, res.requestId);
        const pending = active.pendingRequests.get(key);
        if (pending) {
          active.pendingRequests.delete(key);
          if (res.status === "accepted") {
            this.sendResult(pending.socket, res.requestId, {
              status: "accepted",
              data: res.data,
            });
          } else {
            this.sendResult(pending.socket, res.requestId, {
              status: "rejected",
              code: res.code,
              message: res.message,
            });
          }
        }
      }
    }

    if (!room.match.outcome && stepResult.important) this.checkVotingRoster(room, this.nowMs());
    if (room.match.outcome || nextTick % this.publishIntervalTicks === 0 || stepResult.important || stepResult.transitions.length) {
      this.publishMatchState(room, stepResult.transitions);
    }
  }

  private publishMatchState(room: ServerRoom, transitions: StepMatchResult["transitions"]): void {
    const { activeMatch: active, match } = room;
    if (!active || !match) return;
    const { matchId, tick, matchTimeMs, outcome } = match;
    const snapshot = getMatchSnapshot(match);
    for (const [id, player] of Object.entries(snapshot.players)) {
      player.path = active.movementPaths.get(id) ?? [{ x: player.x, y: player.y }];
    }
    active.movementPaths.clear();
    const now = this.nowMs();
    if (outcome) {
      this.stopMatch(room);
      room.phase = "results";
      room.players = room.players.filter(player => !active.departedPlayerIds.has(player.id));
      room.rematchEligiblePlayerIds = room.players.map(({ id }) => id);
      room.rematchReservedUntilMs = now + this.finishedRoomExpiryMs;
      room.expiryTimer = setTimeout(() => this.expireFinishedRoom(room), this.finishedRoomExpiryMs);
      for (const pending of active.pendingRequests.values()) {
        this.sendResult(pending.socket, pending.requestId, rejectPause("MATCH_NOT_ACTIVE", "The match has ended."));
      }
    }
    this.broadcastToRoom(room.id, {
      protocolVersion: 1, type: outcome ? "game:end" : "game:update", roomId: room.id, matchId,
      seq: ++room.matchSeq, tick, matchTimeMs, serverTimeMs: now,
      payload: {
        state: snapshot, transitions: transitions.length > 0 ? transitions : undefined,
        pause: outcome ? { phase: "running" } : active.pause,
        pauseRevision: active.pauseRevision + (outcome ? 1 : 0),
      },
    });
    if (outcome && !room.players.length) this.expireFinishedRoom(room);
  }

  private stopMatch(room: ServerRoom): void {
    if (room.activeMatch) this.matchScheduler.remove(room.activeMatch.scheduled);
    room.activeMatch = undefined;
    room.match = undefined;
  }

  private expireFinishedRoom(room: ServerRoom): void {
    for (const client of this.clients.values()) {
      if (client.roomId === room.id) {
        this.send(client.socket, createRoomExpiredMessage(room.id));
        client.roomId = null;
      }
    }
    this.deleteRoom(room);
  }

  private deleteRoom(room: ServerRoom): void {
    this.stopMatch(room);
    this.clearStartTimers(room);
    clearTimeout(room.expiryTimer);
    this.rooms.delete(room.id);
    this.lobbyMovement.forget(room.id);
    this.roomByCode.delete(room.code);
  }

  private handleClientDeparture(client: ConnectedClient, receivedAtMs: number): void {
    if (!client.roomId || !client.playerId) return;
    const room = this.rooms.get(client.roomId);
    if (!room) return;

    const active = room.activeMatch;
    if (active) {
      const playerId = client.playerId;
      if (active.departedPlayerIds.has(playerId)) return;
      active.departedPlayerIds.add(playerId);
      active.queuedInputs = active.queuedInputs.filter(entry => entry.input.playerId !== playerId);
      active.pendingInputCounts.delete(playerId);
      for (const [key, pending] of active.pendingRequests) {
        if (pending.playerId !== playerId) continue;
        active.pendingRequests.delete(key);
        this.sendResult(pending.socket, pending.requestId, { status: "rejected", code: "PLAYER_NOT_ACTIVE", message: "Player left the match." });
      }
      active.queuedInputs.push({ input: { kind: "departure", playerId }, receivedAtMs });
      this.checkVotingRoster(room, receivedAtMs);
      if (isFrozen(active.pause)) this.matchScheduler.reschedule();
    } else {
      // Remove from room
      room.players = room.players.filter((p) => p.id !== client.playerId);
      if (room.mapVote) delete room.mapVote.votes[client.playerId];
      this.seatBots(room);
      room.revision++;

      if (room.players.length === 0) {
        this.deleteRoom(room);
      } else {
        // A finished room also empties as its players move on to a rematch.
        if (room.players.length < 2 && (room.phase === "waiting" || room.phase === "countdown")) {
          this.clearStartTimers(room);
          room.phase = "waiting";
        }
        this.publishRoomUpdate(room);
      }
    }
  }

  public getRooms(): ReadonlyMap<string, ServerRoom> {
    return this.rooms;
  }

  public getMatchTiming() {
    return { ...this.matchScheduler.statistics(), rooms: this.rooms.size };
  }

  // Deterministic integration fixtures can disable automatic combat wakeups.
  public runMatchTimingPass(): void {
    this.matchScheduler.runPass();
  }

  public dispose(): void {
    clearInterval(this.lobbyTimer);
    clearInterval(this.heartbeatTimer);
    this.heartbeat.dispose();
    this.sockets.clear();
    this.lobbyMovement.dispose();
    this.matchScheduler.dispose();
    for (const room of this.rooms.values()) this.deleteRoom(room);
    this.clients.clear();
  }
}

export function createGameOrchestrator(
  wss: WebSocketServer,
  options?: OrchestratorOptions,
): GameOrchestrator {
  return new GameOrchestrator(wss, options);
}

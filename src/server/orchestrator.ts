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
// - Seats outlive a lost connection; bots play on for people who are away or left.
// - The list of open rooms, and requests to enter private ones.

import type { RawData, WebSocket, WebSocketServer } from "ws";
import { randomInt, randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { isCounterId, parseCommonMessage, type CommonMessage } from "../shared/protocol/common.js";
import { nicknameKey, validateNickname } from "../shared/nickname.js";
import { DEFAULT_GAME_MODE, type GameMode } from "../shared/game-mode.js";
import { DEFAULT_BOT_DIFFICULTY, seatBots, type BotCount, type BotDifficulty } from "../shared/bots.js";
import { botInputs } from "../game/bots.js";
import {
  clearMatchMovement, createMatch, getMatchSnapshot, returnPlayer, standInForPlayer, stepMatch,
  type MatchState, type MatchInput, type StepMatchResult,
} from "../game/match.js";
import { movementExpiryServerTimeMs } from "../game/movementSnapshot.js";
import { createLobbyStepper, DEFAULT_LOBBY_MOTION } from "./lobby-movement.js";
import { isLobbyMove, type LobbyPositions } from "../shared/protocol/lobby-movement.js";
import { isClockPingMessage, createClockPongMessage } from "../shared/protocol/clock.js";
import { isMoveDirection } from "../shared/protocol/game.js";
import {
  createRoomList, createSeatMoved, isReadyMessage, isResumeMessage, type JoinRequestSummary, type RoomListing,
} from "../shared/protocol/rooms.js";
import { LOBBY_SPAWNS, moveInLobby } from "../shared/lobby-world.js";
import {
  CHARACTER_IDS,
  DEFAULT_MAP_ID,
  DEFAULT_MAP_SIZE,
  MAX_PLAYERS,
  isCharacterId,
  type CharacterId,
  type MapId,
  type MapSize,
} from "../shared/constants.js";
import { isLobbyControlMessage } from "../shared/protocol/lobby-controls.js";
import { isMapVoteMessage } from "../shared/protocol/map-vote.js";
import { isCharacterSelectMessage } from "../shared/protocol/character.js";
import { cloneMapVote, createMapVote, resolveMapVoteWinner, type MapVoteState } from "../shared/map-vote.js";
import { CHAT_HISTORY_LIMIT, CHAT_TEXT_FEEDBACK, validateChatText } from "../shared/chat.js";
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
  watchingRooms: boolean;
  lastRoomList: string;
  /** The private room whose host still has to answer. */
  askingRoomId: string | null;
  /** After a refusal, the next request has to wait. */
  askAgainAtMs: number;
}

export interface ServerRoomPlayer {
  id: string;
  nickname: string;
  characterId: string;
}

/** A person's seat. It belongs to whoever holds the token, not to one connection. */
export interface ServerRoomMember extends ServerRoomPlayer {
  /** Told only to its owner. */
  seatToken: string;
  ready: boolean;
  /** No connection right now. A bot plays for them during a match. */
  away: boolean;
  awayTimer?: NodeJS.Timeout | undefined;
}

type RoomEntry = { nickname: string; characterId: CharacterId | undefined };
type JoinRequest = RoomEntry & { id: string; client: ConnectedClient; requestId: string };

type QueuedMatchInput = { input: MatchInput; receivedAtMs: number };
type PendingCombatRequest = { playerId: string; socket: WebSocket; requestId: string };
type ActiveMatch = {
  scheduled: FixedStepRoom;
  timeline: ReturnType<typeof createFixedStepTimeline>;
  queuedInputs: QueuedMatchInput[];
  admittedMovementSeq: Map<string, number>;
  pendingInputCounts: Map<string, number>;
  pendingRequests: Map<string, PendingCombatRequest>;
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
  /** People only. The first connected one is the host. */
  players: ServerRoomMember[];
  /** How many bots the host wants. People always come first, so fewer may fit. */
  botCount: BotCount;
  botDifficulty: BotDifficulty;
  /** During a match also those who took over for people who left. */
  bots: ServerRoomPlayer[];
  joinRequests: JoinRequest[];
  joinRequestCounter: number;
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
  /** Recent messages, for someone who returns to their seat. */
  chatLog: Record<string, unknown>[];
  /** Shows the finished match to someone who returns to the results. */
  finale?: Record<string, unknown>[] | undefined;
  rematchRoomId?: string | undefined;
  rematchEligiblePlayerIds?: string[] | undefined;
  rematchReservedUntilMs?: number | undefined;
}

export interface OrchestratorOptions {
  // How long two or three players wait for others or for Ready before the countdown. Zero skips it.
  lobbyWaitMs?: number;
  countdownDurationMs?: number;
  // Test-only wall pacing. Each executed logical step still advances one tick.
  stepIntervalMs?: number;
  publishIntervalTicks?: number;
  /** How long a rematch keeps places for the people of the finished match. */
  rematchReservationMs?: number;
  /** How long a seat waits for its owner after the connection closes. Zero gives it up at once. */
  seatHoldMs?: number;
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
const MAX_JOIN_REQUESTS = 8;
const ASK_AGAIN_AFTER_MS = 15_000;
const MAX_LISTED_ROOMS = 50;
const ROOM_LIST_DELAY_MS = 200;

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
  if (pending >= MAX_PENDING_COMBAT_INPUTS_PER_CONNECTION) return false;
  active.pendingInputCounts.set(input.playerId, pending + 1);
  active.queuedInputs.push({ input, receivedAtMs });
  return true;
}

function takeStepInputs(active: ActiveMatch, startMs: number): MatchInput[] {
  let dueCount = 0;
  while (dueCount < active.queuedInputs.length && active.queuedInputs[dueCount]!.receivedAtMs <= startMs) dueCount++;
  return active.queuedInputs.splice(0, dueCount).map(({ input }) => {
    const pending = active.pendingInputCounts.get(input.playerId)!;
    if (pending === 1) active.pendingInputCounts.delete(input.playerId);
    else active.pendingInputCounts.set(input.playerId, pending - 1);
    return input;
  });
}

/** Nothing a closed connection sent may still act. */
function forgetInputs(active: ActiveMatch, playerId: string): void {
  active.queuedInputs = active.queuedInputs.filter(entry => entry.input.playerId !== playerId);
  active.pendingInputCounts.delete(playerId);
  active.admittedMovementSeq.delete(playerId);
  for (const [key, pending] of active.pendingRequests) if (pending.playerId === playerId) active.pendingRequests.delete(key);
}

/** The seat timer ran out during a match: the bot keeps the character, unless the person still comes back. */
const isReleased = (member: ServerRoomMember): boolean => member.away && member.awayTimer === undefined;

const hostOf = (room: ServerRoom): ServerRoomMember | undefined => room.players.find(member => !member.away) ?? room.players[0];

export class GameOrchestrator {
  private wss: WebSocketServer;
  private clients = new Map<WebSocket, ConnectedClient>();
  private rooms = new Map<string, ServerRoom>();
  private roomByCode = new Map<string, string>();
  private lobbyWaitMs: number;
  private countdownDurationMs: number;
  private stepIntervalMs: number;
  private publishIntervalTicks: number;
  private rematchReservationMs: number;
  private seatHoldMs: number;
  private pauseConfig: typeof PAUSE_DEFAULTS;
  private nowMs: () => number;
  private createSeed: () => number;
  private sockets = new Map<string, WebSocket>();
  /** Stops listening to one connection. It keeps an error listener until it has closed. */
  private detach = new Map<WebSocket, () => void>();
  private nextSocketId = 1;
  private heartbeat: ReturnType<typeof createHeartbeat>;
  private heartbeatTimer: ReturnType<typeof setInterval>;
  private matchScheduler: ReturnType<typeof createFixedStepDriver>;
  private lobbyMovement = createLobbyStepper<ServerRoom>(DEFAULT_LOBBY_MOTION, {
    getRoom: id => this.rooms.get(id), deadline: room => room.countdownEndsAtMs ?? null,
    move: moveInLobby, spawn: index => LOBBY_SPAWNS[index % LOBBY_SPAWNS.length]!,
  });
  private lobbyTimer: ReturnType<typeof setInterval>;
  private roomListTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(wss: WebSocketServer, options: OrchestratorOptions = {}) {
    this.wss = wss;
    this.lobbyWaitMs = options.lobbyWaitMs ?? 60_000;
    this.countdownDurationMs = options.countdownDurationMs ?? 10_000;
    this.stepIntervalMs = options.stepIntervalMs ?? STEP_INTERVAL_MS;
    if (!Number.isFinite(this.stepIntervalMs) || this.stepIntervalMs <= 0) throw new Error("Invalid match scheduler interval");
    this.publishIntervalTicks = options.publishIntervalTicks ?? 3;
    this.rematchReservationMs = options.rematchReservationMs ?? 60_000;
    this.seatHoldMs = options.seatHoldMs ?? 30_000;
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
    // unresponsive one runs the normal close path, so no idle player remains.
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
    this.wss.on("connection", this.onConnection);
    this.wss.once("close", this.onTransportClosed);
  }

  private onTransportClosed = (): void => this.dispose();

  private onConnection = (socket: WebSocket): void => {
    const client: ConnectedClient = {
      socket,
      playerId: null,
      roomId: null,
      nickname: null,
      characterId: null,
      chatAllowance: createChatAllowance(),
      lastPauseRequest: 0,
      completedPauseRequests: new Map(),
      watchingRooms: false,
      lastRoomList: "",
      askingRoomId: null,
      askAgainAtMs: 0,
    };
    this.clients.set(socket, client);
    const socketId = String(this.nextSocketId++);
    this.sockets.set(socketId, socket);
    this.heartbeat.add(socketId);

    const onPong = (data: Buffer) => { this.heartbeat.pong(socketId, data.toString()); };
    const onMessage = (data: RawData) => {
      if (!this.heartbeat.allow(socketId)) return;
      const receivedAtMs = this.nowMs();
      const text = typeof data === "string" ? data : data.toString("utf8");
      this.handleRawMessage(client, text, receivedAtMs);
    };
    // A failed connection is finished at once, but ws may still be sending its
    // close status (1009 for an oversized message), so leave the socket alone.
    const depart = () => {
      if (!this.detach.has(socket)) return;
      this.detach.get(socket)!();
      this.heartbeat.remove(socketId);
      this.sockets.delete(socketId);
      this.clients.delete(socket);
      this.withdrawJoinRequest(client);
      this.holdSeat(client);
    };
    this.detach.set(socket, () => {
      this.detach.delete(socket);
      socket.off("pong", onPong);
      socket.off("message", onMessage);
    });
    socket.on("pong", onPong);
    socket.on("message", onMessage);
    socket.on("error", depart);
    socket.once("close", () => {
      depart();
      socket.off("error", depart);
    });
  };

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
      this.handlePlayerLeave(client, requestId);
    } else if (msg.type === "player:resume") {
      this.handleResume(client, msg, requestId);
    } else if (msg.type === "rooms:watch") {
      client.watchingRooms = true;
      this.sendRoomList(client, this.roomListText());
    } else if (msg.type === "room:cancel-join") {
      this.withdrawJoinRequest(client, "You took your request back.");
    } else if (msg.type === "room:ready") {
      this.handleReady(client, msg, requestId);
    } else if (msg.type.startsWith("room:set-") || msg.type === "room:answer-join") {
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
    if (!room || client.roomId !== room.id || client.playerId !== hostOf(room)?.id) {
      this.sendResult(client.socket, requestId, { status: "rejected", code: "FORBIDDEN_AUTHORITY", message: "Only this room's host can change lobby options." });
      return;
    }
    const staysOpen = msg.type === "room:set-visibility" || msg.type === "room:answer-join";
    if (room.phase !== "waiting" && !(staysOpen && room.phase === "countdown")) {
      this.sendResult(client.socket, requestId, { status: "rejected", code: "INVALID_REQUEST", message: "This lobby option is locked." });
      return;
    }
    if (msg.type === "room:answer-join") {
      const request = room.joinRequests.find(({ id }) => id === msg.payload.joinRequestId);
      this.sendResult(client.socket, requestId, request ? { status: "accepted", data: {} }
        : { status: "rejected", code: "INVALID_REQUEST", message: "They are not waiting any more." });
      if (!request) return;
      if (msg.payload.accept) this.admit(room, request);
      else {
        request.client.askAgainAtMs = this.nowMs() + ASK_AGAIN_AFTER_MS;
        this.refuse(room, request, "JOIN_DECLINED", "The host did not let you in this time.");
      }
      this.publishRoomUpdate(room);
      return;
    }
    if (msg.type === "room:set-map") room.mapId = msg.payload.mapId;
    else if (msg.type === "room:set-map-size") room.mapSize = msg.payload.mapSize;
    else if (msg.type === "room:set-mode") room.gameMode = msg.payload.gameMode;
    else if (msg.type === "room:set-bot-difficulty") room.botDifficulty = msg.payload.botDifficulty;
    else if (msg.type === "room:set-bots") {
      room.botCount = msg.payload.botCount;
      this.seatBots(room);
      this.scheduleStart(room);
    } else {
      room.visibility = msg.payload.visibility;
      // Nobody needs the host's word for a public room.
      if (room.visibility === "public") for (const request of [...room.joinRequests]) this.admit(room, request);
    }
    this.sendResult(client.socket, requestId, { status: "accepted", data: {} });
    this.publishRoomUpdate(room);
  }

  private handlePlayerLeave(client: ConnectedClient, requestId: string | null): void {
    const room = client.roomId ? this.rooms.get(client.roomId) : undefined;
    client.roomId = null;
    if (room && client.playerId) this.leaveRoom(room, client.playerId);
    if (requestId) {
      this.sendResult(client.socket, requestId, {
        status: "accepted",
        data: {},
      });
    }
  }

  private handleReady(client: ConnectedClient, msg: CommonMessage, requestId: string | null): void {
    if (!requestId || !isReadyMessage(msg)) {
      if (requestId) this.sendResult(client.socket, requestId, { status: "rejected", code: "INVALID_REQUEST", message: "Invalid ready message." });
      else this.sendError(client.socket, null, "INVALID_REQUEST", "Ready needs a request ID.");
      return;
    }
    const room = client.roomId === msg.roomId ? this.rooms.get(msg.roomId) : undefined;
    const member = room?.players.find(({ id }) => id === client.playerId);
    if (!room || !member) {
      this.sendResult(client.socket, requestId, { status: "rejected", code: "FORBIDDEN_AUTHORITY", message: "You are not a member of this lobby." });
      return;
    }
    if (room.phase !== "waiting") {
      this.sendResult(client.socket, requestId, { status: "rejected", code: "INVALID_REQUEST", message: "The countdown has already started." });
      return;
    }
    member.ready = msg.payload.ready;
    this.sendResult(client.socket, requestId, { status: "accepted", data: {} });
    this.scheduleStart(room);
    this.publishRoomUpdate(room);
  }

  /** A refreshed page or a returning network takes its old seat back, whatever the room is doing. */
  private handleResume(client: ConnectedClient, msg: CommonMessage, requestId: string | null): void {
    if (!requestId || !isResumeMessage(msg)) {
      this.sendError(client.socket, requestId, "INVALID_REQUEST", "Invalid resume request.");
      return;
    }
    const { seatToken } = msg.payload;
    const room = client.roomId ? undefined : [...this.rooms.values()].find(({ players }) => players.some(member => member.seatToken === seatToken));
    const member = room?.players.find(player => player.seatToken === seatToken);
    if (!room || !member) {
      this.sendResult(client.socket, requestId, { status: "rejected", code: "SEAT_GONE", message: "That game is over, or your seat was given away." });
      return;
    }
    for (const other of this.clients.values()) {
      if (other.roomId !== room.id || other.playerId !== member.id) continue;
      other.roomId = null;
      this.send(other.socket, createSeatMoved());
    }
    clearTimeout(member.awayTimer);
    member.awayTimer = undefined;
    member.away = false;
    Object.assign(client, { playerId: member.id, roomId: room.id, nickname: member.nickname, characterId: member.characterId });
    this.sendResult(client.socket, requestId, { status: "accepted", data: { ...this.seatData(room, member), phase: room.phase } });
    for (const line of room.chatLog) this.send(client.socket, line);
    if (room.match && room.activeMatch) {
      forgetInputs(room.activeMatch, member.id);
      room.match = returnPlayer(room.match, member.id);
      this.send(client.socket, this.matchStartMessage(room.match, room.activeMatch, room));
      this.pauseRosterChanged(room);
    } else if (room.finale) {
      for (const message of room.finale) this.send(client.socket, message);
    } else {
      this.lobbyMovement.restart(room.id, member.id);
      this.publishRoomUpdate(room);
    }
  }

  private handlePlayerJoin(client: ConnectedClient, msg: CommonMessage, requestId: string | null): void {
    if (!requestId) {
      this.sendError(client.socket, null, "INVALID_REQUEST", "Missing requestId on player:join.");
      return;
    }
    const reject = (code: string, message: string) => this.sendResult(client.socket, requestId, { status: "rejected", code, message });

    const payload = msg.payload as Record<string, unknown>;
    const mode = payload.mode;
    if (mode !== "quick_play" && mode !== "create_lobby" && mode !== "code" && mode !== "room" && mode !== "rematch") {
      return reject("INVALID_REQUEST", "Choose Quick play, Create lobby, a lobby, Join by code, or Rematch.");
    }
    const validatedNickname = validateNickname(typeof payload.nickname === "string" ? payload.nickname : "");
    if (!validatedNickname.ok) return reject("INVALID_NICKNAME", validatedNickname.message);
    const entry: RoomEntry = {
      nickname: validatedNickname.nickname, characterId: isCharacterId(payload.characterId) ? payload.characterId : undefined,
    };

    const currentRoom = client.roomId ? this.rooms.get(client.roomId) : undefined;
    if (currentRoom?.phase === "playing") return reject("MATCH_ALREADY_STARTED", "Leave the current match before joining another room.");
    if (client.askingRoomId) return reject("JOIN_PENDING", "Wait for the host's answer, or cancel your request first.");

    let room: ServerRoom | undefined;
    if (mode === "rematch" || currentRoom?.phase === "results") {
      if (currentRoom?.phase !== "results") return reject("REMATCH_UNAVAILABLE", "No completed match to rematch.");
      if (currentRoom.rematchEligiblePlayerIds && !currentRoom.rematchEligiblePlayerIds.includes(client.playerId ?? "")) {
        return reject("REMATCH_INELIGIBLE", "You are not eligible for this rematch lobby.");
      }
      room = currentRoom.rematchRoomId ? this.rooms.get(currentRoom.rematchRoomId) : undefined;
      if (room && (room.phase === "playing" || room.phase === "results")) return reject("REMATCH_ALREADY_STARTED", "The rematch has already started.");
      if (!room) {
        const { visibility, mapId, mapSize, gameMode, botCount, botDifficulty, rematchEligiblePlayerIds, rematchReservedUntilMs } = currentRoom;
        room = this.openRoom({ visibility, mapId, mapSize, gameMode, botCount, botDifficulty, rematchEligiblePlayerIds, rematchReservedUntilMs });
        currentRoom.rematchRoomId = room?.id;
      }
    } else if (mode === "code") {
      const code = typeof payload.code === "string" ? payload.code.trim().toUpperCase() : "";
      if (!/^[ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/.test(code)) return reject("INVALID_CODE", "Enter six letters, excluding I and O.");
      room = this.rooms.get(this.roomByCode.get(code) ?? "");
      if (!room) return reject("ROOM_NOT_FOUND", "No active room found with code " + code);
    } else if (mode === "room") {
      room = this.rooms.get(typeof payload.roomId === "string" ? payload.roomId : "");
      if (!room) return reject("ROOM_NOT_FOUND", "That lobby has closed.");
    } else if (mode === "quick_play") {
      // The oldest public room with space, respecting places kept for a rematch.
      room = [...this.rooms.values()].find(candidate => candidate.visibility === "public" &&
        (candidate.phase === "waiting" || candidate.phase === "countdown") &&
        candidate.players.length + this.reservedSeats(candidate, client.playerId) < MAX_PLAYERS);
    }

    room ??= this.openRoom({ visibility: mode === "create_lobby" ? "private" : "public" });
    if (!room) return reject("CODE_ALLOCATION_FAILED", "Could not allocate a lobby code. Try again.");
    const problem = this.admissionProblem(room, entry, client);
    if (problem) return reject(problem.code, problem.message);

    // The list shows private rooms without their code, so their host decides.
    if (mode === "room" && room.visibility === "private") {
      const waitMs = client.askAgainAtMs - this.nowMs();
      if (waitMs > 0) return reject("JOIN_COOLDOWN", `Wait ${Math.ceil(waitMs / 1000)}s before asking again.`);
      if (room.joinRequests.length >= MAX_JOIN_REQUESTS) return reject("ROOM_FULL", "Too many people are asking already.");
      client.askingRoomId = room.id;
      room.joinRequests.push({ ...entry, id: `join_${++room.joinRequestCounter}`, client, requestId });
      this.publishRoomUpdate(room);
      return;
    }
    this.takeSeat(client, room, entry, requestId);
  }

  /** Why this person cannot sit down here, or null when they can. */
  private admissionProblem(room: ServerRoom, { nickname }: RoomEntry, client: ConnectedClient): { code: string; message: string } | null {
    if (room.phase === "playing" || room.phase === "results") return { code: "MATCH_ALREADY_STARTED", message: "Match has already started." };
    if (client.roomId === room.id) return { code: "INVALID_REQUEST", message: "You are already in this room." };
    if (room.players.length >= MAX_PLAYERS) return { code: "ROOM_FULL", message: "Room is already full." };
    if (room.players.length + this.reservedSeats(room, client.playerId) >= MAX_PLAYERS) {
      return { code: "ROOM_RESERVED", message: "Room is currently reserved for rematch participants." };
    }
    if (room.players.some(player => nicknameKey(player.nickname) === nicknameKey(nickname))) {
      return { code: "NICKNAME_TAKEN", message: "Nickname already taken in this room." };
    }
    return null;
  }

  /** Places kept for the finished match's people who have not come over yet. */
  private reservedSeats({ rematchEligiblePlayerIds: eligible, rematchReservedUntilMs, players }: ServerRoom, playerId: string | null): number {
    if (!eligible || this.nowMs() >= (rematchReservedUntilMs ?? 0) || eligible.includes(playerId ?? "")) return 0;
    return eligible.filter(id => !players.some(player => player.id === id)).length;
  }

  private takeSeat(client: ConnectedClient, room: ServerRoom, { nickname, characterId: preferred }: RoomEntry, requestId: string): void {
    // Walking into another room gives up the old seat.
    const previousRoom = client.roomId ? this.rooms.get(client.roomId) : undefined;
    client.roomId = null;
    if (previousRoom && client.playerId) this.leaveRoom(previousRoom, client.playerId);

    const usedChars = new Set(room.players.map((p) => p.characterId));
    const characterId = (preferred && !usedChars.has(preferred) ? preferred : undefined)
      ?? CHARACTERS.find((c) => !usedChars.has(c))
      ?? CHARACTERS[0];
    const member: ServerRoomMember = {
      id: client.playerId ?? randomUUID(), nickname, characterId, seatToken: randomUUID(), ready: false, away: false,
    };
    Object.assign(client, { playerId: member.id, roomId: room.id, nickname, characterId });
    room.players.push(member);
    this.seatBots(room);
    room.revision++;
    this.sendResult(client.socket, requestId, { status: "accepted", data: this.seatData(room, member) });
    this.scheduleStart(room);
    this.publishRoomUpdate(room);
  }

  private seatData(room: ServerRoom, { id, nickname, characterId, seatToken }: ServerRoomMember): Record<string, unknown> {
    return { playerId: id, roomId: room.id, roomCode: room.code, nickname, characterId, seatToken };
  }

  private admit(room: ServerRoom, request: JoinRequest): void {
    const problem = this.admissionProblem(room, request, request.client);
    if (problem) return this.refuse(room, request, problem.code, problem.message);
    this.endJoinRequest(room, request);
    this.takeSeat(request.client, room, request, request.requestId);
  }

  private refuse(room: ServerRoom, request: JoinRequest, code: string, message: string): void {
    this.endJoinRequest(room, request);
    this.sendResult(request.client.socket, request.requestId, { status: "rejected", code, message });
  }

  private endJoinRequest(room: ServerRoom, request: JoinRequest): void {
    room.joinRequests = room.joinRequests.filter(other => other !== request);
    request.client.askingRoomId = null;
  }

  private withdrawJoinRequest(client: ConnectedClient, message = "Connection closed."): void {
    const room = client.askingRoomId ? this.rooms.get(client.askingRoomId) : undefined;
    const request = room?.joinRequests.find(other => other.client === client);
    if (!room || !request) return;
    this.refuse(room, request, "JOIN_CANCELLED", message);
    this.publishRoomUpdate(room);
  }

  private seatBots(room: ServerRoom): void {
    room.bots = seatBots(room.players, room.bots, room.botCount, randomUUID);
  }

  /**
   * GAME_RULES section 1: wait from the second arrival, count down at once for four
   * or when every connected person is ready. Bots fill seats but never start a room
   * by themselves: someone alone with bots has to press Ready.
   */
  private scheduleStart(room: ServerRoom): void {
    if (room.phase !== "waiting") return;
    const seats = room.players.length + room.bots.length;
    const present = room.players.filter(member => !member.away);
    const everyoneReady = seats >= 2 && present.length > 0 && present.every(member => member.ready);
    if (everyoneReady || (room.players.length >= 2 && (seats >= MAX_PLAYERS || this.lobbyWaitMs <= 0))) {
      this.beginCountdown(room);
    } else if (room.players.length >= 2 && room.waitEndsAtMs === undefined) {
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

  private openRoom(settings: Partial<ServerRoom>): ServerRoom | undefined {
    for (let attempt = 0; attempt < 16; attempt++) {
      const code = generateRoomCode();
      if (this.roomByCode.has(code)) continue;
      const room: ServerRoom = {
        id: `room_${randomUUID()}`,
        code,
        visibility: "public",
        mapId: DEFAULT_MAP_ID,
        mapSize: DEFAULT_MAP_SIZE,
        gameMode: null,
        phase: "waiting",
        revision: 0,
        players: [],
        botCount: 0,
        botDifficulty: DEFAULT_BOT_DIFFICULTY,
        bots: [],
        joinRequests: [],
        joinRequestCounter: 0,
        matchSeq: 0,
        chatCounter: 0,
        chatLog: [],
        ...settings,
      };
      this.rooms.set(room.id, room);
      this.roomByCode.set(code, room.id);
      return room;
    }
    return undefined;
  }

  private listRooms(): RoomListing[] {
    return [...this.rooms.values()].flatMap((room): RoomListing[] => {
      const { id, visibility, gameMode, phase, players, bots } = room;
      const host = hostOf(room);
      if (phase === "results" || !host) return [];
      return [{ roomId: id, hostNickname: host.nickname, visibility, gameMode, people: players.length, bots: bots.length, maxPlayers: MAX_PLAYERS, phase }];
    }).slice(0, MAX_LISTED_ROOMS);
  }

  private roomListText(): string {
    return JSON.stringify(createRoomList(this.listRooms()));
  }

  private sendRoomList(client: ConnectedClient, text: string): void {
    if (text === client.lastRoomList || client.socket.readyState !== 1 /* OPEN */) return;
    client.lastRoomList = text;
    client.socket.send(text);
  }

  /** People on the start screen get one update for a burst of changes. */
  private roomsChanged(): void {
    if (this.roomListTimer) return;
    this.roomListTimer = setTimeout(() => {
      this.roomListTimer = undefined;
      const watchers = [...this.clients.values()].filter(client => client.watchingRooms && !client.roomId);
      if (!watchers.length) return;
      const text = this.roomListText();
      for (const client of watchers) this.sendRoomList(client, text);
    }, ROOM_LIST_DELAY_MS);
    this.roomListTimer.unref();
  }

  private publishRoomUpdate(room: ServerRoom): void {
    const now = this.nowMs();
    this.lobbyMovement.sync(room, now);
    this.roomsChanged();
    room.revision++;
    const playersObj: Record<string, { nickname: string; characterId: string; bot?: true; ready?: true; away?: true }> = {};
    for (const p of room.players) {
      playersObj[p.id] = { nickname: p.nickname, characterId: p.characterId, ...(p.ready ? { ready: true } : {}), ...(p.away ? { away: true } : {}) };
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
        hostPlayerId: hostOf(room)?.id ?? null,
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
        botDifficulty: room.botDifficulty,
        ...(room.joinRequests.length ? {
          joinRequests: room.joinRequests.map(({ id, nickname, characterId }): JoinRequestSummary => ({ id, nickname, characterId: characterId ?? CHARACTERS[0] })),
        } : {}),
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
    const line = {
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
    };
    room.chatLog = [...room.chatLog, line].slice(-CHAT_HISTORY_LIMIT);
    this.broadcastToRoom(room.id, line);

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
      return connectedIds.has(id) && player && !player.eliminated && player.lives > 0;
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
    active.queuedInputs.length = 0;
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

  /** Someone left, dropped out or came back: votes restart, and a pause goes on for whoever is here. */
  private pauseRosterChanged(room: ServerRoom): void {
    const pause = room.activeMatch?.pause;
    if (!pause) return;
    const now = this.nowMs();
    if (isFrozen(pause)) this.setPause(room, { ...pause, eligiblePlayerIds: this.pauseEligiblePlayers(room).map(({ id }) => id) }, now);
    else this.checkVotingRoster(room, now);
  }

  private advancePause(room: ServerRoom, now: number): void {
    const active = room.activeMatch;
    if (!active) return;
    const pause = active.pause;
    if (pause.phase === "voting") {
      if (now >= pause.deadlineMs) this.setPause(room, { phase: "running", reason: "expired" }, now);
      return;
    }
    if (!isFrozen(pause)) return;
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
    for (const request of room.joinRequests) this.refuse(room, request, "MATCH_ALREADY_STARTED", "The match has started.");
    room.phase = "playing";
    this.lobbyMovement.forget(room.id);
    room.matchSeq = 1;

    const matchId = `match_${randomUUID()}`;
    const match = createMatch({
      matchId,
      roster: [
        ...room.players.map(({ id, nickname, characterId }) => ({ id, nickname, characterId })),
        ...room.bots.map(bot => ({ ...bot, bot: true })),
      ],
      mapId: room.mapId,
      mapSize: room.mapSize,
      gameMode: room.gameMode ?? DEFAULT_GAME_MODE,
      seeds: { map: this.createSeed(), drops: this.createSeed() },
    });
    room.match = match;

    // The initial state is the wall anchor for this match. A delayed lobby
    // callback creates a fresh timeline with no pre-start debt.
    const active: ActiveMatch = {
      scheduled: {
        nextDueAtMs: () => isFrozen(active.pause)
          ? active.pause.deadlineMs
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
      pendingRequests: new Map(), movementPaths: new Map(),
      pause: { phase: "running" }, pauseRevision: 0, nextVoteId: 1, pauseRequestedAtMs: new Map(),
    };
    room.activeMatch = active;
    this.broadcastToRoom(room.id, this.matchStartMessage(match, active, room));
    this.roomsChanged();

    this.matchScheduler.add(active.scheduled);
  }

  /** Everything a client needs to show this match from its current moment on. */
  private matchStartMessage(match: MatchState, active: Pick<ActiveMatch, "pause" | "pauseRevision">, room: ServerRoom, over = false): Record<string, unknown> {
    const state = getMatchSnapshot(match);
    if (match.tick > 0) for (const player of Object.values(state.players)) player.path = [{ x: player.x, y: player.y }];
    const { settingId, columns, rows, walls } = match.map;
    return {
      protocolVersion: 1, type: "game:start", roomId: room.id, matchId: match.matchId,
      seq: room.matchSeq, tick: match.tick, matchTimeMs: match.matchTimeMs, serverTimeMs: this.nowMs(),
      payload: {
        rulesVersion: "draft-1", gameMode: match.gameMode,
        map: { settingId, columns, rows, walls, blocks: state.blocks },
        state, pause: active.pause, pauseRevision: active.pauseRevision, ...(over ? { over } : {}),
      },
    };
  }

  private onMatchTick(room: ServerRoom, interval: StepInterval, catchUpNowMs: number | undefined): void {
    const active = room.activeMatch;
    if (!active || !room.match || room.phase !== "playing") return;

    const nextTick = room.match.tick + 1;
    const inputs = takeStepInputs(active, interval.startMs);
    // Bots press the same buttons as people and get the same answers.
    for (const { id } of [...room.bots, ...room.players.filter(member => member.away)]) {
      inputs.push(...botInputs(room.match, room.match.players[id]!, room.botDifficulty));
    }

    const stepResult = stepMatch(room.match, {
      tick: nextTick,
      inputs,
      movementInterval: {
        ...interval,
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
      room.finale = [this.matchStartMessage({ ...match, outcome: null }, { pause: { phase: "running" }, pauseRevision: active.pauseRevision }, room, true)];
      this.stopMatch(room);
      room.phase = "results";
      room.players = room.players.filter(member => !isReleased(member));
      room.rematchEligiblePlayerIds = room.players.map(({ id }) => id);
      room.rematchReservedUntilMs = now + this.rematchReservationMs;
      for (const pending of active.pendingRequests.values()) {
        this.sendResult(pending.socket, pending.requestId, rejectPause("MATCH_NOT_ACTIVE", "The match has ended."));
      }
    }
    const message = {
      protocolVersion: 1, type: outcome ? "game:end" : "game:update", roomId: room.id, matchId,
      seq: ++room.matchSeq, tick, matchTimeMs, serverTimeMs: now,
      payload: {
        state: snapshot, transitions: transitions.length > 0 ? transitions : undefined,
        pause: outcome ? { phase: "running" } : active.pause,
        pauseRevision: active.pauseRevision + (outcome ? 1 : 0),
      },
    };
    this.broadcastToRoom(room.id, message);
    if (!outcome) return;
    room.finale!.push(message);
    this.roomsChanged();
    if (!room.players.length) this.deleteRoom(room);
  }

  private stopMatch(room: ServerRoom): void {
    if (room.activeMatch) this.matchScheduler.remove(room.activeMatch.scheduled);
    room.activeMatch = undefined;
    room.match = undefined;
  }

  private deleteRoom(room: ServerRoom): void {
    this.stopMatch(room);
    this.clearStartTimers(room);
    for (const member of room.players) clearTimeout(member.awayTimer);
    this.rooms.delete(room.id);
    for (const request of room.joinRequests) this.refuse(room, request, "ROOM_NOT_FOUND", "That lobby has closed.");
    this.lobbyMovement.forget(room.id);
    this.roomByCode.delete(room.code);
    this.roomsChanged();
  }

  /** A closed connection keeps its seat for a while, so a refresh or a network gap costs nothing. */
  private holdSeat(client: ConnectedClient): void {
    const room = client.roomId ? this.rooms.get(client.roomId) : undefined;
    const member = room?.players.find(({ id }) => id === client.playerId);
    client.roomId = null;
    if (!room || !member) return;
    if (this.seatHoldMs <= 0) return this.leaveRoom(room, member.id);
    member.away = true;
    member.awayTimer = setTimeout(() => this.releaseSeat(room, member), this.seatHoldMs);
    if (room.activeMatch) {
      forgetInputs(room.activeMatch, member.id);
      this.pauseRosterChanged(room);
    } else {
      this.scheduleStart(room);
      this.publishRoomUpdate(room);
    }
  }

  private releaseSeat(room: ServerRoom, member: ServerRoomMember): void {
    if (!room.match) return this.leaveRoom(room, member.id);
    // The match does not wait, but its owner may still return to this seat until it ends.
    member.awayTimer = undefined;
    room.match = standInForPlayer(room.match, member.id);
    if (room.players.every(isReleased)) this.deleteRoom(room);
  }

  /** The others keep their room or match. In a match a bot takes over the character. */
  private leaveRoom(room: ServerRoom, playerId: string): void {
    const member = room.players.find(({ id }) => id === playerId);
    if (!member) return;
    clearTimeout(member.awayTimer);
    room.players = room.players.filter(other => other !== member);
    if (room.players.every(isReleased)) return this.deleteRoom(room);
    if (room.match && room.activeMatch) {
      forgetInputs(room.activeMatch, playerId);
      room.match = standInForPlayer(room.match, playerId);
      room.bots.push({ id: playerId, nickname: member.nickname, characterId: member.characterId });
      this.pauseRosterChanged(room);
      return;
    }
    if (room.mapVote) delete room.mapVote.votes[playerId];
    this.seatBots(room);
    if (room.phase !== "results" && room.players.length + (room.phase === "countdown" ? room.bots.length : 0) < 2) {
      this.clearStartTimers(room);
      room.phase = "waiting";
      for (const other of room.players) other.ready = false;
    }
    this.scheduleStart(room);
    this.publishRoomUpdate(room);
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
    this.wss.off("connection", this.onConnection);
    this.wss.off("close", this.onTransportClosed);
    for (const detach of [...this.detach.values()]) detach();
    clearInterval(this.lobbyTimer);
    clearTimeout(this.roomListTimer);
    clearInterval(this.heartbeatTimer);
    this.heartbeat.dispose();
    this.sockets.clear();
    this.lobbyMovement.dispose();
    this.matchScheduler.dispose();
    this.clients.clear();
    for (const room of this.rooms.values()) this.deleteRoom(room);
    clearTimeout(this.roomListTimer);
  }
}

export function createGameOrchestrator(
  wss: WebSocketServer,
  options?: OrchestratorOptions,
): GameOrchestrator {
  return new GameOrchestrator(wss, options);
}

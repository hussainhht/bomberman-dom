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
import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { parseCommonMessage, type CommonMessage } from "../shared/protocol/common.js";
import { nicknameKey, validateNickname } from "../shared/nickname.js";
import { createMatch, stepMatch, getMatchSnapshot, type MatchState, type MatchInput } from "../game/match.js";
import { movementExpiryServerTimeMs } from "../game/movementSnapshot.js";
import { createLobbyStepper, DEFAULT_LOBBY_MOTION } from "./lobby-movement.js";
import { isLobbyMove, type LobbyPositions } from "../shared/protocol/lobby-movement.js";
import { isClockPingMessage, createClockPongMessage } from "../shared/protocol/clock.js";
import { isMoveDirection } from "../shared/protocol/game.js";
import { createRoomExpiredMessage } from "../shared/protocol/lifecycle.js";
import { isLobbySolid, LOBBY_SPAWNS } from "../shared/lobby-world.js";
import { DEFAULT_MAP_ID, DEFAULT_MAP_SIZE, type MapId, type MapSize } from "../shared/constants.js";
import { isLobbyControlMessage } from "../shared/protocol/lobby-controls.js";
import { CHAT_TEXT_FEEDBACK, validateChatText } from "../shared/chat.js";
import { createChatAllowance, type ChatAllowance } from "./chat.js";
import { createFixedStepDriver, createFixedStepTimeline, STEP_INTERVAL_MS, type FixedStepRoom, type StepInterval } from "./fixed-step.js";

export interface ConnectedClient {
  socket: WebSocket;
  playerId: string | null;
  roomId: string | null;
  nickname: string | null;
  characterId: string | null;
  chatAllowance: ChatAllowance;
}

export interface ServerRoomPlayer {
  id: string;
  nickname: string;
  characterId: string;
}

type QueuedMatchInput = { input: MatchInput; receivedAtMs: number };
type PendingBombRequest = { playerId: string; socket: WebSocket; requestId: string };
type ActiveMatch = {
  scheduled: FixedStepRoom;
  queuedInputs: QueuedMatchInput[];
  admittedMovementSeq: Map<string, number>;
  pendingInputCounts: Map<string, number>;
  pendingBombRequests: Map<string, PendingBombRequest>;
  departedPlayerIds: Set<string>;
  // Confirmed route since the previous publication, not just the latest tick.
  movementPaths: Map<string, { x: number; y: number }[]>;
};

export interface ServerRoom {
  id: string;
  code: string;
  visibility: "public" | "private";
  mapId: MapId;
  mapSize: MapSize;
  phase: "waiting" | "countdown" | "playing" | "results";
  revision: number;
  players: ServerRoomPlayer[];
  lobby?: LobbyPositions;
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
  countdownDurationMs?: number;
  // Test-only wall pacing. Each executed logical step still advances one tick.
  stepIntervalMs?: number;
  publishIntervalTicks?: number;
  finishedRoomExpiryMs?: number;
  nowMs?: () => number;
  workMs?: () => number;
  autoScheduleMatches?: boolean;
}

const CHARACTERS = ["walter_white", "jesse_s1", "hank", "gus_fring"] as const;
// Only combat intentions are asynchronous in this dispatcher. The other
// requests settle in their receipt handler before another is dispatched.
const MAX_PENDING_COMBAT_INPUTS_PER_CONNECTION = 32;

function bombRequestKey(playerId: string, requestId: string): string {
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

export function generateRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export class GameOrchestrator {
  private wss: WebSocketServer;
  private clients = new Map<WebSocket, ConnectedClient>();
  private rooms = new Map<string, ServerRoom>();
  private roomByCode = new Map<string, string>();
  private countdownDurationMs: number;
  private stepIntervalMs: number;
  private publishIntervalTicks: number;
  private finishedRoomExpiryMs: number;
  private nowMs: () => number;
  private matchScheduler: ReturnType<typeof createFixedStepDriver>;
  private lobbyMovement = createLobbyStepper<ServerRoom>(DEFAULT_LOBBY_MOTION, {
    getRoom: id => this.rooms.get(id), deadline: room => room.countdownEndsAtMs ?? null,
    isSolid: isLobbySolid, spawn: index => LOBBY_SPAWNS[index % LOBBY_SPAWNS.length]!,
  });
  private lobbyTimer: ReturnType<typeof setInterval>;

  constructor(wss: WebSocketServer, options: OrchestratorOptions = {}) {
    this.wss = wss;
    this.countdownDurationMs = options.countdownDurationMs ?? 10_000;
    this.stepIntervalMs = options.stepIntervalMs ?? STEP_INTERVAL_MS;
    if (!Number.isFinite(this.stepIntervalMs) || this.stepIntervalMs <= 0) throw new Error("Invalid match scheduler interval");
    this.publishIntervalTicks = options.publishIntervalTicks ?? 3;
    this.finishedRoomExpiryMs = options.finishedRoomExpiryMs ?? 60_000;
    this.nowMs = options.nowMs ?? (() => performance.now());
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
      };
      this.clients.set(socket, client);

      socket.on("message", (data) => {
        const receivedAtMs = this.nowMs();
        const text = typeof data === "string" ? data : data.toString("utf8");
        this.handleRawMessage(client, text, receivedAtMs);
      });

      socket.on("close", () => {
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
    result:
      | { status: "accepted"; data: Record<string, unknown> }
      | { status: "rejected"; code: string; message: string },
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
      this.handlePlayerBomb(client, msg, requestId, receivedAtMs);
    } else if (msg.type === "player:leave") {
      this.handlePlayerLeave(client, requestId, receivedAtMs);
    } else if (msg.type === "room:set-map" || msg.type === "room:set-map-size" || msg.type === "room:set-visibility") {
      this.handleLobbyControl(client, msg, requestId);
    }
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
        phase: "waiting",
        revision: 0,
        players: [],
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
    const characterId = CHARACTERS.find((c) => !usedChars.has(c)) ?? CHARACTERS[0];

    client.playerId = playerId;
    client.roomId = room.id;
    client.nickname = nickname;
    client.characterId = characterId;

    room.players.push({
      id: playerId,
      nickname,
      characterId,
    });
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

    if (room.players.length >= 2 && room.phase === "waiting") {
      room.phase = "countdown";
      room.countdownEndsAtMs = this.nowMs() + this.countdownDurationMs;
      room.countdownTimer = setTimeout(() => {
        this.startMatch(room!);
      }, this.countdownDurationMs);
    }

    // Broadcast room:update to all room members
    this.publishRoomUpdate(room);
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
      phase: "waiting",
      revision: 0,
      players: [],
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
    const playersObj: Record<string, { nickname: string; characterId: string }> = {};
    for (const p of room.players) {
      playersObj[p.id] = { nickname: p.nickname, characterId: p.characterId };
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
        playerCount: room.players.length,
        maxPlayers: 4,
        countdownEndsAtMs: room.countdownEndsAtMs ?? null,
        visibility: room.visibility,
        mapId: room.mapId,
        mapSize: room.mapSize,
        ...(room.lobby ? { lobby: room.lobby } : {}),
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

  private handlePlayerMove(client: ConnectedClient, msg: CommonMessage, receivedAtMs: number): void {
    if (!client.roomId || !client.playerId) return;
    const room = this.rooms.get(client.roomId);
    const active = room?.activeMatch;
    if (!room || !active || msg.matchId !== room.match?.matchId) return;

    const { direction, inputSeq } = msg.payload;
    if (!isMoveDirection(direction) || typeof inputSeq !== "number" || !Number.isSafeInteger(inputSeq) ||
        inputSeq <= (active.admittedMovementSeq.get(client.playerId) ?? 0)) return;

    if (queueCombatInput(active, {
      kind: "move", playerId: client.playerId, direction, inputSeq,
      expiresAtServerTimeMs: movementExpiryServerTimeMs(receivedAtMs),
    }, receivedAtMs)) active.admittedMovementSeq.set(client.playerId, inputSeq);
  }

  private handlePlayerBomb(client: ConnectedClient, msg: CommonMessage, requestId: string | null, receivedAtMs: number): void {
    if (!client.roomId || !client.playerId || !requestId) return;
    const room = this.rooms.get(client.roomId);
    const active = room?.activeMatch;
    if (!room || !active || msg.matchId !== room.match?.matchId) {
      this.sendResult(client.socket, requestId, {
        status: "rejected",
        code: "MATCH_NOT_ACTIVE",
        message: "No active match in progress.",
      });
      return;
    }

    const key = bombRequestKey(client.playerId, requestId);
    if (active.pendingBombRequests.has(key)) return;
    if (!queueCombatInput(active, { kind: "bomb", playerId: client.playerId, requestId }, receivedAtMs)) {
      this.sendResult(client.socket, requestId, { status: "rejected", code: "SERVER_BUSY", message: "Too many pending match inputs." });
      return;
    }
    active.pendingBombRequests.set(key, { playerId: client.playerId, socket: client.socket, requestId });
  }

  private startMatch(room: ServerRoom): void {
    if (room.countdownTimer) {
      clearTimeout(room.countdownTimer);
      room.countdownTimer = undefined;
    }

    room.phase = "playing";
    this.lobbyMovement.forget(room.id);
    room.countdownEndsAtMs = undefined;
    room.matchSeq = 1;

    const matchId = `match_${randomUUID()}`;
    const match = createMatch({
      matchId,
      roster: room.players,
      mapId: room.mapId,
      mapSize: room.mapSize,
    });
    room.match = match;

    // Broadcast game:start snapshot
    const state = getMatchSnapshot(match);
    const startPayload = {
      rulesVersion: "draft-1",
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
    const timeline = createFixedStepTimeline(this.nowMs(), this.stepIntervalMs);
    const scheduled: FixedStepRoom = {
      nextDueAtMs: timeline.nextDueAtMs,
      pendingSteps: timeline.pendingSteps,
      beginPass: timeline.capBacklog,
      step: (now, catchingUp) => this.onMatchTick(room, timeline.takeStep(), catchingUp ? now : undefined),
    };
    room.activeMatch = {
      scheduled, queuedInputs: [], admittedMovementSeq: new Map(), pendingInputCounts: new Map(),
      pendingBombRequests: new Map(), departedPlayerIds: new Set(), movementPaths: new Map(),
    };
    this.broadcastToRoom(room.id, {
      protocolVersion: 1,
      type: "game:start",
      roomId: room.id,
      matchId,
      seq: room.matchSeq,
      tick: 0,
      matchTimeMs: 0,
      payload: startPayload,
    });

    this.matchScheduler.add(scheduled);
  }

  private onMatchTick(room: ServerRoom, interval: StepInterval, catchUpNowMs: number | undefined): void {
    const active = room.activeMatch;
    if (!active || !room.match || room.phase !== "playing") return;

    const nextTick = room.match.tick + 1;
    const inputs = takeStepInputs(active, interval.startMs);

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

    // Send bomb request results
    for (const res of stepResult.inputResults) {
      if (res.kind === "bomb") {
        const key = bombRequestKey(res.playerId, res.requestId);
        const pending = active.pendingBombRequests.get(key);
        if (pending) {
          active.pendingBombRequests.delete(key);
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

    const isMatchEnded = room.match.outcome !== null;
    const shouldPublish =
      isMatchEnded ||
      nextTick % this.publishIntervalTicks === 0 ||
      stepResult.important ||
      stepResult.transitions.length > 0;

    if (shouldPublish) {
      room.matchSeq++;
      const snapshot = getMatchSnapshot(room.match);
      for (const [id, player] of Object.entries(snapshot.players)) {
        player.path = active.movementPaths.get(id) ?? [{ x: player.x, y: player.y }];
      }
      active.movementPaths.clear();

      if (isMatchEnded) {
        const final = room.match;
        this.stopMatch(room);
        room.phase = "results";
        room.players = room.players.filter(player => !active.departedPlayerIds.has(player.id));
        room.rematchEligiblePlayerIds = room.players.map((p) => p.id);
        room.rematchReservedUntilMs = this.nowMs() + this.finishedRoomExpiryMs;
        room.expiryTimer = setTimeout(() => {
          this.expireFinishedRoom(room);
        }, this.finishedRoomExpiryMs);
        for (const pending of active.pendingBombRequests.values()) {
          this.sendResult(pending.socket, pending.requestId, { status: "rejected", code: "MATCH_NOT_ACTIVE", message: "The match has ended." });
        }

        this.broadcastToRoom(room.id, {
          protocolVersion: 1,
          type: "game:end",
          roomId: room.id,
          matchId: final.matchId,
          seq: room.matchSeq,
          tick: final.tick,
          matchTimeMs: final.matchTimeMs,
          payload: {
            state: snapshot,
            transitions: stepResult.transitions.length > 0 ? stepResult.transitions : undefined,
          },
        });
        if (!room.players.length) this.expireFinishedRoom(room);
      } else {
        this.broadcastToRoom(room.id, {
          protocolVersion: 1,
          type: "game:update",
          roomId: room.id,
          matchId: room.match.matchId,
          seq: room.matchSeq,
          tick: room.match.tick,
          matchTimeMs: room.match.matchTimeMs,
          payload: {
            state: snapshot,
            transitions: stepResult.transitions.length > 0 ? stepResult.transitions : undefined,
          },
        });
      }
    }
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
    clearTimeout(room.countdownTimer);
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
      for (const [key, pending] of active.pendingBombRequests) {
        if (pending.playerId !== playerId) continue;
        active.pendingBombRequests.delete(key);
        this.sendResult(pending.socket, pending.requestId, { status: "rejected", code: "PLAYER_NOT_ACTIVE", message: "Player left the match." });
      }
      active.queuedInputs.push({ input: { kind: "departure", playerId }, receivedAtMs });
    } else {
      // Remove from room
      room.players = room.players.filter((p) => p.id !== client.playerId);
      room.revision++;

      if (room.players.length === 0) {
        this.deleteRoom(room);
      } else {
        if (room.phase === "countdown" && room.players.length < 2) {
          if (room.countdownTimer) {
            clearTimeout(room.countdownTimer);
            room.countdownTimer = undefined;
          }
          room.phase = "waiting";
          room.countdownEndsAtMs = undefined;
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

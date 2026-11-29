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
import { parseCommonMessage, type CommonMessage } from "../shared/protocol/common.js";
import { createMatch, stepMatch, getMatchSnapshot, type MatchState, type MatchInput } from "../game/match.js";
import { createLobbyStepper, DEFAULT_LOBBY_MOTION } from "./lobby-movement.js";
import { isLobbyMove, type LobbyPositions } from "../shared/protocol/lobby-movement.js";
import { isClockPingMessage, createClockPongMessage } from "../shared/protocol/clock.js";
import { isLobbySolid, LOBBY_SPAWNS } from "../shared/lobby-world.js";
import { DEFAULT_MAP_ID, DEFAULT_MAP_SIZE, type MapId, type MapSize } from "../shared/constants.js";
import { isLobbyControlMessage } from "../shared/protocol/lobby-controls.js";
import { CHAT_TEXT_FEEDBACK, validateChatText } from "../shared/chat.js";
import { createChatAllowance, type ChatAllowance } from "./chat.js";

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
  matchTimer?: NodeJS.Timeout | undefined;
  matchTick: number;
  matchSeq: number;
  queuedInputs: MatchInput[];
  // Confirmed route since the previous publication, not just the latest tick.
  movementPaths: Map<string, { x: number; y: number }[]>;
  pendingBombRequests: Map<string, { socket: WebSocket; requestId: string }>;
  chatCounter: number;
  expiryTimer?: NodeJS.Timeout | undefined;
  rematchRoomId?: string | undefined;
  rematchEligiblePlayerIds?: string[] | undefined;
  rematchReservedUntilMs?: number | undefined;
}

export interface OrchestratorOptions {
  countdownDurationMs?: number;
  stepIntervalMs?: number;
  publishIntervalTicks?: number;
  finishedRoomExpiryMs?: number;
}

const CHARACTERS = ["walter_white", "jesse_s1", "hank", "gus_fring"] as const;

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
  private lobbyMovement = createLobbyStepper<ServerRoom>(DEFAULT_LOBBY_MOTION, {
    getRoom: id => this.rooms.get(id), deadline: room => room.countdownEndsAtMs ?? null,
    isSolid: isLobbySolid, spawn: index => LOBBY_SPAWNS[index % LOBBY_SPAWNS.length]!,
  });
  private lobbyTimer: ReturnType<typeof setInterval>;

  constructor(wss: WebSocketServer, options: OrchestratorOptions = {}) {
    this.wss = wss;
    this.countdownDurationMs = options.countdownDurationMs ?? 10_000;
    this.stepIntervalMs = options.stepIntervalMs ?? (1000 / 60);
    this.publishIntervalTicks = options.publishIntervalTicks ?? 3;
    this.finishedRoomExpiryMs = options.finishedRoomExpiryMs ?? 60_000;

    this.bindServer();
    this.lobbyTimer = setInterval(() => {
      for (const room of this.lobbyMovement.advance(Date.now())) this.publishRoomUpdate(room);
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
        const text = typeof data === "string" ? data : data.toString("utf8");
        this.handleRawMessage(client, text);
      });

      socket.on("close", () => {
        this.handleClientDeparture(client);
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

  private handleRawMessage(client: ConnectedClient, text: string): void {
    const parse = parseCommonMessage(text);
    if (!parse.ok) {
      this.sendError(client.socket, null, "INVALID_MESSAGE", "Malformed message envelope.");
      return;
    }

    const msg = parse.message;
    const requestId = typeof msg.requestId === "string" ? msg.requestId : null;

    if (isClockPingMessage(msg)) {
      const receivedAtMs = Date.now();
      this.send(client.socket, createClockPongMessage(msg.requestId, receivedAtMs, Date.now()));
    } else if (msg.type === "lobby:move") {
      if (isLobbyMove(msg) && client.playerId && client.roomId === msg.roomId) {
        this.lobbyMovement.submit(client.playerId, msg, Date.now());
      }
    } else if (msg.type === "player:join") {
      this.handlePlayerJoin(client, msg, requestId);
    } else if (msg.type === "chat:send") {
      this.handleChatSend(client, msg, requestId);
    } else if (msg.type === "player:move") {
      this.handlePlayerMove(client, msg);
    } else if (msg.type === "player:bomb") {
      this.handlePlayerBomb(client, msg, requestId);
    } else if (msg.type === "player:leave") {
      this.handlePlayerLeave(client, msg, requestId);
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

  private handlePlayerLeave(client: ConnectedClient, _msg: CommonMessage, requestId: string | null): void {
    if (client.roomId) {
      this.handleClientDeparture(client);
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
    const rawNickname = typeof payload.nickname === "string" ? payload.nickname.trim() : "";
    const mode = payload.mode;
    if (mode !== "quick_play" && mode !== "create_lobby" && mode !== "code" && mode !== "rematch") {
      this.sendResult(client.socket, requestId, { status: "rejected", code: "INVALID_REQUEST", message: "Choose Quick play, Create lobby, Join by code, or Rematch." });
      return;
    }

    if (!rawNickname || rawNickname.length < 1 || rawNickname.length > 16) {
      this.sendResult(client.socket, requestId, {
        status: "rejected",
        code: "INVALID_NICKNAME",
        message: "Nickname must be between 1 and 16 characters.",
      });
      return;
    }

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
        } else if (Date.now() < (currentRoom.rematchReservedUntilMs ?? 0)) {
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
      this.handleClientDeparture(client);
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
      const isRematchActive = typeof candidateRoom.rematchReservedUntilMs === "number" && Date.now() < candidateRoom.rematchReservedUntilMs;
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
          const isRematchActive = typeof r.rematchReservedUntilMs === "number" && Date.now() < r.rematchReservedUntilMs;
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
        matchTick: 0,
        matchSeq: 0,
        queuedInputs: [],
        movementPaths: new Map(),
        pendingBombRequests: new Map(),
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

    if (room.players.some((p) => p.nickname.toLowerCase() === rawNickname.toLowerCase())) {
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
    client.nickname = rawNickname;
    client.characterId = characterId;

    room.players.push({
      id: playerId,
      nickname: rawNickname,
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
        nickname: rawNickname,
        characterId,
      },
    });

    if (room.players.length >= 2 && room.phase === "waiting") {
      room.phase = "countdown";
      room.countdownEndsAtMs = Date.now() + this.countdownDurationMs;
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
      matchTick: 0,
      matchSeq: 0,
      queuedInputs: [],
      movementPaths: new Map(),
      pendingBombRequests: new Map(),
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
    this.lobbyMovement.sync(room, Date.now());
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
      serverTimeMs: Date.now(),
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
    if (!client.chatAllowance.spend(performance.now())) {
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
      serverTimeMs: Date.now(),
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

  private handlePlayerMove(client: ConnectedClient, msg: CommonMessage): void {
    if (!client.roomId || !client.playerId) return;
    const room = this.rooms.get(client.roomId);
    if (!room || room.phase !== "playing" || !room.match) return;

    const payload = msg.payload as Record<string, unknown>;
    const direction = typeof payload.direction === "string" ? payload.direction : "none";
    const inputSeq = typeof payload.inputSeq === "number" ? payload.inputSeq : 0;

    if (!["up", "down", "left", "right", "none"].includes(direction)) return;

    room.queuedInputs.push({
      kind: "move",
      playerId: client.playerId,
      direction: direction as "up" | "down" | "left" | "right" | "none",
      inputSeq,
    });
  }

  private handlePlayerBomb(client: ConnectedClient, msg: CommonMessage, requestId: string | null): void {
    if (!client.roomId || !client.playerId || !requestId) return;
    const room = this.rooms.get(client.roomId);
    if (!room || room.phase !== "playing" || !room.match) {
      this.sendResult(client.socket, requestId, {
        status: "rejected",
        code: "MATCH_NOT_ACTIVE",
        message: "No active match in progress.",
      });
      return;
    }

    room.pendingBombRequests.set(requestId, { socket: client.socket, requestId });
    room.queuedInputs.push({
      kind: "bomb",
      playerId: client.playerId,
      requestId,
    });
  }

  private startMatch(room: ServerRoom): void {
    if (room.countdownTimer) {
      clearTimeout(room.countdownTimer);
      room.countdownTimer = undefined;
    }

    room.phase = "playing";
    this.lobbyMovement.forget(room.id);
    room.matchTick = 0;
    room.matchSeq = 1;
    room.movementPaths.clear();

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

    // Start 60 Hz ticker loop
    room.matchTimer = setInterval(() => {
      this.onMatchTick(room);
    }, this.stepIntervalMs);
  }

  private onMatchTick(room: ServerRoom): void {
    if (!room.match || room.phase !== "playing") return;

    room.matchTick++;
    const inputs = [...room.queuedInputs];
    room.queuedInputs = [];

    const stepResult = stepMatch(room.match, {
      tick: room.matchTick,
      inputs,
    });
    for (const [id, player] of Object.entries(stepResult.state.players)) {
      const previous = room.match.players[id]!;
      let path = room.movementPaths.get(id);
      if (!path) {
        path = [{ x: previous.x, y: previous.y }];
        room.movementPaths.set(id, path);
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
        const pending = room.pendingBombRequests.get(res.requestId);
        if (pending) {
          room.pendingBombRequests.delete(res.requestId);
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
      room.matchTick % this.publishIntervalTicks === 0 ||
      stepResult.transitions.length > 0;

    if (shouldPublish) {
      room.matchSeq++;
      const snapshot = getMatchSnapshot(room.match);
      for (const [id, player] of Object.entries(snapshot.players)) {
        player.path = room.movementPaths.get(id) ?? [{ x: player.x, y: player.y }];
      }
      room.movementPaths.clear();

      if (isMatchEnded) {
        if (room.matchTimer) {
          clearInterval(room.matchTimer);
          room.matchTimer = undefined;
        }
        room.phase = "results";
        room.rematchEligiblePlayerIds = room.players.map((p) => p.id);
        room.rematchReservedUntilMs = Date.now() + 60_000;
        room.expiryTimer = setTimeout(() => {
          this.expireFinishedRoom(room);
        }, this.finishedRoomExpiryMs);

        this.broadcastToRoom(room.id, {
          protocolVersion: 1,
          type: "game:end",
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

  private expireFinishedRoom(room: ServerRoom): void {
    if (room.expiryTimer) {
      clearTimeout(room.expiryTimer);
      room.expiryTimer = undefined;
    }
    for (const client of this.clients.values()) {
      if (client.roomId === room.id) {
        client.roomId = null;
      }
    }
    this.rooms.delete(room.id);
    this.lobbyMovement.forget(room.id);
    this.roomByCode.delete(room.code);
  }

  private handleClientDeparture(client: ConnectedClient): void {
    if (!client.roomId || !client.playerId) return;
    const room = this.rooms.get(client.roomId);
    if (!room) return;

    if (room.phase === "playing" && room.match) {
      // Active match forfeiture
      room.queuedInputs.push({
        kind: "departure",
        playerId: client.playerId,
      });
    } else {
      // Remove from room
      room.players = room.players.filter((p) => p.id !== client.playerId);
      room.revision++;

      if (room.players.length === 0) {
        if (room.countdownTimer) clearTimeout(room.countdownTimer);
        if (room.matchTimer) clearInterval(room.matchTimer);
        if (room.expiryTimer) clearTimeout(room.expiryTimer);
        this.rooms.delete(room.id);
        this.lobbyMovement.forget(room.id);
        this.roomByCode.delete(room.code);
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

  public dispose(): void {
    clearInterval(this.lobbyTimer);
    this.lobbyMovement.dispose();
    for (const room of this.rooms.values()) {
      if (room.countdownTimer) clearTimeout(room.countdownTimer);
      if (room.matchTimer) clearInterval(room.matchTimer);
      if (room.expiryTimer) clearTimeout(room.expiryTimer);
    }
    this.rooms.clear();
    this.roomByCode.clear();
    this.clients.clear();
  }
}

export function createGameOrchestrator(
  wss: WebSocketServer,
  options?: OrchestratorOptions,
): GameOrchestrator {
  return new GameOrchestrator(wss, options);
}

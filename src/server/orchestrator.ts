// The authoritative game server: who is connected, which rooms exist, and what every
// client message does. Rules: GAME_RULES.md, LOBBIES.md, POST_MATCH.md; messages: MESSAGES.md.
//
// This file owns the rooms: admission, seats, lobby settings and the end of a room. The parts
// with a clock or a protocol of their own live beside it: room-start.ts (wait and countdown),
// lobby-movement.ts, match-runner.ts, room-list.ts and chat.ts.

import type { WebSocketServer } from "ws";
import { randomInt, randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { parseCommonMessage, type CommonMessage } from "../shared/protocol/common.js";
import { nicknameKey, validateNickname } from "../shared/nickname.js";
import { seatBots } from "../shared/bots.js";
import { isLobbyMove } from "../shared/protocol/lobby-movement.js";
import { isClockPingMessage, createClockPongMessage } from "../shared/protocol/clock.js";
import { createSeatMoved, isReadyMessage, isResumeMessage } from "../shared/protocol/rooms.js";
import { CHARACTER_IDS, MAX_PLAYERS, isCharacterId } from "../shared/constants.js";
import { isLobbyControlMessage } from "../shared/protocol/lobby-controls.js";
import { isMapVoteMessage } from "../shared/protocol/map-vote.js";
import { isCharacterSelectMessage } from "../shared/protocol/character.js";
import { isPauseRequestType } from "../shared/protocol/pause.js";
import { resolveMapVoteWinner } from "../shared/map-vote.js";
import { isRoomCode, normalizeRoomCode } from "../shared/room-code.js";
import { createChatAllowance, sayInRoom } from "./chat.js";
import { createLobbyMovement, LOBBY_STEP_MS } from "./lobby-movement.js";
import { PAUSE_DEFAULTS } from "./match-pause.js";
import { MatchRunner } from "./match-runner.js";
import { PauseReplies } from "./pause-replies.js";
import { createPeers } from "./realtime/peers.js";
import { isOpen, rejection, send, sendError, sendResult } from "./realtime/replies.js";
import { generateRoomCode } from "./room-codes.js";
import { createRoomListPublisher } from "./room-list.js";
import { createRoomStart } from "./room-start.js";
import {
  createRoom, hostOf, isReleased, roomUpdateMessage,
  type ConnectedClient, type JoinRequest, type RoomEntry, type ServerRoom, type ServerRoomMember,
} from "./room.js";

export interface OrchestratorOptions {
  /** How long two or three players wait for others or for Ready before the countdown. Zero skips it. */
  lobbyWaitMs?: number;
  countdownDurationMs?: number;
  /** Wall pacing for tests. Each executed logical step still advances one tick. */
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
  /** Seeds one match's block layout and drops. Tests supply a fixed value. */
  createSeed?: () => number;
}

const MAX_JOIN_REQUESTS = 8;
const ASK_AGAIN_AFTER_MS = 15_000;
const ROOM_CODE_ATTEMPTS = 16;

const isNameTaken = (nickname: string, people: readonly { nickname: string }[]): boolean =>
  people.some(other => nicknameKey(other.nickname) === nicknameKey(nickname));

export class GameOrchestrator {
  private readonly rooms = new Map<string, ServerRoom>();
  private readonly nowMs: () => number;
  private readonly rematchReservationMs: number;
  private readonly seatHoldMs: number;
  private readonly peers: ReturnType<typeof createPeers<ConnectedClient>>;
  private readonly matches: MatchRunner;
  private readonly roomStart: ReturnType<typeof createRoomStart>;
  private readonly roomList: ReturnType<typeof createRoomListPublisher>;
  private readonly lobbyMovement = createLobbyMovement<ServerRoom>(id => this.rooms.get(id));
  private readonly lobbyTimer: ReturnType<typeof setInterval>;

  constructor(transport: WebSocketServer, options: OrchestratorOptions = {}) {
    const createSeed = options.createSeed ?? (() => randomInt(2 ** 32));
    this.nowMs = options.nowMs ?? (() => performance.now());
    this.rematchReservationMs = options.rematchReservationMs ?? 60_000;
    this.seatHoldMs = options.seatHoldMs ?? 30_000;
    this.matches = new MatchRunner({
      nowMs: this.nowMs,
      createSeed,
      pauseTiming: {
        pauseVoteDurationMs: options.pauseVoteDurationMs ?? PAUSE_DEFAULTS.pauseVoteDurationMs,
        pauseRequestCooldownMs: options.pauseRequestCooldownMs ?? PAUSE_DEFAULTS.pauseRequestCooldownMs,
        maxPauseDurationMs: options.maxPauseDurationMs ?? PAUSE_DEFAULTS.maxPauseDurationMs,
        resumeCountdownMs: options.resumeCountdownMs ?? PAUSE_DEFAULTS.resumeCountdownMs,
      },
      rematchReservationMs: this.rematchReservationMs,
      broadcast: (room, message) => this.broadcast(room, message),
      connectedPlayerIds: room => {
        const ids = new Set<string>();
        for (const { roomId, playerId, socket } of this.peers.all()) if (roomId === room.id && playerId && isOpen(socket)) ids.add(playerId);
        return ids;
      },
      ended: room => {
        this.roomList.changed();
        if (!room.players.length) this.deleteRoom(room);
      },
    }, {
      stepIntervalMs: options.stepIntervalMs, publishIntervalTicks: options.publishIntervalTicks,
      workMs: options.workMs, autoSchedule: options.autoScheduleMatches,
    });
    this.roomStart = createRoomStart({
      lobbyWaitMs: options.lobbyWaitMs ?? 60_000,
      countdownDurationMs: options.countdownDurationMs ?? 10_000,
      nowMs: this.nowMs,
      createSeed,
      countdownBegan: room => this.publishRoomUpdate(room),
      countdownEnded: room => this.startMatch(room),
    });
    this.roomList = createRoomListPublisher({ rooms: () => this.rooms.values(), clients: () => this.peers.all() });
    this.peers = createPeers<ConnectedClient>(transport, {
      nowMs: this.nowMs,
      join: socket => ({
        socket, playerId: null, roomId: null, chatAllowance: createChatAllowance(), pauseReplies: new PauseReplies(),
        askingRoomId: null, askAgainAtMs: 0,
      }),
      receive: (client, text, receivedAtMs) => this.receive(client, text, receivedAtMs),
      leave: client => {
        this.withdrawJoinRequest(client);
        this.holdSeat(client);
      },
      closed: this.dispose,
    });
    this.lobbyTimer = setInterval(() => {
      for (const room of this.lobbyMovement.advance(this.nowMs())) this.publishRoomUpdate(room);
    }, LOBBY_STEP_MS);
    this.lobbyTimer.unref();
  }

  private broadcast(room: ServerRoom, message: Record<string, unknown>): void {
    let text: string | undefined;
    for (const client of this.peers.all()) {
      if (client.roomId === room.id && isOpen(client.socket)) {
        text ??= JSON.stringify(message);
        client.socket.send(text);
      }
    }
  }

  private roomOf(client: ConnectedClient): ServerRoom | undefined {
    return client.roomId ? this.rooms.get(client.roomId) : undefined;
  }

  private receive(client: ConnectedClient, text: string, receivedAtMs: number): void {
    const parse = parseCommonMessage(text);
    if (!parse.ok) {
      if (parse.kind === "unsupported_version") sendError(client.socket, null, "UNSUPPORTED_VERSION", "This page is from another version of the game. Refresh it.");
      else sendError(client.socket, null, "INVALID_MESSAGE", "Malformed message envelope.");
      return;
    }
    const msg = parse.message;
    if (isClockPingMessage(msg)) {
      send(client.socket, createClockPongMessage(msg.requestId, receivedAtMs, this.nowMs()));
    } else if (msg.type === "lobby:move") {
      if (isLobbyMove(msg) && client.playerId && client.roomId === msg.roomId) {
        this.lobbyMovement.submit(client.playerId, msg, receivedAtMs);
      }
    } else if (msg.type === "player:join") {
      this.handlePlayerJoin(client, msg);
    } else if (msg.type === "chat:send") {
      sayInRoom({ client, room: this.roomOf(client), msg, nowMs: this.nowMs, broadcast: (room, line) => this.broadcast(room, line) });
    } else if (msg.type === "player:move") {
      this.matches.move(client, this.roomOf(client), msg, receivedAtMs);
    } else if (msg.type === "player:bomb") {
      this.matches.press("bomb", client, this.roomOf(client), msg, receivedAtMs);
    } else if (msg.type === "player:ability") {
      this.matches.press("ability", client, this.roomOf(client), msg, receivedAtMs);
    } else if (isPauseRequestType(msg.type)) {
      this.matches.controlPause(client, this.roomOf(client), msg, receivedAtMs);
    } else if (msg.type === "player:leave") {
      this.handlePlayerLeave(client, msg);
    } else if (msg.type === "player:resume") {
      this.handleResume(client, msg);
    } else if (msg.type === "rooms:watch") {
      this.roomList.watch(client);
    } else if (msg.type === "room:cancel-join") {
      this.withdrawJoinRequest(client, "You took your request back.");
    } else if (msg.type === "room:ready") {
      this.handleReady(client, msg);
    } else if (msg.type.startsWith("room:set-") || msg.type === "room:answer-join") {
      this.handleLobbyControl(client, msg);
    } else if (msg.type === "room:vote-map") {
      this.handleMapVote(client, msg);
    } else if (msg.type === "room:select-character") {
      this.handleSelectCharacter(client, msg);
    }
  }

  /** Whether a lobby message is complete. If not, the sender hears what is wrong with it. */
  private isValid<Message extends CommonMessage>(
    client: ConnectedClient, msg: CommonMessage, check: (msg: CommonMessage) => msg is Message, invalid: string, unnumbered: string,
  ): msg is Message {
    if (check(msg)) return true;
    if (typeof msg.requestId === "string" && msg.requestId) sendResult(client.socket, msg.requestId, rejection("INVALID_REQUEST", invalid));
    else sendError(client.socket, null, "INVALID_REQUEST", unnumbered);
    return false;
  }

  private handleMapVote(client: ConnectedClient, msg: CommonMessage): void {
    if (!this.isValid(client, msg, isMapVoteMessage, "Invalid map vote.", "Map votes require a request ID.")) return;
    const { requestId, payload: { mapId } } = msg;
    const reject = (code: string, message: string) => sendResult(client.socket, requestId, rejection(code, message));
    const room = this.roomOf(client);
    if (!room || !client.playerId || room.id !== msg.roomId) return reject("FORBIDDEN_AUTHORITY", "You are not a member of this lobby.");
    if (room.phase !== "countdown" || !room.mapVote) return reject("INVALID_REQUEST", "Map voting is not open right now.");
    if (!room.mapVote.candidates.includes(mapId)) return reject("INVALID_REQUEST", "Choose one of the three maps up for vote.");
    room.mapVote.votes[client.playerId] = mapId;
    sendResult(client.socket, requestId, { status: "accepted", data: {} });
    this.publishRoomUpdate(room);
  }

  private handleSelectCharacter(client: ConnectedClient, msg: CommonMessage): void {
    if (!this.isValid(client, msg, isCharacterSelectMessage, "Invalid character selection.", "Character selection requires a request ID.")) return;
    const { requestId, payload: { characterId } } = msg;
    const reject = (code: string, message: string) => sendResult(client.socket, requestId, rejection(code, message));
    const room = this.roomOf(client);
    const member = room?.players.find(({ id }) => id === client.playerId);
    if (!room || !member || room.id !== msg.roomId) return reject("FORBIDDEN_AUTHORITY", "You are not a member of this lobby.");
    if (room.phase !== "waiting" && room.phase !== "countdown") return reject("INVALID_REQUEST", "Characters are locked once the match starts.");
    if (room.players.some(other => other !== member && other.characterId === characterId)) return reject("CHARACTER_TAKEN", "That character is already taken.");
    const changed = member.characterId !== characterId;
    if (changed) {
      member.characterId = characterId;
      this.seatBots(room);
    }
    sendResult(client.socket, requestId, { status: "accepted", data: { characterId } });
    if (changed) this.publishRoomUpdate(room);
  }

  private handleLobbyControl(client: ConnectedClient, msg: CommonMessage): void {
    if (!this.isValid(client, msg, isLobbyControlMessage, "Invalid lobby option.", "Lobby options require a request ID.")) return;
    const { requestId } = msg;
    const reject = (code: string, message: string) => sendResult(client.socket, requestId, rejection(code, message));
    const room = this.roomOf(client);
    if (!room || room.id !== msg.roomId || client.playerId !== hostOf(room)?.id) {
      return reject("FORBIDDEN_AUTHORITY", "Only this room's host can change lobby options.");
    }
    const staysOpen = msg.type === "room:set-visibility" || msg.type === "room:answer-join";
    if (room.phase !== "waiting" && !(staysOpen && room.phase === "countdown")) return reject("INVALID_REQUEST", "This lobby option is locked.");
    if (msg.type === "room:answer-join") {
      const request = room.joinRequests.find(({ id }) => id === msg.payload.joinRequestId);
      if (!request) return reject("INVALID_REQUEST", "They are not waiting any more.");
      sendResult(client.socket, requestId, { status: "accepted", data: {} });
      // If the answer closed the host's connection and with it the room, everyone waiting was refused.
      if (!room.joinRequests.includes(request)) return;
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
      this.roomStart.schedule(room);
    } else {
      room.visibility = msg.payload.visibility;
      // Nobody needs the host's word for a public room. Someone can be gone before their turn comes.
      if (room.visibility === "public") for (const request of [...room.joinRequests]) if (room.joinRequests.includes(request)) this.admit(room, request);
    }
    sendResult(client.socket, requestId, { status: "accepted", data: {} });
    this.publishRoomUpdate(room);
  }

  private handlePlayerLeave(client: ConnectedClient, { requestId }: CommonMessage): void {
    const room = this.roomOf(client);
    client.roomId = null;
    if (room && client.playerId) this.leaveRoom(room, client.playerId);
    if (typeof requestId === "string" && requestId) sendResult(client.socket, requestId, { status: "accepted", data: {} });
  }

  private handleReady(client: ConnectedClient, msg: CommonMessage): void {
    if (!this.isValid(client, msg, isReadyMessage, "Invalid ready message.", "Ready needs a request ID.")) return;
    const { requestId } = msg;
    const room = this.roomOf(client);
    const member = room?.players.find(({ id }) => id === client.playerId);
    if (!room || !member || room.id !== msg.roomId) {
      return sendResult(client.socket, requestId, rejection("FORBIDDEN_AUTHORITY", "You are not a member of this lobby."));
    }
    if (room.phase !== "waiting") return sendResult(client.socket, requestId, rejection("INVALID_REQUEST", "The countdown has already started."));
    member.ready = msg.payload.ready;
    sendResult(client.socket, requestId, { status: "accepted", data: {} });
    this.roomStart.schedule(room);
    this.publishRoomUpdate(room);
  }

  /** A refreshed page or a returning network takes its old seat back, whatever the room is doing. */
  private handleResume(client: ConnectedClient, msg: CommonMessage): void {
    if (!isResumeMessage(msg)) {
      sendError(client.socket, typeof msg.requestId === "string" ? msg.requestId : null, "INVALID_REQUEST", "Invalid resume request.");
      return;
    }
    const { requestId, payload: { seatToken } } = msg;
    const holdsSeat = (member: ServerRoomMember) => member.seatToken === seatToken;
    const room = client.roomId ? undefined : [...this.rooms.values()].find(({ players }) => players.some(holdsSeat));
    const member = room?.players.find(holdsSeat);
    if (!room || !member) {
      sendResult(client.socket, requestId, rejection("SEAT_GONE", "That game is over, or your seat was given away."));
      return;
    }
    for (const other of this.peers.all()) {
      if (other.roomId !== room.id || other.playerId !== member.id) continue;
      other.roomId = null;
      other.playerId = null; // The identity moves with the seat. The old tab gets a new one if it joins again.
      send(other.socket, createSeatMoved());
    }
    clearTimeout(member.awayTimer);
    member.awayTimer = undefined;
    member.away = false;
    client.playerId = member.id;
    client.roomId = room.id;
    sendResult(client.socket, requestId, { status: "accepted", data: { ...this.seatData(room, member), phase: room.phase } });
    for (const line of room.chatLog) send(client.socket, line);
    if (room.activeMatch) this.matches.welcomeBack(room, member.id, client.socket);
    else if (room.finale) for (const message of room.finale) send(client.socket, message);
    else {
      this.lobbyMovement.restart(room.id, member.id);
      this.publishRoomUpdate(room);
    }
  }

  private handlePlayerJoin(client: ConnectedClient, msg: CommonMessage): void {
    const { requestId, payload } = msg;
    if (typeof requestId !== "string" || !requestId) {
      sendError(client.socket, null, "INVALID_REQUEST", "Missing requestId on player:join.");
      return;
    }
    const reject = (code: string, message: string) => sendResult(client.socket, requestId, rejection(code, message));

    const mode = payload.mode;
    if (mode !== "quick_play" && mode !== "create_lobby" && mode !== "code" && mode !== "room" && mode !== "rematch") {
      return reject("INVALID_REQUEST", "Choose Quick play, Create lobby, a lobby, Join by code, or Rematch.");
    }
    const validatedNickname = validateNickname(typeof payload.nickname === "string" ? payload.nickname : "");
    if (!validatedNickname.ok) return reject("INVALID_NICKNAME", validatedNickname.message);
    const characterId = isCharacterId(payload.characterId) ? payload.characterId : undefined;
    let entry: RoomEntry = { nickname: validatedNickname.nickname, characterId };

    const currentRoom = this.roomOf(client);
    if (currentRoom?.phase === "playing") return reject("MATCH_ALREADY_STARTED", "Leave the current match before joining another room.");
    if (client.askingRoomId) return reject("JOIN_PENDING", "Wait for the host's answer, or cancel your request first.");

    let room: ServerRoom | undefined;
    if (mode === "rematch" || currentRoom?.phase === "results") {
      const { rematch } = currentRoom ?? {};
      const keptName = rematch?.kept.get(client.playerId ?? "");
      if (!currentRoom || !rematch || !keptName) return reject("REMATCH_UNAVAILABLE", "No completed match to rematch.");
      room = this.rooms.get(rematch.roomId ?? "");
      // People keep their name from match to match, unless they come so late that somebody else has it.
      if (!room || !isNameTaken(keptName, room.players)) entry = { nickname: keptName, characterId };
      if (room && (room.phase === "playing" || room.phase === "results")) return reject("REMATCH_ALREADY_STARTED", "The rematch has already started.");
      if (!room) {
        const { visibility, mapId, mapSize, gameMode, botCount, botDifficulty } = currentRoom;
        room = this.openRoom({ visibility, mapId, mapSize, gameMode, botCount, botDifficulty, rematch });
        if (room) rematch.roomId = room.id;
      }
    } else if (mode === "code") {
      const code = typeof payload.code === "string" ? normalizeRoomCode(payload.code) : "";
      if (!isRoomCode(code)) return reject("INVALID_CODE", "Enter six letters, excluding I and O.");
      room = this.roomWithCode(code);
      if (!room) return reject("ROOM_NOT_FOUND", "No active room found with code " + code);
    } else if (mode === "room") {
      room = this.rooms.get(typeof payload.roomId === "string" ? payload.roomId : "");
      if (!room) return reject("ROOM_NOT_FOUND", "That lobby has closed.");
    } else if (mode === "quick_play") {
      // The oldest public room with space, respecting places kept for a rematch.
      room = [...this.rooms.values()].find(candidate => candidate.visibility === "public" &&
        (candidate.phase === "waiting" || candidate.phase === "countdown") &&
        candidate.players.length + this.keptNames(candidate).length < MAX_PLAYERS) ?? this.openRoom({ visibility: "public" });
    } else room = this.openRoom({ visibility: "private" });
    if (!room) return reject("CODE_ALLOCATION_FAILED", "Could not allocate a lobby code. Try again.");
    const problem = this.admissionProblem(room, entry, client);
    if (problem) return reject(problem.code, problem.message);

    // The list shows private rooms without their code, so their host decides. A rematch room is open to its players.
    if (mode === "room" && room.visibility === "private" && currentRoom?.phase !== "results") {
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
    const keptNames = room.rematch?.kept.has(client.playerId ?? "") ? [] : this.keptNames(room);
    if (room.players.length + keptNames.length >= MAX_PLAYERS) {
      return { code: "ROOM_RESERVED", message: "Room is currently reserved for rematch participants." };
    }
    if (isNameTaken(nickname, [...room.players, ...keptNames.map(nickname => ({ nickname }))])) {
      return { code: "NICKNAME_TAKEN", message: "Nickname already taken in this room." };
    }
    return null;
  }

  /** The people of the finished match who may still come to this room. Each has a place and a name here. */
  private keptNames({ rematch, players }: ServerRoom): string[] {
    if (!rematch || this.nowMs() >= rematch.keptUntilMs) return [];
    return [...rematch.kept].filter(([id]) => !players.some(player => player.id === id)).map(([, nickname]) => nickname);
  }

  private takeSeat(client: ConnectedClient, room: ServerRoom, { nickname, characterId: preferred }: RoomEntry, requestId: string): void {
    // Walking into another room gives up the old seat.
    const previousRoom = this.roomOf(client);
    client.roomId = null;
    if (previousRoom && client.playerId) this.leaveRoom(previousRoom, client.playerId);

    const isFree = (id: string) => !room.players.some(({ characterId }) => characterId === id);
    const characterId = (preferred && isFree(preferred) ? preferred : undefined) ?? CHARACTER_IDS.find(isFree) ?? CHARACTER_IDS[0];
    const member: ServerRoomMember = {
      id: client.playerId ?? randomUUID(), nickname, characterId, seatToken: randomUUID(), ready: false, away: false,
    };
    client.playerId = member.id;
    client.roomId = room.id;
    room.players.push(member);
    this.seatBots(room);
    room.revision++;
    sendResult(client.socket, requestId, { status: "accepted", data: this.seatData(room, member) });
    for (const line of room.chatLog) send(client.socket, line);
    this.roomStart.schedule(room);
    this.publishRoomUpdate(room);
  }

  private seatData(room: ServerRoom, { id, nickname, characterId, seatToken }: ServerRoomMember): Record<string, unknown> {
    return { playerId: id, roomId: room.id, roomCode: room.code, nickname, characterId, seatToken };
  }

  private admit(room: ServerRoom, request: JoinRequest): void {
    if (this.roomOf(request.client)?.phase === "playing") {
      return this.refuse(room, request, "MATCH_ALREADY_STARTED", "Your own match started while you waited.");
    }
    const problem = this.admissionProblem(room, request, request.client);
    if (problem) return this.refuse(room, request, problem.code, problem.message);
    this.endJoinRequest(room, request);
    this.takeSeat(request.client, room, request, request.requestId);
  }

  private refuse(room: ServerRoom, request: JoinRequest, code: string, message: string): void {
    this.endJoinRequest(room, request);
    sendResult(request.client.socket, request.requestId, rejection(code, message));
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

  private roomWithCode(code: string): ServerRoom | undefined {
    return [...this.rooms.values()].find(room => room.code === code);
  }

  private openRoom(settings: Partial<ServerRoom>): ServerRoom | undefined {
    for (let attempt = 0; attempt < ROOM_CODE_ATTEMPTS; attempt++) {
      const code = generateRoomCode();
      if (this.roomWithCode(code)) continue;
      const room = createRoom(code, settings);
      this.rooms.set(room.id, room);
      return room;
    }
    return undefined;
  }

  private publishRoomUpdate(room: ServerRoom): void {
    const now = this.nowMs();
    this.lobbyMovement.sync(room, now);
    this.roomList.changed();
    room.revision++;
    this.broadcast(room, roomUpdateMessage(room, now));
  }

  private startMatch(room: ServerRoom): void {
    if (room.mapVote) room.mapId = resolveMapVoteWinner(room.mapVote, room.mapId);
    this.roomStart.cancel(room);
    for (const request of room.joinRequests) this.refuse(room, request, "MATCH_ALREADY_STARTED", "The match has started.");
    room.phase = "playing";
    this.lobbyMovement.forget(room.id);
    this.matches.start(room);
    this.roomList.changed();
  }

  private deleteRoom(room: ServerRoom): void {
    this.matches.stop(room);
    this.roomStart.cancel(room);
    for (const member of room.players) clearTimeout(member.awayTimer);
    this.rooms.delete(room.id);
    for (const request of room.joinRequests) this.refuse(room, request, "ROOM_NOT_FOUND", "That lobby has closed.");
    this.lobbyMovement.forget(room.id);
    this.roomList.changed();
  }

  /** A closed connection keeps its seat for a while, so a refresh or a network gap costs nothing. */
  private holdSeat(client: ConnectedClient): void {
    const room = this.roomOf(client);
    const member = room?.players.find(({ id }) => id === client.playerId);
    client.roomId = null;
    if (!room || !member) return;
    if (this.seatHoldMs <= 0) return this.leaveRoom(room, member.id);
    member.away = true;
    member.awayTimer = setTimeout(() => this.releaseSeat(room, member), this.seatHoldMs);
    if (room.activeMatch) this.matches.connectionLost(room, member.id);
    else {
      this.roomStart.schedule(room);
      this.publishRoomUpdate(room);
    }
  }

  private releaseSeat(room: ServerRoom, member: ServerRoomMember): void {
    if (!room.match) return this.leaveRoom(room, member.id);
    // The match does not wait, but its owner may still return to this seat until it ends.
    member.awayTimer = undefined;
    this.matches.standIn(room, member.id);
    if (room.players.every(isReleased)) this.deleteRoom(room);
  }

  /** The others keep their room or match. In a match a bot takes over the character. */
  private leaveRoom(room: ServerRoom, playerId: string): void {
    const member = room.players.find(({ id }) => id === playerId);
    if (!member) return;
    clearTimeout(member.awayTimer);
    room.players = room.players.filter(other => other !== member);
    room.rematch?.kept.delete(playerId);
    if (room.players.every(isReleased)) return this.deleteRoom(room);
    if (room.activeMatch) {
      this.matches.standIn(room, playerId);
      room.bots.push({ id: playerId, nickname: member.nickname, characterId: member.characterId });
      this.matches.connectionLost(room, playerId);
      return;
    }
    if (room.mapVote) delete room.mapVote.votes[playerId];
    this.seatBots(room);
    if (room.phase !== "results" && room.players.length + (room.phase === "countdown" ? room.bots.length : 0) < 2) {
      this.roomStart.cancel(room);
      room.phase = "waiting";
      for (const other of room.players) other.ready = false;
    }
    this.roomStart.schedule(room);
    this.publishRoomUpdate(room);
  }

  // For tests and the measuring scripts: what the server holds, and match steps on demand.
  public getRooms(): ReadonlyMap<string, ServerRoom> {
    return this.rooms;
  }

  public getMatchTiming() {
    return { ...this.matches.statistics(), rooms: this.rooms.size };
  }

  public runMatchTimingPass(): void {
    this.matches.runPass();
  }

  public dispose = (): void => {
    this.peers.dispose();
    clearInterval(this.lobbyTimer);
    this.lobbyMovement.dispose();
    this.matches.dispose();
    for (const room of this.rooms.values()) this.deleteRoom(room);
    this.roomList.dispose();
  };
}

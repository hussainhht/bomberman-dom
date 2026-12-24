import type { Player, Room } from "../shared/types.js";
import {
  DEFAULT_MAP_ID,
  DEFAULT_MAP_SIZE,
  MAX_PLAYERS,
  isMapId,
  isMapSize,
  isRoomVisibility,
} from "../shared/constants.js";
import type {
  LobbyControlMessage,
  LobbyControlCode,
} from "../shared/protocol/lobby-controls.js";
import type { MapVoteMessage } from "../shared/protocol/map-vote.js";
import { createMapVote, resolveMapVoteWinner } from "../shared/map-vote.js";
import { nicknameKey, validateNickname } from "../shared/nickname.js";
import { isRoomCode, normalizeRoomCode } from "../shared/room-code.js";
import type { ErrorCode } from "../shared/protocol/room.js";
import { generateRoomCode } from "./room-codes.js";
import { CHAT_HISTORY_LIMIT } from "../shared/chat.js";
import { isGameMode } from "../shared/game-mode.js";
import { copyChatEntry, type ChatEntry } from "../shared/protocol/chat.js";

const RESULTS_LIFETIME_MS = 60_000;
const WAIT_MS = 20_000;
const COUNTDOWN_MS = 10_000;

export class AdmissionError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

type CreationOptions = {
  visibility?: Room["visibility"];
  candidate?: () => string;
  excludedCode?: string;
};

type Rematch = {
  sourceRoomId: string;
  sourceCode: string;
  visibility: Room["visibility"];
  mapId: Room["mapId"];
  mapSize: Room["mapSize"];
  deadlineMs: number;
  reservationsExpired: boolean;
  // Accepted server roster entries, never nickname text supplied by a returnee.
  // After the deadline these only identify late eligible returns, not claims.
  pendingPlayers: Map<string, Player>;
  destinationId: string | undefined;
};
type RoomState = {
  room: Room;
  chat: { nextMessage: number; messages: ChatEntry[] };
  finished?: Rematch;
  rematch?: Rematch;
};

// Membership and the room-owned reservation are the only nickname owners.
// Lifecycle metadata stays server-only and never changes the wire Room shape.
const rooms = new Map<string, RoomState>();
const roomCodes = new Map<string, string>();
const expiryListeners = new Set<(room: Room) => void>();
export function subscribeRoomExpiry(listener: (room: Room) => void): () => void {
  expiryListeners.add(listener);
  return () => { expiryListeners.delete(listener); };
}

export function createRoom(id: string, options: CreationOptions = {}): Room {
  if (rooms.has(id)) {
    throw new Error("Room already exists");
  }

  let code: string | undefined;
  for (let attempt = 0; attempt < 16; attempt++) {
    const candidate = (options.candidate ?? generateRoomCode)();
    if (!isRoomCode(candidate))
      throw new AdmissionError(
        "ROOM_CREATION_FAILED",
        "Unable to create a lobby. Please try again.",
      );
    if (!roomCodes.has(candidate) && candidate !== options.excludedCode) {
      code = candidate;
      break;
    }
  }
  if (!code)
    throw new AdmissionError(
      "ROOM_CREATION_FAILED",
      "Unable to allocate a lobby code. Please try again.",
    );
  const room: Room = {
    id,
    code,
    visibility: options.visibility ?? "public",
    mapId: DEFAULT_MAP_ID,
    mapSize: DEFAULT_MAP_SIZE,
    hostPlayerId: null,
    deadlineMs: null,
    players: [],
    phase: "waiting",
  };

  rooms.set(id, { room, chat: { nextMessage: 1, messages: [] } });
  roomCodes.set(code, id);

  return room;
}

export function getRoomByCode(code: string): Room | undefined {
  const id = roomCodes.get(code);
  return id ? getRoom(id) : undefined;
}

export function getRoom(id: string): Room | undefined {
  return rooms.get(id)?.room;
}

export function getChatHistory(roomId: string): ChatEntry[] {
  return rooms.get(roomId)?.chat.messages.map(copyChatEntry) ?? [];
}

// The synchronous transport validates membership/text and spends an allowance
// first. Message allocation and history insertion commit together, without effects.
export function chatIdAvailable(roomId: string): boolean {
  return Number.isSafeInteger(rooms.get(roomId)?.chat.nextMessage);
}
export function appendChat(roomId: string, player: Player, text: string, serverTimeMs: number): ChatEntry {
  const chat = rooms.get(roomId)!.chat;
  if (!Number.isSafeInteger(chat.nextMessage)) throw new Error("Chat ID exhausted");
  const entry = { messageId: `chat_${chat.nextMessage++}`, playerId: player.id, nickname: player.nickname, text, serverTimeMs };
  if (chat.messages.length === CHAT_HISTORY_LIMIT) chat.messages.shift();
  chat.messages.push(entry);
  return copyChatEntry(entry);
}

export function getRoomByPlayer(playerId: string): Room | undefined {
  for (const { room } of rooms.values()) {
    if (room.players.some((player) => player.id === playerId)) return room;
  }
  return undefined;
}

export class LobbyControlError extends Error {
  constructor(
    readonly code: LobbyControlCode,
    message: string,
  ) {
    super(message);
  }
}

// The transport applies/broadcasts due deadlines before this synchronous commit.
// Check the deadline too, so a stale phase can never authorize a late request.
export function updateLobbyControl(
  playerId: string,
  message: LobbyControlMessage,
  nowMs: number,
): Room {
  const room = getRoom(message.roomId);
  if (!room || !room.players.some((player) => player.id === playerId))
    throw new LobbyControlError(
      "FORBIDDEN_AUTHORITY",
      "You are not a member of this lobby.",
    );
  if (room.hostPlayerId !== playerId)
    throw new LobbyControlError(
      "FORBIDDEN_AUTHORITY",
      "Only the current Host can change lobby options.",
    );
  if (
    message.type === "room:set-map"
      ? !isMapId(message.payload.mapId)
      : message.type === "room:set-map-size"
        ? !isMapSize(message.payload.mapSize)
        : message.type === "room:set-mode"
          ? !isGameMode(message.payload.gameMode)
          // The historical preview has no bots and nobody asks to join.
          : message.type !== "room:set-visibility" || !isRoomVisibility(message.payload.visibility)
  )
    throw new LobbyControlError(
      "INVALID_REQUEST",
      "Choose a valid lobby option.",
    );
  if (!accepting(room, nowMs))
    throw new LobbyControlError(
      "INVALID_REQUEST",
      "Lobby options are closed for this match.",
    );
  if (message.type !== "room:set-visibility") {
    if (
      room.phase !== "waiting" ||
      (room.deadlineMs !== null && nowMs >= room.deadlineMs)
    )
      throw new LobbyControlError(
        "INVALID_REQUEST",
        message.type === "room:set-map"
          ? "Destination is locked when the countdown begins."
          : message.type === "room:set-mode" ? "The mode is locked when the countdown begins."
          : "Map size is locked when the countdown begins.",
      );
    if (message.type === "room:set-map") room.mapId = message.payload.mapId;
    else if (message.type === "room:set-mode") room.gameMode = message.payload.gameMode;
    else if (message.type === "room:set-map-size") room.mapSize = message.payload.mapSize;
  } else room.visibility = message.payload.visibility;
  return room;
}

export function voteRoomMap(
  playerId: string,
  message: MapVoteMessage,
  nowMs: number,
): Room {
  const room = getRoom(message.roomId);
  if (!room || !room.players.some((player) => player.id === playerId))
    throw new LobbyControlError(
      "FORBIDDEN_AUTHORITY",
      "You are not a member of this lobby.",
    );
  if (
    room.phase !== "countdown" ||
    !room.mapVote ||
    (room.deadlineMs !== null && nowMs >= room.deadlineMs)
  )
    throw new LobbyControlError(
      "INVALID_REQUEST",
      "Map voting is not open right now.",
    );
  if (!room.mapVote.candidates.includes(message.payload.mapId))
    throw new LobbyControlError(
      "INVALID_REQUEST",
      "Choose one of the three maps up for vote.",
    );
  room.mapVote.votes[playerId] = message.payload.mapId;
  return room;
}

function roomVoteSeed(room: Room, nowMs: number): number {
  let hash = (Math.floor(nowMs) ^ (room.players.length * 2654435761)) >>> 0;
  for (let i = 0; i < room.id.length; i++) {
    hash = Math.imul(hash ^ room.id.charCodeAt(i), 16777619) >>> 0;
  }
  return hash;
}

// Map insertion order is server-owned creation order, independent of UUID text.
export function findAvailableRoom(nowMs = 0): Room | undefined {
  applyRoomDeadlines(nowMs);
  for (const state of rooms.values()) {
    const { room } = state;
    if (
      room.visibility === "public" &&
      accepting(room, nowMs) &&
      room.players.length + reservedPlayers(state, nowMs).length < MAX_PLAYERS
    )
      return room;
  }
  return undefined;
}

function accepting(room: Room, nowMs: number): boolean {
  return (
    room.phase === "waiting" ||
    (room.phase === "countdown" &&
      room.deadlineMs !== null &&
      nowMs < room.deadlineMs)
  );
}

function membershipChanged(room: Room, nowMs: number): void {
  room.hostPlayerId = room.players[0]?.id ?? null;
  if (room.phase !== "waiting" && room.phase !== "countdown") return;
  if (room.players.length < 2) {
    room.phase = "waiting";
    room.deadlineMs = null;
    delete room.mapVote;
  } else if (room.phase === "waiting") {
    if (room.players.length === MAX_PLAYERS) {
      room.phase = "countdown";
      room.deadlineMs = nowMs + COUNTDOWN_MS;
      room.mapVote = createMapVote(roomVoteSeed(room, nowMs), room.deadlineMs);
    } else if (room.deadlineMs === null) room.deadlineMs = nowMs + WAIT_MS;
  }
}

export function deleteEmptyRoom(roomId: string): void {
  const room = getRoom(roomId);
  if (room && room.phase !== "playing" && room.players.length === 0)
    deleteRoom(roomId);
}

function reservedPlayers(state: RoomState, nowMs: number): Player[] {
  const rematch = state.rematch;
  return rematch && !rematch.reservationsExpired && nowMs < rematch.deadlineMs
    ? [...rematch.pendingPlayers.values()]
    : [];
}

function checkAdmission(state: RoomState, player: Player, nowMs: number): void {
  const { room } = state;
  if (!accepting(room, nowMs))
    throw new AdmissionError(
      "ROOM_CLOSED",
      "Room is not accepting players: the match has started or finished.",
    );
  const reservations = reservedPlayers(state, nowMs);
  const key = nicknameKey(player.nickname);
  if (
    [...room.players, ...reservations].some(
      (owner) => owner.id !== player.id && nicknameKey(owner.nickname) === key,
    )
  )
    throw new AdmissionError(
      "NICKNAME_TAKEN",
      "That nickname is already in use. Choose another.",
    );

  if (
    room.players.length +
      reservations.filter((p) => p.id !== player.id).length >=
    MAX_PLAYERS
  )
    throw new AdmissionError(
      room.players.length < MAX_PLAYERS ? "ROOM_RESERVED" : "ROOM_FULL",
      room.players.length < MAX_PLAYERS
        ? "Room is full: remaining seats are reserved for returning players."
        : "Room is full",
    );
}

export function addPlayer(roomId: string, player: Player, nowMs = 0): Room {
  const name = validateNickname(player.nickname);
  if (!name.ok) throw new AdmissionError("INVALID_NICKNAME", name.message);
  applyRoomDeadlines(nowMs);
  const state = rooms.get(roomId);
  if (!state) throw new Error("Room not found");
  if (getRoomByPlayer(player.id)) {
    throw new Error("Player already exists");
  }
  const accepted = { id: player.id, nickname: name.nickname };
  checkAdmission(state, accepted, nowMs);
  state.room.players.push(accepted);
  membershipChanged(state.room, nowMs);
  // An ordinary fresh admission abandons any old pending return, even after
  // results expiry. The rematch operation below preserves the accepted name.
  releaseReturnEligibility(player.id);
  return state.room;
}

export function removePlayer(
  roomId: string,
  playerId: string,
  nowMs = 0,
): Room {
  applyRoomDeadlines(nowMs);
  const room = getRoom(roomId);

  if (!room) {
    throw new Error("Room not found");
  }

  if (room.players.some((player) => player.id === playerId)) {
    room.players = room.players.filter((player) => player.id !== playerId);
    if (room.mapVote) delete room.mapVote.votes[playerId];
    membershipChanged(room, nowMs);
    releaseReturnEligibility(playerId);
  }

  return room;
}

function releaseReturnEligibility(playerId: string): void {
  for (const state of rooms.values()) {
    state.finished?.pendingPlayers.delete(playerId);
    state.rematch?.pendingPlayers.delete(playerId);
  }
}

// Leave/close must release pending eligibility even after results membership
// has expired. Callers supply the authenticated connection identity.
export function departPlayer(playerId: string, nowMs = 0): Room | undefined {
  applyRoomDeadlines(nowMs);
  const room = getRoomByPlayer(playerId);
  releaseReturnEligibility(playerId);
  if (!room) return undefined;
  removePlayer(room.id, playerId, nowMs);
  deleteEmptyRoom(room.id);
  return room;
}

function dropRoom(roomId: string): void {
  const state = rooms.get(roomId);
  if (!state) return;
  if (state.rematch) state.rematch.destinationId = undefined;
  state.room.players = [];
  state.room.hostPlayerId = null;
  state.room.deadlineMs = null;
  delete state.room.lobby;
  delete state.room.mapVote;
  roomCodes.delete(state.room.code);
  rooms.delete(roomId);
}

// Explicit deletion cancels unused reservations. Expiry below preserves only
// the bounded late-return reference owned by a still-existing destination.
export function deleteRoom(roomId: string): void {
  const state = rooms.get(roomId);
  if (!state) return;
  state.finished?.pendingPlayers.clear();
  dropRoom(roomId);
}

export function nextRoomDeadlineMs(): number {
  let next = Infinity;
  for (const state of rooms.values()) {
    if (state.room.deadlineMs !== null) next = Math.min(next, state.room.deadlineMs);
    if (state.finished) next = Math.min(next, state.finished.deadlineMs);
    if (state.rematch && !state.rematch.reservationsExpired) next = Math.min(next, state.rematch.deadlineMs);
  }
  return next;
}

export function rematchSourceForPlayer(playerId: string): string | undefined {
  const current = getRoomByPlayer(playerId);
  const currentState = current ? rooms.get(current.id) : undefined;
  if (currentState?.rematch && current?.phase !== "finished") return currentState.rematch.sourceRoomId;
  for (const state of rooms.values()) {
    const rematch = state.finished ?? state.rematch;
    if (rematch?.pendingPlayers.has(playerId)) return rematch.sourceRoomId;
  }
  return undefined;
}

export function applyRoomDeadlines(nowMs: number, onExpired?: (room: Room) => void): Room[] {
  const changed: Room[] = [];
  for (const [roomId, state] of rooms) {
    const { room } = state;
    const phase = room.phase;
    if (
      (room.phase === "waiting" || room.phase === "countdown") &&
      room.deadlineMs !== null &&
      nowMs >= room.deadlineMs
    ) {
      if (room.players.length < 2) membershipChanged(room, nowMs);
      else {
        if (room.phase === "waiting") {
          room.phase = "countdown";
          // A delayed maintenance callback must not extend either deadline.
          room.deadlineMs += COUNTDOWN_MS;
          room.mapVote = createMapVote(roomVoteSeed(room, nowMs), room.deadlineMs);
        }
        if (nowMs >= room.deadlineMs!) {
          if (room.mapVote) {
            room.mapId = resolveMapVoteWinner(room.mapVote, room.mapId);
            delete room.mapVote;
          }
          room.phase = "playing";
          room.deadlineMs = null;
          delete room.lobby;
        }
      }
    }
    if (room.phase !== phase) changed.push(room);
    for (const rematch of [state.finished, state.rematch]) {
      if (rematch && nowMs >= rematch.deadlineMs)
        rematch.reservationsExpired = true;
    }
    if (state.finished && nowMs >= state.finished.deadlineMs) {
      const expired = structuredClone(room);
      dropRoom(roomId);
      onExpired?.(expired);
      for (const listener of expiryListeners) listener(expired);
    }
  }
  return changed;
}

// Called by the authoritative outcome boundary, with supplied monotonic time.
// Eliminated players still on the roster remain eligible; departures do not.
export function finishRoom(roomId: string, nowMs: number): Room {
  applyRoomDeadlines(nowMs);
  const state = rooms.get(roomId);
  if (!state) throw new Error("Room not found");
  if (state.finished) return state.room; // Repeated completion never extends it.
  if (state.room.phase !== "playing") throw new Error("Room is not playing");
  state.room.phase = "finished";
  state.room.deadlineMs = null;
  delete state.room.lobby;
  state.finished = {
    sourceRoomId: roomId,
    sourceCode: state.room.code,
    visibility: state.room.visibility,
    mapId: state.room.mapId,
    mapSize: state.room.mapSize,
    deadlineMs: nowMs + RESULTS_LIFETIME_MS,
    reservationsExpired: false,
    pendingPlayers: new Map(state.room.players.map((p) => [p.id, { ...p }])),
    destinationId: undefined,
  };
  deleteEmptyRoom(roomId);
  return state.room;
}

// No client-selected destination or nickname. Resolve the pending return from
// authoritative rooms, validate first, then commit both memberships together.
// The transport supplies identity and generated IDs outside these operations.
export function joinRematch(
  playerId: string,
  nowMs: number,
  allocateRoomId: () => string,
  options: CreationOptions = {},
): Room {
  applyRoomDeadlines(nowMs);
  const current = getRoomByPlayer(playerId);
  if (current && rooms.get(current.id)?.rematch && current.phase !== "finished")
    return current;

  let rematch: Rematch | undefined;
  for (const state of rooms.values()) {
    const candidate = state.finished ?? state.rematch;
    if (candidate?.pendingPlayers.has(playerId)) {
      rematch = candidate;
      break;
    }
  }
  const player = rematch?.pendingPlayers.get(playerId);
  if (!rematch || !player)
    throw new Error("Player is not eligible for rematch");
  if (current && current.id !== rematch.sourceRoomId)
    throw new Error("Player already exists");

  let destination = rematch.destinationId
    ? rooms.get(rematch.destinationId)
    : undefined;
  const created = !destination;
  if (!destination) {
    // Allocation failure/collision changes no membership or existing claims.
    const room = createRoom(allocateRoomId(), {
      ...options,
      visibility: rematch.visibility,
      excludedCode: rematch.sourceCode,
    });
    destination = rooms.get(room.id)!;
    room.mapId = rematch.mapId;
    room.mapSize = rematch.mapSize;
    destination.rematch = rematch;
    rematch.destinationId = room.id;
  }
  try {
    checkAdmission(destination, player, nowMs);
  } catch (error) {
    if (created) dropRoom(destination.room.id);
    throw error;
  }
  if (current)
    current.players = current.players.filter((p) => p.id !== playerId);
  if (current) membershipChanged(current, nowMs);
  destination.room.players.push({ ...player });
  membershipChanged(destination.room, nowMs);
  rematch.pendingPlayers.delete(playerId);
  if (current) deleteEmptyRoom(current.id);
  return destination.room;
}

export type LobbyEntry =
  | { kind: "quick" | "private" }
  | { kind: "code"; code: string };

// One synchronous selection/validation/commit boundary. No socket effects or
// await; each later request sees the previous request's completed membership.
export function admitLobby(
  player: Player,
  entry: LobbyEntry,
  nowMs: number,
  allocateRoomId: () => string,
  options: CreationOptions = {},
): { room: Room; added: boolean } {
  const name = validateNickname(player.nickname);
  if (!name.ok) throw new AdmissionError("INVALID_NICKNAME", name.message);
  const code =
    entry.kind === "code" ? normalizeRoomCode(entry.code) : undefined;
  if (code !== undefined && !isRoomCode(code))
    throw new AdmissionError(
      "INVALID_ROOM_CODE",
      "Enter six letters A–Z, excluding I and O, with no spaces or digits.",
    );
  applyRoomDeadlines(nowMs);
  const current = getRoomByPlayer(player.id);
  if (current) {
    if (code !== undefined && code !== current.code)
      throw new AdmissionError(
        "ALREADY_JOINED",
        "Leave your current lobby before joining another code.",
      );
    return { room: current, added: false };
  }
  let room =
    code !== undefined
      ? getRoomByCode(code)
      : entry.kind === "quick"
        ? findAvailableRoom(nowMs)
        : undefined;
  if (code !== undefined && !room)
    throw new AdmissionError(
      "ROOM_NOT_FOUND",
      "That lobby code is unknown or expired. Check the code and try again.",
    );
  const created = !room;
  if (!room)
    room = createRoom(allocateRoomId(), {
      ...options,
      visibility: entry.kind === "private" ? "private" : "public",
    });
  try {
    addPlayer(room.id, { id: player.id, nickname: name.nickname }, nowMs);
  } catch (error) {
    if (created) deleteRoom(room.id);
    throw error;
  }
  return { room, added: true };
}

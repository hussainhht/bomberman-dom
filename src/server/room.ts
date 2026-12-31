import type { WebSocket } from "ws";
import { randomUUID } from "node:crypto";
import type { MatchState } from "../game/match.js";
import { DEFAULT_BOT_DIFFICULTY, type BotCount, type BotDifficulty } from "../shared/bots.js";
import {
  CHARACTER_IDS, DEFAULT_MAP_ID, DEFAULT_MAP_SIZE, MAX_PLAYERS, type CharacterId, type MapId, type MapSize,
} from "../shared/constants.js";
import type { GameMode } from "../shared/game-mode.js";
import { cloneMapVote, type MapVoteState } from "../shared/map-vote.js";
import type { LobbyPositions } from "../shared/protocol/lobby-movement.js";
import type { JoinRequestSummary } from "../shared/protocol/rooms.js";
import type { ChatAllowance } from "./chat.js";
import type { ActiveMatch } from "./match-runner.js";
import type { PauseReplies } from "./pause-replies.js";

/** What one connection means to the game. Names and characters belong to the seat, not to the connection. */
export interface ConnectedClient {
  readonly socket: WebSocket;
  playerId: string | null;
  roomId: string | null;
  readonly chatAllowance: ChatAllowance;
  readonly pauseReplies: PauseReplies;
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

export type RoomEntry = { nickname: string; characterId: CharacterId | undefined };
export type JoinRequest = RoomEntry & { id: string; client: ConnectedClient; requestId: string };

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
  /** Written by the lobby movement (lobby-movement.ts). */
  lobby?: LobbyPositions;
  // Written by the start timers (room-start.ts).
  mapVote?: MapVoteState | undefined;
  waitTimer?: NodeJS.Timeout | undefined;
  waitEndsAtMs?: number | undefined;
  countdownTimer?: NodeJS.Timeout | undefined;
  countdownEndsAtMs?: number | undefined;
  // Written by the match runner (match-runner.ts).
  match?: MatchState | undefined;
  activeMatch?: ActiveMatch | undefined;
  matchSeq: number;
  /** Shows the finished match to someone who returns to the results. */
  finale?: Record<string, unknown>[] | undefined;
  chatCounter: number;
  /** Recent messages, for someone who returns to their seat. */
  chatLog: Record<string, unknown>[];
  rematch?: Rematch | undefined;
}

/** One record for a finished match, shared by the room with its results and the room of its rematch. */
export type Rematch = {
  /** Who may still come over, and the name nobody else can take there meanwhile. */
  readonly kept: Map<string, string>;
  readonly keptUntilMs: number;
  roomId?: string;
};

export function createRoom(code: string, settings: Partial<ServerRoom>): ServerRoom {
  return {
    id: `room_${randomUUID()}`, code, visibility: "public",
    mapId: DEFAULT_MAP_ID, mapSize: DEFAULT_MAP_SIZE, gameMode: null,
    phase: "waiting", revision: 0,
    players: [], botCount: 0, botDifficulty: DEFAULT_BOT_DIFFICULTY, bots: [],
    joinRequests: [], joinRequestCounter: 0,
    matchSeq: 0, chatCounter: 0, chatLog: [],
    ...settings,
  };
}

export const hostOf = (room: ServerRoom): ServerRoomMember | undefined => room.players.find(member => !member.away) ?? room.players[0];

/** The seat timer ran out during a match: the bot keeps the character, unless the person still comes back. */
export const isReleased = (member: ServerRoomMember): boolean => member.away && member.awayTimer === undefined;

/** Everything a client needs to show this room as it is now. */
export function roomUpdateMessage(room: ServerRoom, nowMs: number): Record<string, unknown> {
  const players: Record<string, { nickname: string; characterId: string; bot?: true; ready?: true; away?: true }> = {};
  for (const { id, nickname, characterId, ready, away } of room.players) {
    players[id] = { nickname, characterId, ...(ready ? { ready: true } : {}), ...(away ? { away: true } : {}) };
  }
  for (const { id, nickname, characterId } of room.bots) players[id] = { nickname, characterId, bot: true };
  return {
    protocolVersion: 1,
    type: "room:update",
    roomId: room.id,
    revision: room.revision,
    serverTimeMs: nowMs,
    payload: {
      roomCode: room.code,
      hostPlayerId: hostOf(room)?.id ?? null,
      phase: room.phase,
      players,
      playerCount: room.players.length + room.bots.length,
      maxPlayers: MAX_PLAYERS,
      waitEndsAtMs: room.waitEndsAtMs ?? null,
      countdownEndsAtMs: room.countdownEndsAtMs ?? null,
      visibility: room.visibility,
      mapId: room.mapId,
      mapSize: room.mapSize,
      gameMode: room.gameMode,
      botCount: room.botCount,
      botDifficulty: room.botDifficulty,
      ...(room.joinRequests.length ? {
        joinRequests: room.joinRequests.map(({ id, nickname, characterId }): JoinRequestSummary => ({ id, nickname, characterId: characterId ?? CHARACTER_IDS[0] })),
      } : {}),
      ...(room.lobby ? { lobby: room.lobby } : {}),
      ...(room.mapVote ? { mapVote: cloneMapVote(room.mapVote) } : {}),
    },
  };
}

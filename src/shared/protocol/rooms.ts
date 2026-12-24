import { isGameMode, type GameMode } from "../game-mode.js";
import { isRoomVisibility, type RoomVisibility } from "../constants.js";
import { isCounterId, isPlayerId, isRoomId, PROTOCOL_VERSION, type CommonMessage } from "./common.js";

/** One room in the public list. A private room is listed so people can ask to join; its code never is. */
export interface RoomListing {
  roomId: string;
  hostNickname: string;
  visibility: RoomVisibility;
  /** Null until the host has chosen. */
  gameMode: GameMode | null;
  people: number;
  bots: number;
  maxPlayers: number;
  phase: "waiting" | "countdown" | "playing";
}

/** Someone waiting for the host of a private room to let them in. */
export interface JoinRequestSummary {
  id: string;
  nickname: string;
  characterId: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isSeatNumber = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 4;

function isRoomListing(value: unknown): value is RoomListing {
  return isRecord(value) && isRoomId(value.roomId) && typeof value.hostNickname === "string" && isRoomVisibility(value.visibility) &&
    (value.gameMode === null || isGameMode(value.gameMode)) && isSeatNumber(value.people) && isSeatNumber(value.bots) &&
    isSeatNumber(value.maxPlayers) && (value.phase === "waiting" || value.phase === "countdown" || value.phase === "playing");
}

export function readRoomList(message: CommonMessage): RoomListing[] | null {
  if (message.type !== "rooms:list" || !Array.isArray(message.payload.rooms)) return null;
  return message.payload.rooms.every(isRoomListing) ? message.payload.rooms : null;
}

export function readJoinRequests(value: unknown): JoinRequestSummary[] {
  return Array.isArray(value) && value.every((item): item is JoinRequestSummary => isRecord(item) &&
    typeof item.id === "string" && typeof item.nickname === "string" && typeof item.characterId === "string") ? value : [];
}

const message = (type: string, payload: Record<string, unknown>, fields: Record<string, unknown> = {}): CommonMessage =>
  ({ protocolVersion: PROTOCOL_VERSION, type, ...fields, payload });

/** Ask for the room list now and after every change, until this connection enters a room. */
export const createWatchRooms = () => message("rooms:watch", {});
export const createRoomList = (rooms: RoomListing[]) => message("rooms:list", { rooms });

/** Withdraw a join that is still waiting for a private room's host. */
export const createCancelJoin = () => message("room:cancel-join", {});

export const createReadyMessage = (roomId: string, ready: boolean, requestId: string) =>
  message("room:ready", { ready }, { requestId, roomId });
export const isReadyMessage = (value: CommonMessage): value is CommonMessage & { requestId: string; roomId: string; payload: { ready: boolean } } =>
  value.type === "room:ready" && isCounterId(value.requestId, "req") && isRoomId(value.roomId) && typeof value.payload.ready === "boolean";

/** The secret from the join result proves that a new connection owns an existing seat. */
export const createResumeMessage = (seatToken: string, requestId: string) =>
  message("player:resume", { seatToken }, { requestId });
export const isResumeMessage = (value: CommonMessage): value is CommonMessage & { requestId: string; payload: { seatToken: string } } =>
  value.type === "player:resume" && isCounterId(value.requestId, "req") && isPlayerId(value.payload.seatToken);

/** Another tab took this seat. */
export const createSeatMoved = () => message("seat:moved", {});

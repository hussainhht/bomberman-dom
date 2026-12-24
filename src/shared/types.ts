import type { MapId, MapSize, RoomVisibility } from "./constants.js";
import type { GameMode } from "./game-mode.js";
import type { MapVoteState } from "./map-vote.js";
import type { LobbyPositions } from "./protocol/lobby-movement.js";
// Minimal room-storage types; these are not an approved wire snapshot schema.
export type RoomPhase = "waiting" | "countdown" | "playing" | "finished";

export type Player = {
  id: string;
  nickname: string;
};

export type Room = {
  id: string;
  code: string;
  visibility: RoomVisibility;
  mapId: MapId;
  mapSize: MapSize;
  gameMode?: GameMode;
  hostPlayerId: string | null;
  // One server-process monotonic deadline: wait in waiting, start in countdown.
  deadlineMs: number | null;
  players: Player[];
  phase: RoomPhase;
  lobby?: LobbyPositions;
  mapVote?: MapVoteState;
};

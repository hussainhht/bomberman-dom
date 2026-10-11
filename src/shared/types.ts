// Minimal room-storage types; these are not an approved wire snapshot schema.
export type RoomPhase =
  | "waiting"
  | "countdown"
  | "playing"
  | "finished";

export type Player = {
  id: string;
  nickname: string;
};

export type Room = {
  id: string;
  players: Player[];
  phase: RoomPhase;
};

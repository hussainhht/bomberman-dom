export const MAX_PLAYERS = 4;

export const MAP_IDS = ["super_meth_lab", "desert_rv"] as const;
export type MapId = (typeof MAP_IDS)[number];
export const DEFAULT_MAP_ID: MapId = MAP_IDS[0];
export const MAP_LABELS: Record<MapId, string> = {
  super_meth_lab: "Super Meth Lab",
  desert_rv: "Desert with Cooking RV",
};
// Square grids including the border. Chosen by the host before the countdown.
export const MAP_SIZES = [15, 13, 11] as const;
export type MapSize = (typeof MAP_SIZES)[number];
export const DEFAULT_MAP_SIZE: MapSize = MAP_SIZES[0];
export const isMapSize = (value: unknown): value is MapSize =>
  MAP_SIZES.some((size) => size === value);
export const ROOM_VISIBILITIES = ["public", "private"] as const;
export type RoomVisibility = (typeof ROOM_VISIBILITIES)[number];
export const isMapId = (value: unknown): value is MapId =>
  MAP_IDS.some((id) => id === value);
export const isRoomVisibility = (value: unknown): value is RoomVisibility =>
  ROOM_VISIBILITIES.some((visibility) => visibility === value);

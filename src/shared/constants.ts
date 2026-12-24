export const MAX_PLAYERS = 4;

export const MAP_IDS = ["super_meth_lab", "desert_rv", "car_wash", "junkyard", "night_freight", "cash_storage", "laundry"] as const;
export type MapId = (typeof MAP_IDS)[number];
export const DEFAULT_MAP_ID: MapId = MAP_IDS[0];
export const MAP_LABELS: Record<MapId, string> = {
  super_meth_lab: "Super Meth Lab",
  desert_rv: "Desert with Cooking RV",
  car_wash: "A1A Car Wash",
  junkyard: "Old Joe's Junkyard",
  night_freight: "Midnight Freight",
  cash_storage: "The Money Stash",
  laundry: "The Laundry",
};
export const MAP_DESCRIPTIONS: Record<MapId, string> = {
  super_meth_lab: "Underground steel pillars & industrial corridors",
  desert_rv: "Sun-baked To'hajiilee canyon sand & sandstone cover",
  car_wash: "Soapy concrete wash bays & A1A equipment stacks",
  junkyard: "Crushed car cubes & oil-stained salvage alleys",
  night_freight: "A moonlit rail yard where the tanker train keeps rolling",
  cash_storage: "A storage unit paved with banded cash",
  laundry: "Spotless tiles, hot steam & yellow suits on the rail",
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

export const CHARACTER_IDS = [
  "walter_white",
  "jesse_s1",
  "mike",
  "hank",
  "gus_fring",
  "saul_goodman",
  "tuco",
  "skyler_white",
] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];
export type CharacterAppearance = "walter" | "jesse" | "mike" | "hank" | "gus" | "saul" | "tuco" | "skyler";
export const DEFAULT_CHARACTER_ID: CharacterId = CHARACTER_IDS[0];
export const CHARACTER_LABELS: Record<CharacterId, string> = {
  walter_white: "Walter",
  jesse_s1: "Jesse",
  mike: "Mike",
  hank: "Hank",
  gus_fring: "Gus",
  saul_goodman: "Saul",
  tuco: "Tuco",
  skyler_white: "Skyler",
};
export const CHARACTER_FULL_NAMES: Record<CharacterId, string> = {
  walter_white: "Walter White",
  jesse_s1: "Jesse",
  mike: "Mike",
  hank: "Hank",
  gus_fring: "Gus Fring",
  saul_goodman: "Saul Goodman",
  tuco: "Tuco Salamanca",
  skyler_white: "Skyler White",
};
export const CHARACTER_APPEARANCES: Record<CharacterId, CharacterAppearance> = {
  walter_white: "walter",
  jesse_s1: "jesse",
  mike: "mike",
  hank: "hank",
  gus_fring: "gus",
  saul_goodman: "saul",
  tuco: "tuco",
  skyler_white: "skyler",
};
export const isCharacterId = (value: unknown): value is CharacterId =>
  CHARACTER_IDS.some((id) => id === value);

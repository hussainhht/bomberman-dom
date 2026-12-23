import { assetRoot } from "../local/mode.js";
import manifest from "../../../public/assets/Bombing_Bad_Lobby_Asset_Pack/public/assets/lobby/manifest.json" with { type: "json" };
import { LOBBY_DOOR, LOBBY_OBJECTS, LOBBY_RESTAURANT_COLUMNS, type LobbyObject, type LobbyTile } from "../../shared/lobby-world.js";

export const LOBBY_TILE_PX = 56;
export const LOBBY_ART_SCALE = LOBBY_TILE_PX / manifest.workingTileSizeCssPx;
// Use the supplied, already optimized runtime exports in place. Sources and the
// historical /assets/lobby samples remain intact; no duplicate texture tree.
export const LOBBY_ASSET_ROOT = assetRoot + "Bombing_Bad_Lobby_Asset_Pack/public/";
const assets = new Map(manifest.assets.map(asset => [asset.id, asset]));
export function lobbyArt(id: string) {
  const asset = assets.get(id);
  if (!asset) throw new Error(`Unknown lobby art: ${id}`);
  return asset;
}
export function lobbyArtUrl(id: string): string { return LOBBY_ASSET_ROOT + lobbyArt(id).path; }

// x/y are ground/joint coordinates in the shared lobby tile system.
export function lobbyArtPlacement(id: string, x: number, y: number, scale = LOBBY_ART_SCALE) {
  const { displayCssPx: size, visualAnchorCssPx: anchor } = lobbyArt(id);
  return { left: `${x * LOBBY_TILE_PX - anchor[0]! * scale}px`, top: `${y * LOBBY_TILE_PX - anchor[1]! * scale}px`,
    width: `${size[0]! * scale}px`, height: `${size[1]! * scale}px` };
}

export function lobbyFloorArt(tile: LobbyTile): string {
  if (tile.floor === "approach") return "floor-transition";
  if (tile.floor === "parking") return "parking-pavement";
  if (tile.y <= 2 && tile.x >= 9) return "kitchen-service";
  const variant = (tile.x * 53 + tile.y * 23 + tile.x * tile.y * 11) % 17;
  return variant === 1 ? "cream-worn" : variant < 5 ? "cream-alternate" : "cream-main";
}

export function lobbyObjectArt(object: LobbyObject) {
  if (object.kind === "wall") {
    const east = object.x === LOBBY_RESTAURANT_COLUMNS - 1;
    const id = object.y > 0 ? "side-section" : object.x === 0 ? "corner-nw" : east ? "corner-ne"
      : object.x < 8 && object.x % 3 !== 0 ? "glass-panel" : "interior-straight";
    const anchorX = object.y > 0 ? east ? 34 : 10 : east ? 44 : 0;
    return { id, ...lobbyArtPlacement(id, object.x + anchorX / 44, object.y > 0 ? object.y : 1) };
  }
  const id = object.kind === "counter" ? object.id === "pickup-counter" ? "counter-corner"
    : object.id === "kitchen" ? "kitchen-partition" : "service-counter"
    : object.kind === "booth" ? "booth-red" : object.kind === "divider" || object.kind === "column" ? "decorative-trim"
    : object.kind === "table" ? object.width > 1 ? "dining-large" : "dining-small" : object.kind === "chair" ? "chair-red" : "potted-plant";
  if (object.kind === "divider" || object.kind === "column") return { id,
    left: `${object.x * LOBBY_TILE_PX}px`, top: `${object.y * LOBBY_TILE_PX - 14}px`,
    width: `${LOBBY_TILE_PX}px`, height: `${12 * LOBBY_ART_SCALE}px` };
  // Furniture retains the PNG's aspect ratio, fitted to its shared footprint.
  if (object.kind === "counter" && object.id !== "pickup-counter") return { id,
    ...lobbyArtPlacement(id, object.x + lobbyArt(id).displayCssPx[0]! / 88, object.y + object.height) };
  const scale = object.kind === "booth" || object.kind === "table" || object.id === "pickup-counter"
    ? object.width * LOBBY_TILE_PX / lobbyArt(id).displayCssPx[0]! : LOBBY_ART_SCALE;
  return { id, ...lobbyArtPlacement(id, object.x + object.width / 2, object.y + object.height, scale) };
}

export const RV_ART = manifest.rv;
export const RV_BAY = LOBBY_OBJECTS.find(object => object.kind === "rv")!;
export const RV_SCALE = RV_BAY.width * LOBBY_TILE_PX / RV_ART.frameCssPx[0]!;
export const RV_FRAME = Object.freeze({
  left: LOBBY_DOOR.x * LOBBY_TILE_PX - RV_ART.doorThresholdCssPx[0]! * RV_SCALE,
  top: LOBBY_DOOR.y * LOBBY_TILE_PX - RV_ART.doorThresholdCssPx[1]! * RV_SCALE,
  width: RV_ART.frameCssPx[0]! * RV_SCALE, height: RV_ART.frameCssPx[1]! * RV_SCALE,
});
export const RV_DEPTH = Math.round((RV_FRAME.top + RV_ART.vehicleGroundAnchorCssPx[1]! * RV_SCALE) / LOBBY_TILE_PX * 100);
export const RV_PORTAL_CLIP = `inset(${RV_ART.portalClipCssPx[1]! * RV_SCALE}px ${(RV_ART.frameCssPx[0]! - RV_ART.portalClipCssPx[2]!) * RV_SCALE}px ${(RV_ART.frameCssPx[1]! - RV_ART.portalClipCssPx[3]!) * RV_SCALE}px ${RV_ART.portalClipCssPx[0]! * RV_SCALE}px)`;
export function rvPassengerTransform(progress: number): string {
  const x = RV_ART.doorThresholdCssPx[0]! * RV_SCALE;
  const y = (RV_ART.doorThresholdCssPx[1]! + (RV_ART.cabinEndCssPx[1]! - RV_ART.doorThresholdCssPx[1]!) * progress) * RV_SCALE;
  return `translate(${x}px, ${y}px)`;
}

// Details are wall-mounted, counter-mounted or on an existing solid footprint.
// depth is the supporting object's ground Y, never the top of the decoration.
export const LOBBY_DETAILS = [
  { id: "restaurant-sign", x: 9.7, y: 0.9, scale: 1.08, depth: 1, label: "LOS POLLOS HERMANOS" },
  { id: "menu-board", x: 11.4, y: 0.88, scale: 0.95, depth: 1 },
  { id: "menu-board", x: 13.1, y: 0.88, scale: 0.95, depth: 1 },
  { id: "wall-clock", x: 7.6, y: 0.85, scale: 0.9, depth: 1 },
  { id: "wall-poster", x: 0.5, y: 4.85, scale: 0.9, depth: 5 },
  { id: "wall-grille", x: 0.5, y: 8.2, scale: 0.9, depth: 9 },
  { id: "pos-terminal", x: 9.8, y: 2.23, scale: 1, depth: 3 },
  { id: "pos-terminal", x: 11.6, y: 2.23, scale: 1, depth: 3 },
  { id: "condiment-station", x: 10.7, y: 2.23, scale: 0.9, depth: 3 },
  { id: "soda-dispenser", x: 13.2, y: 1.85, scale: 1, depth: 2 },
  { id: "kitchen-ventilation", x: 10.3, y: 1.7, scale: 1, depth: 2 },
  { id: "order-here-sign", x: 10.9, y: 2.85, scale: 1, depth: 3, label: "ORDER HERE" },
  { id: "food-tray", x: 2, y: 3.42, scale: 0.65, depth: 4 },
  { id: "food-tray", x: 6, y: 7.42, scale: 0.65, depth: 8 },
  { id: "condiment-station", x: 11, y: 8.35, scale: 0.7, depth: 9 },
  { id: "entrance-mat", x: 14.35, y: 6, scale: 0.95, depth: 0 },
  { id: "industrial-light", x: 2.1, y: 1.05, scale: 0.9, depth: 1 },
  { id: "industrial-light", x: 5.8, y: 1.05, scale: 0.9, depth: 1 },
] as const;

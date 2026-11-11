import manifest from "../../../public/assets/Bombing_Bad_Lobby_Asset_Pack/public/assets/lobby/manifest.json" with { type: "json" };
import { LOBBY_DOOR, LOBBY_OBJECTS, type LobbyObject, type LobbyTile } from "../../shared/lobby-world.js";

export const LOBBY_TILE_PX = 56;
export const LOBBY_ART_SCALE = LOBBY_TILE_PX / manifest.workingTileSizeCssPx;
// Use the supplied, already optimized runtime exports in place. Sources and the
// historical /assets/lobby samples remain intact; no duplicate texture tree.
export const LOBBY_ASSET_ROOT = "/assets/Bombing_Bad_Lobby_Asset_Pack/public/";
const assets = new Map(manifest.assets.map(asset => [asset.id, asset]));
export function lobbyArt(id: string) {
  const asset = assets.get(id);
  if (!asset) throw new Error(`Unknown lobby art: ${id}`);
  return asset;
}
export function lobbyArtUrl(id: string): string { return LOBBY_ASSET_ROOT + lobbyArt(id).path; }

// x/y are ground/joint coordinates in the unchanged logical tile system.
export function lobbyArtPlacement(id: string, x: number, y: number, scale = LOBBY_ART_SCALE) {
  const { displayCssPx: size, visualAnchorCssPx: anchor } = lobbyArt(id);
  return { left: `${x * LOBBY_TILE_PX - anchor[0]! * scale}px`, top: `${y * LOBBY_TILE_PX - anchor[1]! * scale}px`,
    width: `${size[0]! * scale}px`, height: `${size[1]! * scale}px` };
}

export function lobbyFloorArt(tile: LobbyTile): string {
  if (tile.floor === "approach") return "parking-safety-stripe";
  if (tile.floor === "parking") return tile.y === 0 || tile.x === 11 ? "exterior-dark" : "parking-pavement";
  if (tile.x === 0) return "red-accent";
  if (tile.y === 0 || (tile.y === 1 && tile.x >= 2 && tile.x < 6)) return "kitchen-service";
  if (tile.x === 7) return "mustard-decorative";
  const variant = (tile.x * 53 + tile.y * 23 + tile.x * tile.y * 11) % 17;
  return variant === 1 ? "cream-worn" : variant < 5 ? "cream-alternate" : "cream-main";
}

export function lobbyObjectArt(object: LobbyObject) {
  if (object.kind === "wall") {
    const id = object.y > 0 ? "side-section" : object.x === 0 ? "corner-nw" : object.x === 7 ? "corner-ne"
      : object.x === 6 ? "glass-panel" : "interior-straight";
    const anchorX = object.y > 0 ? 10 : object.x === 7 ? 44 : 0;
    return { id, ...lobbyArtPlacement(id, object.x + anchorX / 44, object.y > 0 ? object.y : 1) };
  }
  const id = object.kind === "counter" ? "service-counter" : object.kind === "table" ? "dining-small"
    : object.kind === "chair" ? object.id === "seat-east" ? "chair-red" : "chair-orange" : "potted-plant";
  // The existing counter is four cells, rather than the pack's suggested three.
  // Scale uniformly to its actual width; don't stretch or change its hitbox.
  const scale = object.kind === "counter" ? object.width * LOBBY_TILE_PX / lobbyArt(id).displayCssPx[0]! : LOBBY_ART_SCALE;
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
  { id: "restaurant-sign", x: 2.15, y: 0.96, scale: 0.94, depth: 1, label: "LOS POLLOS HERMANOS" },
  { id: "menu-board", x: 4.95, y: 0.88, scale: 0.95, depth: 1 },
  { id: "wall-clock", x: 6.45, y: 0.83, scale: 0.85, depth: 1 },
  { id: "wall-poster", x: 0.52, y: 2.6, scale: 0.9, depth: 3 },
  { id: "wall-grille", x: 0.52, y: 5.1, scale: 0.9, depth: 6 },
  { id: "trash-bin", x: 0.5, y: 7.6, scale: 1, depth: 8 },
  { id: "pos-terminal", x: 2.9, y: 1.22, scale: 0.85, depth: 2 },
  { id: "condiment-station", x: 4.2, y: 1.16, scale: 0.7, depth: 2 },
  { id: "soda-dispenser", x: 5.45, y: 1.22, scale: 0.8, depth: 2 },
  { id: "order-here-sign", x: 4.15, y: 1.84, scale: 0.8, depth: 2, label: "ORDER HERE" },
  { id: "food-tray", x: 2.5, y: 3.42, scale: 0.55, depth: 4 },
] as const;

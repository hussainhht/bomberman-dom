import { assetRoot } from "../local/mode.js";
import manifest from "../../../public/assets/Bombing_Bad_Lobby_Asset_Pack/public/assets/lobby/manifest.json" with { type: "json" };
import { LOBBY_DOOR, LOBBY_OBJECTS } from "../../shared/lobby-world.js";

export const LOBBY_TILE_PX = 56;
export const LOBBY_SCENERY = ["dining-room", "forecourt"].map(id => ({
  id, src: `${assetRoot}lobby/pollos/${id}.webp`,
}));

// The moving RV still uses the registered layers from the supplied pack.
export const LOBBY_ASSET_ROOT = assetRoot + "Bombing_Bad_Lobby_Asset_Pack/public/";
const assets = new Map(manifest.assets.map(asset => [asset.id, asset]));
export function lobbyArt(id: string) {
  const asset = assets.get(id);
  if (!asset) throw new Error(`Unknown lobby art: ${id}`);
  return asset;
}
export function lobbyArtUrl(id: string): string { return LOBBY_ASSET_ROOT + lobbyArt(id).path; }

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

import { assetRoot } from "../local/mode.js";
import type { MapId } from "../../shared/constants.js";

const originalMapArt = (map: MapId, moving: string) =>
  ["block", "block-2", "block-3", "border-frame", "border-frame-11", "border-frame-13", "border-frame-15", "floor", moving]
    .map(piece => `${assetRoot}arena/${map}/${piece}.png`);

/** Art every match needs in its first seconds. Each URL must match the one in the stylesheets. */
export const MATCH_ART: Readonly<Record<MapId | "shared", readonly string[]>> = {
  super_meth_lab: ["block", "border", "floor"].map(piece => `${assetRoot}arena/super_meth_lab/${piece}.png`),
  desert_rv: ["block", "border", "border-frame", "border-frame-11", "border-frame-13", "border-frame-15", "floor"].map(piece => `${assetRoot}arena/desert_rv/${piece}.png`),
  car_wash: ["block", "border", "floor"].map(piece => `${assetRoot}arena/car_wash/${piece}.png`),
  junkyard: ["block", "border", "floor"].map(piece => `${assetRoot}arena/junkyard/${piece}.png`),
  night_freight: originalMapArt("night_freight", "train"),
  cash_storage: originalMapArt("cash_storage", "notes"),
  laundry: originalMapArt("laundry", "garments"),
  shared: [
    ...["bomb", "flame-a", "flame-b", "target", "activate", "smoke", "defuse", "frost", "delivery", "evidence", "searched", "remote-light"].map(effect => `${assetRoot}effects/${effect}.png`),
    ...["fulminated_mercury", "flame_range", "speed", "poison"].map(pickup => `${assetRoot}powerups/${pickup}.png`),
  ],
};

/**
 * Loads a map's art while its players still wait in the lobby. The server starts
 * the match on its own clock, so late art would leave solid blocks invisible.
 */
export function createArtPreloader(createImage: () => HTMLImageElement = () => new Image()): (mapId: MapId) => void {
  // Holding the images keeps the browser from discarding them before the match.
  const images = new Map<string, HTMLImageElement>();
  return mapId => {
    for (const url of [...MATCH_ART.shared, ...MATCH_ART[mapId]]) {
      if (images.has(url)) continue;
      const image = createImage();
      images.set(url, image);
      image.src = url;
      image.decode?.().catch(() => { images.delete(url); }); // A later call tries again.
    }
  };
}

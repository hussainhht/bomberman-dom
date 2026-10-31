// Development artwork previews. Retired Walter candidates remain disabled.
// These values are not match/replay data.
import walterMetadata from "../../../assets/source/players/walter-sample-v4/preview-metadata.json" with { type: "json" };
import jesseMetadata from "../../../assets/source/players/jesse-generated-v1/preview-metadata.json" with { type: "json" };
import walterChibiMetadata from "../../../assets/source/players/walter-purity-idle-v1/preview-metadata.json" with { type: "json" };
import { animationFrameAt } from "./player-animation.js";

const metadata = { ...walterMetadata, "jesse-v1": jesseMetadata, "walter-neckmask-v6": walterChibiMetadata };

export const ART_DIRECTIONS = ["up", "right", "down", "left"] as const;
export type ArtDirection = typeof ART_DIRECTIONS[number];
export type ArtVersion = keyof typeof metadata;
export type ArtFrame = 0 | 1 | 2 | 3 | 4 | 5;

// Prepared metadata stays outside app actions. Tests compare each catalog entry
// with its served Jesse export or retired Walter export record. No asynchronous
// asset loads or browser objects enter application state.
for (const sprite of Object.values(metadata)) {
  if ("idleMotion" in sprite) Object.freeze(sprite.idleMotion);
  Object.freeze(sprite.anchorPx);
  Object.freeze(sprite.directionRows);
  Object.freeze(sprite.sheets.idle);
  if ("frameDurationsMs" in sprite.sheets.idle) Object.freeze(sprite.sheets.idle.frameDurationsMs);
  if ("walk" in sprite.sheets) Object.freeze(sprite.sheets.walk);
  Object.freeze(sprite.sheets);
  Object.freeze(sprite);
}
export function artMetadata(version: ArtVersion) { return metadata[version]; }
export function artWalkSheet(version: ArtVersion) {
  const sheets = artMetadata(version).sheets;
  return "walk" in sheets ? sheets.walk : null;
}
export function artSheet(version: ArtVersion, pose: "idle" | "walk") {
  return pose === "walk" ? artWalkSheet(version) ?? artMetadata(version).sheets.idle : artMetadata(version).sheets.idle;
}
export function artAppearance(version: ArtVersion) { return version === "jesse-v1" ? "jesse" : "walter"; }

export interface ArtReview {
  version: ArtVersion;
  pose: "idle" | "walk";
  facing: ArtDirection;
}

export function readArtReview(search: string): ArtReview | null {
  const params = new URLSearchParams(search);
  // Preserve earlier shared preview links while identifying current artwork.
  const requested = params.get("art");
  const art = requested === "walter-chibi-v2" || requested === "walter-chibi-v3" || requested === "walter-idle-v4" || requested === "walter-gasmask-v5" ? "walter-neckmask-v6" : requested;
  if (art !== "jesse-v1" && art !== "walter-neckmask-v6") return null;
  const facing = params.get("facing");
  return {
    version: art,
    pose: artWalkSheet(art) && params.get("pose") === "walk" ? "walk" : "idle",
    facing: ART_DIRECTIONS.find(direction => direction === facing) ?? "down",
  };
}

export function artFrame(elapsedMs: number, version: ArtVersion, pose: "idle" | "walk" = "walk"): ArtFrame {
  return animationFrameAt(elapsedMs, artSheet(version, pose)) as ArtFrame;
}

export function artBackground(review: ArtReview & { frame: ArtFrame }) {
  const sprite = artMetadata(review.version);
  const column = artSheet(review.version, review.pose).columns === 1 ? 0 : review.frame;
  return `${-column * sprite.frameWidthPx}px ${-sprite.directionRows.indexOf(review.facing) * sprite.frameHeightPx}px`;
}

export function artBackgroundSize(review: ArtReview) {
  const sprite = artMetadata(review.version);
  const sheet = artSheet(review.version, review.pose);
  return `${sprite.frameWidthPx * sheet.columns}px ${sprite.frameHeightPx * sheet.rows}px`;
}

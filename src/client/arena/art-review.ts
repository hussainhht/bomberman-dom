// Development-only artwork preview. These values are not match/replay data.
import metadata from "../../../assets/source/players/walter-sample-v4/preview-metadata.json" with { type: "json" };

export const ART_DIRECTIONS = ["up", "right", "down", "left"] as const;
export type ArtDirection = typeof ART_DIRECTIONS[number];
export type ArtVersion = "v1" | "v2" | "v3" | "v4";
export type ArtFrame = 0 | 1 | 2 | 3 | 4 | 5;

// Generated from the actual per-version public metadata, outside app actions.
// Tests/checker reject a stale catalog. Public JSON remains a served asset, not
// an unsupported Vite source import or an asynchronous application-state value.
for (const sprite of Object.values(metadata)) {
  Object.freeze(sprite.anchorPx);
  Object.freeze(sprite.directionRows);
  Object.freeze(sprite.sheets.idle);
  Object.freeze(sprite.sheets.walk);
  Object.freeze(sprite.sheets);
  Object.freeze(sprite);
}
export function artMetadata(version: ArtVersion) { return metadata[version]; }

export interface ArtReview {
  version: ArtVersion;
  pose: "idle" | "walk";
  facing: ArtDirection;
}

export function readArtReview(search: string): ArtReview | null {
  const params = new URLSearchParams(search);
  const art = params.get("art");
  if (art !== "walter-v1" && art !== "walter-v2" && art !== "walter-v3" && art !== "walter-v4") return null;
  const facing = params.get("facing");
  return {
    version: art === "walter-v4" ? "v4" : art === "walter-v3" ? "v3" : art === "walter-v2" ? "v2" : "v1",
    pose: params.get("pose") === "walk" ? "walk" : "idle",
    facing: ART_DIRECTIONS.find(direction => direction === facing) ?? "down",
  };
}

export function artFrame(elapsedMs: number, version: ArtVersion): ArtFrame {
  const sheet = artMetadata(version).sheets.walk;
  return Number.isFinite(elapsedMs) && elapsedMs > 0
    ? Math.floor(elapsedMs / sheet.frameDurationMs) % sheet.columns as ArtFrame : 0;
}

export function artBackground(review: ArtReview & { frame: ArtFrame }) {
  const sprite = artMetadata(review.version);
  const column = review.pose === "idle" ? 0 : review.frame;
  return `${-column * sprite.frameWidthPx}px ${-sprite.directionRows.indexOf(review.facing) * sprite.frameHeightPx}px`;
}

export function artBackgroundSize(review: ArtReview) {
  const sprite = artMetadata(review.version), sheet = sprite.sheets[review.pose];
  return `${sprite.frameWidthPx * sheet.columns}px ${sprite.frameHeightPx * sheet.rows}px`;
}

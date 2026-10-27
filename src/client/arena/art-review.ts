// Development-only artwork preview. Walter metadata is retained for archived contract checks;
// retired Walter candidates cannot be selected by a URL. These values are not match/replay data.
import walterMetadata from "../../../assets/source/players/walter-sample-v4/preview-metadata.json" with { type: "json" };
import jesseMetadata from "../../../assets/source/players/jesse-generated-v1/preview-metadata.json" with { type: "json" };

const metadata = { ...walterMetadata, "jesse-v1": jesseMetadata };

export const ART_DIRECTIONS = ["up", "right", "down", "left"] as const;
export type ArtDirection = typeof ART_DIRECTIONS[number];
export type ArtVersion = keyof typeof metadata;
export type ArtFrame = 0 | 1 | 2 | 3 | 4 | 5;

// Prepared metadata stays outside app actions. Tests compare each catalog entry
// with its served Jesse export or retired Walter export record. No asynchronous
// asset loads or browser objects enter application state.
for (const sprite of Object.values(metadata)) {
  Object.freeze(sprite.anchorPx);
  Object.freeze(sprite.directionRows);
  Object.freeze(sprite.sheets.idle);
  Object.freeze(sprite.sheets.walk);
  Object.freeze(sprite.sheets);
  Object.freeze(sprite);
}
export function artMetadata(version: ArtVersion) { return metadata[version]; }
export function artAppearance(version: ArtVersion) { return version === "jesse-v1" ? "jesse" : "walter"; }

export interface ArtReview {
  version: ArtVersion;
  pose: "idle" | "walk";
  facing: ArtDirection;
}

export function readArtReview(search: string): ArtReview | null {
  const params = new URLSearchParams(search);
  const art = params.get("art");
  if (art !== "jesse-v1") return null;
  const facing = params.get("facing");
  return {
    version: "jesse-v1",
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

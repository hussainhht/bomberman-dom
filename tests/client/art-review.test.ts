import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createApp } from "Rel3c";
import { ART_DIRECTIONS, artAppearance, artBackground, artBackgroundSize, artFrame, artMetadata, readArtReview } from "../../src/client/arena/art-review.js";
import { fixtureSchema, initialFixtureState } from "../../src/client/arena/state.js";

test("art preview is opt-in, bounded and independent of keyboard commands", () => {
  assert.equal(readArtReview(""), null);
  assert.equal(readArtReview("?art=unknown&pose=walk"), null);
  for (const version of ["v1", "v2", "v3", "v4"] as const) {
    assert.equal(readArtReview(`?art=walter-${version}&pose=walk&facing=down`), null);
  }
  assert.deepEqual(readArtReview("?art=jesse-v1&pose=invalid&facing=invalid"), { version: "jesse-v1", pose: "idle", facing: "down" });
});

test("animated Walter uses the delivered idle metadata in every cardinal direction", () => {
  const metadata = JSON.parse(readFileSync(new URL("../../public/assets/players/walter_white/sprite.json", import.meta.url), "utf8"));
  assert.deepEqual(artMetadata("walter-neckmask-v6"), metadata);
  assert.deepEqual(readArtReview("?art=walter-chibi-v2&pose=idle&facing=down"),
    { version: "walter-neckmask-v6", pose: "idle", facing: "down" });
  assert.deepEqual(Object.keys(metadata.sheets), ["idle", "walk", "idle-purity"]);
  assert.deepEqual(metadata.sheets.walk, { file: "walk.png", columns: 6, rows: 4, frameDurationMs: 120 });
  assert.deepEqual(metadata.anchorPx, { x: 24, y: 56 });
  assert.equal(metadata.sourcePixelRatio, 4);
  assert.equal(metadata.frameWidthPx, 48);
  assert.equal(metadata.frameHeightPx, 64);
  assert.deepEqual(metadata.directionRows, [...ART_DIRECTIONS]);
  assert.deepEqual(metadata.sheets.idle, { file: "idle.png", columns: 6, rows: 4, frameDurationMs: null, frameDurationsMs: [900, 600, 900, 70, 100, 600] });
  for (const [row, facing] of ART_DIRECTIONS.entries()) {
    const review = readArtReview(`?art=walter-chibi-v3&pose=walk&facing=${facing}`);
    assert.deepEqual(review, { version: "walter-neckmask-v6", pose: "walk", facing });
    assert.ok(review);
    assert.equal(artBackgroundSize(review), "288px 256px");
    assert.equal(artBackground({ ...review, frame: 5 }), `-240px ${-row * 64}px`);
    assert.equal(artFrame(2470, review.version, "idle"), 4);
    assert.equal(artFrame(2470, review.version, "walk"), 2);
    const app = createApp({ initialState: initialFixtureState(review), schema: fixtureSchema });
    try {
      app.actions.artFrame(5);
      assert.equal(app.state.artReview?.frame, 5);
    } finally { app.dispose(); }
  }
  const bytes = readFileSync(new URL("../../public/assets/players/walter_white/idle.png", import.meta.url));
  assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  // Raster resolution is independent of the CSS frame/anchor and offsets above.
  assert.equal(bytes.readUInt32BE(16), metadata.frameWidthPx * metadata.sheets.idle.columns * metadata.sourcePixelRatio);
  assert.equal(bytes.readUInt32BE(20), metadata.frameHeightPx * metadata.sheets.idle.rows * metadata.sourcePixelRatio);
  assert.equal(bytes[24], 8);
  assert.equal(bytes[25], 6);
});

test("legacy sprite selection retains two frames and 120-ms timing", () => {
  for (const [elapsed, expected] of [[0, 0], [119.99, 0], [120, 1], [239.99, 1], [240, 0], [1560, 1], [NaN, 0], [-1, 0]] as const) {
    for (const version of ["v1", "v2"] as const) assert.equal(artFrame(elapsed, version), expected);
  }
});

test("Jesse review selects only Jesse with its own exported metadata and six-frame timing", () => {
  assert.equal(readArtReview("?art=jesse-v1/../bad"), null);
  assert.equal(artAppearance("jesse-v1"), "jesse");
  assert.equal(artAppearance("v4"), "walter");
  const metadata = JSON.parse(readFileSync(new URL("../../public/assets/review/jesse-generated-v1/sprite.json", import.meta.url), "utf8"));
  assert.deepEqual(artMetadata("jesse-v1"), metadata);
  for (const [row, facing] of ART_DIRECTIONS.entries()) {
    assert.deepEqual(readArtReview(`?art=jesse-v1&pose=walk&facing=${facing}`), { version: "jesse-v1", pose: "walk", facing });
    for (let column = 0; column < 6; column++) {
      const frame = artFrame(column * 120, "jesse-v1");
      assert.equal(frame, column);
      assert.equal(artBackground({ version: "jesse-v1", pose: "walk", facing, frame }), `${-column * 48}px ${-row * 64}px`);
    }
  }
  assert.equal(artFrame(720, "jesse-v1"), 0);
  assert.equal(artBackgroundSize({ version: "jesse-v1", pose: "walk", facing: "down" }), "288px 256px");
});

for (const version of ["v3", "v4"] as const) test(`${version} visits all six frame boundaries, wraps at 720 ms and skips missed intervals directly`, () => {
  for (let frame = 0; frame < 6; frame++) {
    assert.equal(artFrame(frame * 120, version), frame);
    assert.equal(artFrame((frame + 1) * 120 - .01, version), frame);
  }
  for (const [elapsed, expected] of [[720, 0], [840, 1], [1140, 3], [48000, 4], [NaN, 0], [Infinity, 0], [-120, 0]] as const) {
    assert.equal(artFrame(elapsed, version), expected);
  }
});

test("frame offsets and sheet sizes follow each candidate's actual metadata", () => {
  for (const [row, facing] of ART_DIRECTIONS.entries()) {
    assert.equal(artBackground({ version: "v2", pose: "walk", facing, frame: 1 }), `-48px ${-row * 64}px`);
    assert.equal(artBackground({ version: "v3", pose: "walk", facing, frame: 5 }), `-240px ${-row * 64}px`);
    assert.equal(artBackground({ version: "v1", pose: "idle", facing, frame: 1 }), `0px ${-row * 64}px`);
  }
  for (const version of ["v1", "v2", "v3", "v4"] as const) {
    assert.equal(artBackgroundSize({ version, pose: "walk", facing: "up" }), (version === "v3" || version === "v4") ? "288px 256px" : "96px 256px");
    assert.equal(artBackgroundSize({ version, pose: "idle", facing: "down" }), "48px 256px");
  }
});

for (const version of ["v3", "v4"] as const) test(`${version} art actions retain positions/input/saved state`, () => {
  const option = { version, pose: "walk", facing: "down" } as const;
  const app = createApp({ initialState: initialFixtureState(option), schema: fixtureSchema });
  try {
    const before = app.state;
    for (const frame of [1, 2, 3, 4, 5] as const) app.actions.artFrame(frame);
    assert.equal(app.state.artReview?.frame, 5);
    assert.equal(app.state.artReview?.version, version);
    assert.equal(before.artReview?.frame, 0);
    assert.equal(app.state.scene, before.scene);
    assert.equal(app.state.input, before.input);
    for (const invalid of [-1, 6, 1.5, "1", NaN]) {
      assert.throws(() => app.receiveInput({ version: 1, kind: "action", name: "artFrame", args: [invalid] }));
      assert.equal(app.state.artReview?.frame, 5);
    }
    app.actions.togglePlayers();
    app.actions.toggleSample();
    assert.equal(app.state.artReview?.frame, 5);
  } finally { app.dispose(); }
  for (const review of [null, { version: "v2", pose: "idle", facing: "up" }] as const) {
    const still = createApp({ initialState: initialFixtureState(review), schema: fixtureSchema });
    try { still.actions.artFrame(1); assert.equal(still.state.artReview?.frame ?? 0, 0); }
    finally { still.dispose(); }
  }
});

test("legacy actions reject six-frame-only columns atomically", () => {
  for (const version of ["v1", "v2"] as const) {
    const app = createApp({ initialState: initialFixtureState({ version, pose: "walk", facing: "up" }), schema: fixtureSchema });
    try {
      app.actions.artFrame(1);
      const before = app.state;
      for (const frame of [2, 3, 4, 5] as const) assert.throws(() => app.actions.artFrame(frame), /outside this candidate/);
      assert.equal(app.state, before);
    } finally { app.dispose(); }
  }
});

for (const version of ["v1", "v2", "v3", "v4"] as const) test(`${version} review PNGs and metadata use the approved sheet sizes, format, anchor and row order`, () => {
  const base = new URL(`../../assets/source/players/walter-retired-2026-10-27/review/walter-sample-${version}/`, import.meta.url);
  const metadata = JSON.parse(readFileSync(new URL("sprite.json", base), "utf8"));
  assert.deepEqual(metadata.anchorPx, { x: 24, y: 56 });
  assert.deepEqual(metadata.directionRows, [...ART_DIRECTIONS]);
  assert.equal(metadata.frameWidthPx, 48);
  assert.equal(metadata.frameHeightPx, 64);
  assert.equal(metadata.sheets.walk.frameDurationMs, 120);
  assert.equal(metadata.sheets.walk.columns, (version === "v3" || version === "v4") ? 6 : 2);
  assert.equal(metadata.assetFormatVersion, 1);
  assert.deepEqual(artMetadata(version), metadata);
  for (const [file, width] of [["idle.png", 48], ["walk.png", (version === "v3" || version === "v4") ? 288 : 96]] as const) {
    const bytes = readFileSync(new URL(file, base));
    assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(bytes.readUInt32BE(16), width);
    assert.equal(bytes.readUInt32BE(20), 256);
    assert.equal(bytes[24], 8); // 8-bit channels.
    assert.equal(bytes[25], 6); // RGBA, not a baked background or palette-only PNG.
  }
});

test("v2 preserves static idle and metadata while keeping its walk asset separate", () => {
  const base = new URL("../../assets/source/players/walter-retired-2026-10-27/review/", import.meta.url);
  for (const file of ["idle.png", "sprite.json"]) {
    assert.deepEqual(readFileSync(new URL(`walter-sample-v1/${file}`, base)), readFileSync(new URL(`walter-sample-v2/${file}`, base)));
  }
  assert.notDeepEqual(readFileSync(new URL("walter-sample-v1/walk.png", base)), readFileSync(new URL("walter-sample-v2/walk.png", base)));
  // Geometric/art quality is deliberately verified by visual review, not by
  // treating different bytes as evidence of opposing anatomical strides.
});

for (const version of ["v3", "v4"] as const) test(`${version} preserves the recorded static idle pixels`, () => {
  const base = new URL("../../assets/source/players/walter-retired-2026-10-27/review/", import.meta.url);
  assert.deepEqual(readFileSync(new URL(`walter-sample-${version}/idle.png`, base)), readFileSync(new URL("walter-sample-v1/idle.png", base)));
});

import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "Rel3c";
import { fixtureMatchData, formatRemainingTime, matchFixtureEntities } from "../../src/client/arena/match-fixture.js";
import { fixtureSchema, initialFixtureState } from "../../src/client/arena/state.js";
import { createFixture } from "../../src/client/arena/fixture.js";

const makeApp = () => createApp({ initialState: initialFixtureState({ version: "v4", pose: "walk", facing: "down" }), schema: fixtureSchema });

const readFinal = (app: ReturnType<typeof makeApp>) => app.state.matchSample.data.final;

test("remaining-time display uses supplied logical milliseconds, rounds presentation only and clamps at zero", () => {
  for (const [time, text] of [[0, "05:00"], [1, "05:00"], [999.9, "05:00"], [1000, "04:59"], [123000, "02:57"], [299000, "00:01"], [299100, "00:01"], [299999.99, "00:01"], [300000, "00:00"], [400000, "00:00"]] as const) {
    assert.equal(formatRemainingTime(time), text);
  }
  for (const invalid of [NaN, Infinity, -Infinity, -1]) assert.throws(() => formatRemainingTime(invalid), RangeError);
});

test("explicit time steps reach zero without deciding a result or removing surviving lives", () => {
  const app = makeApp();
  try {
    app.actions.nextMatchTimeSample(); assert.equal(app.state.matchSample.enabled, false);
    app.actions.toggleMatchSamples();
    const cells = app.state.scene.cells;
    for (const time of [0, 123000, 299100, 300000]) {
      assert.equal(app.state.matchSample.data.logicalTimeMs, time);
      assert.equal(app.state.matchSample.data.final, null);
      assert.equal(app.state.scene.cells, cells);
      app.actions.nextMatchTimeSample();
    }
    assert.equal(app.state.matchSample.example, "zero");
    assert.deepEqual(app.state.matchSample.data.players.map(p => p.lives), [2, 1]);
    const snapshot = app.state.matchSample;
    for (let n = 0; n < 5; n++) app.actions.nextMatchTimeSample();
    assert.equal(app.state.matchSample, snapshot);
  } finally { app.dispose(); }
});

test("winner sample freezes supplied end time, identity and final lives through local geometry/input/art updates", () => {
  const app = makeApp();
  try {
    app.actions.togglePlayers(); app.actions.toggleMatchSamples(); app.actions.matchExample("winner");
    const final = app.state.matchSample.data.final;
    const data = app.state.matchSample.data;
    const art = app.state.artReview;
    assert.equal(final?.heading, "Winner"); assert.equal(final.winnerName, "Heisenberg_Alpha");
    assert.deepEqual(final.participants.map(p => p.lives), [2, 0, 0, 0]);
    assert.deepEqual(final.participants.map(p => p.id), ["example-walter", "example-jesse", "example-hank", "example-gus"]);
    assert.equal(formatRemainingTime(data.logicalTimeMs), "02:38");
    app.actions.toggleSample(); app.actions.resize({ width: 1024, height: 576 });
    app.actions.observeMock({ destination: "A", kind: "bomb" }); app.actions.nextMatchTimeSample();
    assert.equal(app.state.matchSample.data, data); assert.equal(app.state.matchSample.data.final, final);
    assert.equal(app.state.artReview, art);
    assert.deepEqual(app.state.scene.entities.filter(e => e.kind === "player").map(p => p.lives), [2, 0, 0, 0]);
    assert.equal(app.state.scene.entities.filter(e => e.kind === "player" && e.eliminated).length, 3);
    assert.equal(app.state.input.bombCount, 1);
    app.actions.matchExample("start"); assert.equal(app.state.matchSample.data.final, null);
    assert.equal(app.state.matchSample.data.logicalTimeMs, 0);
    assert.deepEqual(app.state.matchSample.data.players.map(p => p.lives), [3, 3, 3, 3]);
    assert.deepEqual(final.participants.map(p => p.lives), [2, 0, 0, 0], "reset did not mutate the old supplied final");
  } finally { app.dispose(); }
});

test("time-expired draw is explicitly supplied and preserves actual two/four-player final lives", () => {
  for (const mode of ["two", "four"] as const) {
    const supplied = fixtureMatchData("time-draw", mode);
    assert.equal(supplied.logicalTimeMs, 300000); assert.equal(supplied.final?.heading, "Draw — time expired");
    assert.equal(supplied.final.winnerName, null);
    assert.deepEqual(supplied.final.participants.map(p => p.lives), mode === "two" ? [2, 1] : [2, 1, 3, 2]);
    assert.ok(supplied.players.every(p => !p.eliminated));
    assert.equal(fixtureMatchData("zero", mode).final, null, "the same clock time does not imply the same outcome");
  }
});

test("sample replacement owns caller data and deterministic examples do not alias earlier finals", () => {
  const base = createFixture("four").entities, data = fixtureMatchData("winner", "four");
  const beforeBase = structuredClone(base), beforeData = structuredClone(data);
  const rendered = matchFixtureEntities(base, data);
  assert.deepEqual(base, beforeBase); assert.deepEqual(data, beforeData);
  data.players[0]!.lives = 0; data.final!.participants[0]!.name = "changed outside";
  const walter = rendered.find(p => p.id === "example-walter");assert.ok(walter?.kind === "player");assert.equal(walter.lives, 2);assert.equal(walter.name, "Heisenberg_Alpha");
  assert.deepEqual(fixtureMatchData("winner", "four"), beforeData);
  assert.equal(fixtureMatchData("winner", "four").final!.participants[0]!.name, "Heisenberg_Alpha");
});

test("switching fixtures clears stale samples; mode changes start a fresh sample without changing art/input", () => {
  const app = makeApp();
  try {
    app.actions.toggleCombatSamples(); for (let n = 0; n < 4; n++) app.actions.nextCombatSample();
    assert.equal(readFinal(app), null, "one living player in combat does not select a winner");
    app.actions.toggleMatchSamples(); assert.equal(app.state.combat.enabled, false); assert.equal(app.state.combat.stage, 0);
    app.actions.matchExample("winner"); const oldFinal = app.state.matchSample.data.final;
    const art = app.state.artReview, input = app.state.input;
    app.actions.togglePlayers(); assert.equal(app.state.matchSample.example, "start"); assert.equal(app.state.matchSample.data.final, null);
    assert.equal(app.state.matchSample.data.players.length, 4); assert.equal(app.state.artReview, art); assert.equal(app.state.input, input);
    assert.equal(oldFinal?.participants.length, 2);
    app.actions.matchExample("time-draw"); app.actions.toggleCombatSamples();
    assert.equal(app.state.matchSample.enabled, false); assert.equal(app.state.matchSample.data.final, null);
    assert.equal(app.state.combat.enabled, true); assert.equal(app.state.combat.stage, 0);
    assert.equal(app.state.scene.entities.filter(e => e.kind === "player" && e.lives === 3).length, 4);
    assert.ok(!app.state.scene.entities.some(e => ["bomb", "flame", "pickup"].includes(e.kind)));
    app.actions.toggleMatchSamples(); app.actions.toggleSample(); app.actions.toggleMatchSamples();
    assert.equal(app.state.matchSample.enabled, false); assert.equal(app.state.combat.enabled, false);
    const jesse = app.state.scene.entities.find(p => p.id === "example-jesse");assert.ok(jesse?.kind === "player");assert.equal(jesse.lives, 2, "ordinary sample lives restored");
  } finally { app.dispose(); }
});

test("unsupported sample inputs reject atomically and valid controls are inert while the preview is closed", () => {
  const app = makeApp();
  try {
    const before = app.state;
    app.actions.matchExample("winner"); assert.equal(app.state.scene, before.scene); assert.equal(app.state.matchSample, before.matchSample);
    for (const value of ["winnerPlayerId", "", 3, null, { logicalTimeMs: 0 }]) {
      assert.throws(() => app.receiveInput({ version: 1, kind: "action", name: "matchExample", args: [value] }));
      assert.equal(app.state.scene, before.scene);
    }
  } finally { app.dispose(); }
});

test("post-match controls: Play again pending status prevents duplicate submissions and failure retains results for retry", () => {
  const app = makeApp();
  try {
    app.actions.toggleMatchSamples();
    app.actions.matchExample("winner");
    assert.ok(app.state.matchSample.data.final !== null);
    assert.equal(app.state.postMatch.rematchStatus, "idle");
    assert.equal(app.state.postMatch.rematchError, null);

    // Initial click on Play again
    app.actions.requestRematch();
    assert.equal(app.state.postMatch.rematchStatus, "pending");

    // Duplicate submission while pending is ignored
    app.actions.requestRematch();
    assert.equal(app.state.postMatch.rematchStatus, "pending");
    assert.equal(app.state.postMatch.rematchError, null);

    // Rematch failure retains results and displays error reason
    app.actions.rematchFailed("Rematch room is full");
    assert.equal(app.state.postMatch.rematchStatus, "failed");
    assert.equal(app.state.postMatch.rematchError, "Rematch room is full");
    assert.ok(app.state.matchSample.data.final !== null, "results screen is retained on failure");

    // Retry request clears error and enters pending again
    app.actions.requestRematch();
    assert.equal(app.state.postMatch.rematchStatus, "pending");
    assert.equal(app.state.postMatch.rematchError, null);

    // Confirmed admission resets live state for the next match
    app.actions.confirmRematch();
    assert.equal(app.state.postMatch.rematchStatus, "idle");
    assert.equal(app.state.matchSample.example, "start");
    assert.equal(app.state.matchSample.data.final, null);
  } finally {
    app.dispose();
  }
});

test("post-match controls: Leave releases controls and marks leftMatch while preserving stored replay", () => {
  const app = makeApp();
  try {
    app.actions.toggleMatchSamples();
    app.actions.matchExample("winner");
    assert.equal(app.state.postMatch.leftMatch, false);

    app.actions.leaveMatch();
    assert.equal(app.state.postMatch.leftMatch, true);
    assert.equal(app.state.input.enabled, false);
    assert.equal(app.state.input.direction, "none");
    assert.ok(app.state.matchSample.data.final !== null, "results remain visible");
  } finally {
    app.dispose();
  }
});

test("post-match controls: Watch replay toggles replay viewer without modifying frozen results or final lives", () => {
  const app = makeApp();
  try {
    app.actions.toggleMatchSamples();
    app.actions.matchExample("winner");
    const final = app.state.matchSample.data.final;
    const finalLives = app.state.matchSample.data.players.map(p => p.lives);

    assert.equal(app.state.postMatch.replayActive, false);
    app.actions.openReplay();
    assert.equal(app.state.postMatch.replayActive, true);

    // Returning to results preserves exact outcome and final lives
    app.actions.closeReplay();
    assert.equal(app.state.postMatch.replayActive, false);
    assert.equal(app.state.matchSample.data.final, final);
    assert.deepEqual(app.state.matchSample.data.players.map(p => p.lives), finalLives);
  } finally {
    app.dispose();
  }
});

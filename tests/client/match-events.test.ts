import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateMatchEvent,
  eventGroundSpots,
  INITIAL_MATCH_EVENT,
  MATCH_EVENT_COPY,
  sameMatchEvent,
} from "../../src/client/arena/match-events.js";
import { createEventMusic } from "../../src/client/audio/event-music.js";
import { crewReply } from "../../src/client/local/chat.js";

test("Christmas snowfall arrives first mid-match, ramps through starting/peak/fading, and cycles deterministically", () => {
  assert.deepEqual(evaluateMatchEvent(null, 20_000), INITIAL_MATCH_EVENT);
  assert.deepEqual(evaluateMatchEvent("match_xmas_1", 5_000), INITIAL_MATCH_EVENT);

  const start = evaluateMatchEvent("match_xmas_1", 12_500);
  assert.equal(start.kind, "snowfall");
  assert.equal(start.phase, "starting");
  assert.equal(start.announce, true);
  assert.equal(start.occurrence, 1);

  const peak = evaluateMatchEvent("match_xmas_1", 20_000);
  assert.equal(peak.kind, "snowfall");
  assert.equal(peak.phase, "peak");
  assert.equal(peak.announce, false);

  const fading = evaluateMatchEvent("match_xmas_1", 36_000);
  assert.equal(fading.kind, "snowfall");
  assert.equal(fading.phase, "fading");

  const gap = evaluateMatchEvent("match_xmas_1", 42_000);
  assert.equal(gap.kind, null);
  assert.equal(gap.phase, "none");

  const second = evaluateMatchEvent("match_xmas_1", 55_000);
  assert.ok(second.kind === "blue_sky" || second.kind === "sandstorm");
  assert.equal(second.occurrence, 2);

  // Same matchId + timestamp always yields identical state across clients and replays.
  assert.equal(sameMatchEvent(second, evaluateMatchEvent("match_xmas_1", 55_000)), true);
  assert.ok(MATCH_EVENT_COPY.snowfall.title.includes("Snowfall"));
});

test("event ground spots are deterministic, bounded inside the floor, and split across accumulation tiers", () => {
  const a = eventGroundSpots("match_xmas_1", 1, 28);
  const b = eventGroundSpots("match_xmas_1", 1, 28);
  const c = eventGroundSpots("match_xmas_1", 2, 28);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.equal(a.length, 28);
  for (const spot of a) {
    assert.ok(spot.xPct >= 4 && spot.xPct <= 96);
    assert.ok(spot.yPct >= 4 && spot.yPct <= 96);
    assert.ok(spot.sizePx >= 10 && spot.sizePx <= 32);
  }
  assert.ok(a.some(s => s.tier === 0) && a.some(s => s.tier === 1));
});

test("event music controller is safe without Web Audio and festive chat replies work", () => {
  const music = createEventMusic(() => true);
  assert.doesNotThrow(() => {
    music.sync("snowfall", true);
    music.sync("blue_sky", true);
    music.sync("sandstorm", true);
    music.sync(null, false);
    music.dispose();
  });

  const bots = [{ id: "b1", nickname: "Jesse", characterId: "jesse_s1" }];
  const ar = crewReply("نزل ثلج كريسمس!", bots, 0, { lobby: { columns: 12, rows: 8, positions: {} } }, "car_wash");
  const en = crewReply("snow for christmas!", bots, 0, { lobby: { columns: 12, rows: 8, positions: {} } }, "car_wash");
  assert.match(ar?.text ?? "", /الثلج/);
  assert.match(en?.text ?? "", /Christmas/);
});

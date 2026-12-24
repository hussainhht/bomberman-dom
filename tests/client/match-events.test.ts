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

/** Every event a match shows, sampled the way a client sees it. */
function timeline(matchId: string) {
  const events: Array<{ kind: string; startMs: number; phases: string[] }> = [];
  for (let time = 0; time <= 300_000; time += 250) {
    const { kind, phase, occurrence } = evaluateMatchEvent(matchId, time);
    if (kind === null) continue;
    const event = events[occurrence - 1] ??= { kind, startMs: time, phases: [] };
    assert.equal(event.kind, kind);
    if (event.phases.at(-1) !== phase) event.phases.push(phase);
  }
  return events;
}

test("about seven matches in ten have events, with random kinds at random times", () => {
  const matches = Array.from({ length: 1500 }, (_, index) => {
    const [first] = [0, 8_000, 45_000].map(time => evaluateMatchEvent(`match_${index}`, time)).filter(event => event.occurrence > 0);
    return first !== undefined;
  });
  const share = matches.filter(Boolean).length / matches.length;
  assert.ok(share > 0.66 && share < 0.74, `share was ${share}`);

  const seen = Array.from({ length: 60 }, (_, index) => timeline(`match_${index}`)).filter(events => events.length > 0);
  for (const events of seen) {
    assert.ok(events[0]!.startMs >= 8_000 && events[0]!.startMs <= 45_250, "the first one comes while people still play");
    for (const [index, event] of events.entries()) {
      if (index > 0) assert.notEqual(event.kind, events[index - 1]!.kind);
      if (index < events.length - 1) assert.deepEqual(event.phases, ["starting", "peak", "fading"]);
    }
  }
  assert.deepEqual([...new Set(seen.map(events => events[0]!.kind))].sort(), ["blue_sky", "sandstorm", "snowfall"]);
  assert.ok(new Set(seen.map(events => events[0]!.startMs)).size > 25, "no fixed start time");
});

test("everyone in a match and its replay sees the same event", () => {
  assert.deepEqual(evaluateMatchEvent(null, 20_000), INITIAL_MATCH_EVENT);
  const matchId = Array.from({ length: 20 }, (_, index) => `match_${index}`).find(id => timeline(id).length > 0)!;
  const { startMs } = timeline(matchId)[0]!;
  const live = evaluateMatchEvent(matchId, startMs + 1_000);
  assert.equal(live.phase, "starting");
  assert.equal(live.announce, true);
  assert.equal(live.occurrence, 1);
  evaluateMatchEvent("another match", 60_000);
  assert.equal(sameMatchEvent(live, evaluateMatchEvent(matchId, startMs + 1_000)), true);
  assert.equal(evaluateMatchEvent(matchId, startMs + 10_000).announce, false);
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

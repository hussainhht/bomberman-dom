import assert from "node:assert/strict";
import test from "node:test";
import { departurePresentation } from "../../src/client/screens/lobby-scene.js";

test("boarding occupies only the final 3000 ms; late joins catch up and visual completion cannot start a match", () => {
  const room = { phase: "countdown" as const, deadlineMs: 10_000 };
  assert.deepEqual(departurePresentation(room, 6999), { stage: "gathering", boarding: 0, vehicle: 0 });
  assert.deepEqual(departurePresentation(room, 7000), { stage: "boarding", boarding: 0, vehicle: 0 });
  assert.deepEqual(departurePresentation(room, 8000), { stage: "boarding", boarding: 0.5, vehicle: 0 });
  assert.deepEqual(departurePresentation(room, 9000), { stage: "departing", boarding: 1, vehicle: 0 });
  assert.deepEqual(departurePresentation(room, 9500), { stage: "departing", boarding: 1, vehicle: 0.5 });
  assert.deepEqual(departurePresentation(room, 20_000), { stage: "departing", boarding: 1, vehicle: 1 });
  assert.equal(room.phase, "countdown");
  assert.equal(departurePresentation({ phase: "waiting", deadlineMs: null }, 9500).stage, "gathering");
  assert.equal(departurePresentation({ phase: "countdown", deadlineMs: 20_000 }, 9500).stage, "gathering");
  assert.equal(departurePresentation(room, null).stage, "gathering");
});

import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "Rel3c";
import { createNicknameScreen } from "../../src/client/screens/nickname.js";
import { createSceneClock, departurePresentation } from "../../src/client/screens/lobby-scene.js";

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
test("scene sampler owns one frame and one pending task; suspended/resumed clients catch up and disposal cancels both", () => {
  let next = 0; let now = 7500;
  const frames = new Map<number, () => void>(); const tasks = new Map<number, () => void>(); const shown: (number | null)[] = [];
  const stop = createSceneClock({ requestFrame: callback => { frames.set(++next, callback); return next; }, cancelFrame: id => { frames.delete(id); },
    schedule: callback => { tasks.set(++next, callback); const id = next; return () => { tasks.delete(id); }; }, serverTimeMs: () => now, publish: value => shown.push(value) });
  const frame = () => { const [id, callback] = [...frames][0]!; frames.delete(id); callback(); };
  frame(); frame(); assert.equal(frames.size, 1); assert.equal(tasks.size, 1);
  const [id, task] = [...tasks][0]!; tasks.delete(id); task(); assert.deepEqual(shown, [7500]);
  now = 9500; frame(); const [id2, task2] = [...tasks][0]!; tasks.delete(id2); task2();
  assert.deepEqual(shown, [7500, 9500]);
  frame(); stop(); stop(); assert.equal(frames.size, 0); assert.equal(tasks.size, 0);
});
test("Rel3c cancellation resets cosmetic time, expiry revokes chat, and failed/closed sessions preserve nickname and last code", t => {
  const app = createApp(createNicknameScreen(() => ({ ok: true })));
  t.after(() => app.dispose());
  const room = { id: "room_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", code: "KQMPTR", mapId: "super_meth_lab" as const, mapSize: 15 as const,
    visibility: "public" as const, hostPlayerId: "11111111-1111-4111-8111-111111111111", phase: "countdown" as const, deadlineMs: 10_000,
    players: [{ id: "11111111-1111-4111-8111-111111111111", nickname: "Hussain" }] };
  app.actions.editNickname("Hussain"); app.actions.showRoom(room); app.actions.showSceneTime(8500);
  assert.equal(app.state.sceneTimeMs, 8500);
  app.actions.showSceneTime(8000); assert.equal(app.state.sceneTimeMs, 8500);
  app.actions.showRoom({ ...room, phase: "waiting", deadlineMs: null }); assert.equal(app.state.sceneTimeMs, null);
  app.actions.expireRoom(room.id); assert.equal(app.state.roomAvailable, false); assert.equal(app.state.room?.id, room.id);
  app.actions.exitRoom("Connection lost"); assert.equal(app.state.nicknameDraft, "Hussain"); assert.equal(app.state.codeDraft, "KQMPTR");
});

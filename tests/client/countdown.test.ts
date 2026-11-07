import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "Rel3c";
import { COUNTDOWN_REFRESH_MS, createCountdownTicker, remainingSeconds } from "../../src/client/countdown.js";
import { createNicknameScreen } from "../../src/client/screens/nickname.js";

test("remaining seconds round up from the server deadline and clamp at zero", () => {
  assert.equal(remainingSeconds(130_000, 120_000), 10);
  assert.equal(remainingSeconds(130_000, 120_001), 10);
  assert.equal(remainingSeconds(130_000, 129_000), 1);
  assert.equal(remainingSeconds(130_000, 129_999), 1);
  assert.equal(remainingSeconds(130_000, 130_000), 0);
  assert.equal(remainingSeconds(130_000, 140_000), 0);
});

function fakeTimers() {
  const active = new Map<number, () => void>();
  let next = 1;
  return {
    active,
    setTimer: (callback: () => void) => { const id = next++; active.set(id, callback); return id; },
    clearTimer: (handle: unknown) => { active.delete(handle as number); },
    fire: () => { for (const callback of [...active.values()]) callback(); },
  };
}

test("ticker publishes seconds from the estimated server time and never lets corrections lengthen it", () => {
  const timers = fakeTimers();
  let estimate: number | null = null;
  const shown: (number | null)[] = [];
  const ticker = createCountdownTicker({
    deadlineMs: 130_000, serverTimeMs: () => estimate, publish: seconds => shown.push(seconds),
    setTimer: timers.setTimer, clearTimer: timers.clearTimer,
  });
  assert.equal(timers.active.size, 1);
  ticker.tick(); assert.deepEqual(shown, [null]); // synchronizing: no invented deadline
  estimate = 121_000; timers.fire();
  estimate = 128_100; timers.fire();
  // A better clock sample moves the estimate back by two seconds: the display holds.
  estimate = 126_000; timers.fire();
  estimate = 128_900; timers.fire();
  estimate = 129_001; timers.fire();
  estimate = 131_000; timers.fire();
  assert.deepEqual(shown, [null, 9, 2, 2, 2, 1, 0]);
  ticker.stop();
  assert.equal(timers.active.size, 0);
});

test("a client frozen mid-countdown resumes at the number its deadline dictates, never from stale local state", () => {
  const timers = fakeTimers();
  let estimate = 122_000; // 8 s remain
  const shown: (number | null)[] = [];
  const ticker = createCountdownTicker({
    deadlineMs: 130_000, serverTimeMs: () => estimate, publish: seconds => shown.push(seconds),
    setTimer: timers.setTimer, clearTimer: timers.clearTimer,
  });
  timers.fire();
  // The tab is frozen for four seconds: no ticks run, but the server clock estimate keeps advancing.
  estimate = 126_300;
  timers.fire();
  estimate = 127_050; timers.fire();
  assert.deepEqual(shown, [8, 4, 3]); // 7, 6 and 5 were never shown, and 7 never reappears
  ticker.stop();
});

test("a client that starts watching mid-countdown shows the current number, not a fresh ten", () => {
  const timers = fakeTimers();
  const shown: (number | null)[] = [];
  const ticker = createCountdownTicker({
    deadlineMs: 130_000, serverTimeMs: () => 125_000, publish: seconds => shown.push(seconds),
    setTimer: timers.setTimer, clearTimer: timers.clearTimer,
  });
  ticker.tick();
  assert.deepEqual(shown, [5]);
  ticker.stop();
});

test("a displayed zero only waits: the ticker keeps publishing zero and offers no way to start anything", () => {
  const timers = fakeTimers();
  const shown: (number | null)[] = [];
  let estimate = 129_900;
  const ticker = createCountdownTicker({
    deadlineMs: 130_000, serverTimeMs: () => estimate, publish: seconds => shown.push(seconds),
    setTimer: timers.setTimer, clearTimer: timers.clearTimer,
  });
  timers.fire(); estimate = 131_500; timers.fire(); estimate = 140_000; timers.fire();
  assert.deepEqual(shown, [1, 0, 0]);
  assert.deepEqual(Object.keys(ticker).sort(), ["stop", "tick"]);
  ticker.stop();
});

test("stopping is idempotent and later ticks publish nothing", () => {
  const timers = fakeTimers();
  const shown: (number | null)[] = [];
  const ticker = createCountdownTicker({
    deadlineMs: 10_000, serverTimeMs: () => 1000, publish: seconds => shown.push(seconds),
    setTimer: timers.setTimer, clearTimer: timers.clearTimer,
  });
  ticker.stop(); ticker.stop();
  ticker.tick(); timers.fire();
  assert.deepEqual(shown, []);
  assert.equal(timers.active.size, 0);
  assert.ok(COUNTDOWN_REFRESH_MS > 0 && COUNTDOWN_REFRESH_MS <= 250);
});

test("real interval ticker repeats and stops cleanly", async t => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const shown: (number | null)[] = [];
  let now = 0;
  const ticker = createCountdownTicker({ deadlineMs: 3000, serverTimeMs: () => now, publish: s => shown.push(s) });
  for (let i = 0; i < 4; i++) { now += 1000; t.mock.timers.tick(1000); }
  const count = shown.length;
  assert.ok(count >= 4);
  ticker.stop();
  t.mock.timers.tick(5000);
  assert.equal(shown.length, count);
  assert.equal(shown.at(-1), 0);
});

const roomId = "room_22222222-2222-4222-8222-222222222222";
const ids = ["11111111-1111-4111-8111-111111111111", "33333333-3333-4333-8333-333333333333", "44444444-4444-4444-8444-444444444444"];
const names = ["Bader", "Hussain", "Qasim"];
const room = (count: number, phase: "waiting" | "countdown" | "playing", deadlineMs: number | null) => ({
  id: roomId, code: "KQMPTR", mapId: "super_meth_lab" as const, mapSize: 15 as const, visibility: "public" as const, phase, hostPlayerId: ids[0]!, deadlineMs,
  players: ids.slice(0, count).map((id, i) => ({ id, nickname: names[i]! })),
});

test("display seconds survive same-deadline room updates and reset when a countdown is cancelled or replaced", t => {
  const app = createApp(createNicknameScreen(() => ({ ok: true })));
  t.after(() => app.dispose());
  app.actions.showRoom(room(2, "waiting", 21_000));
  assert.equal(app.state.countdownSeconds, null);
  app.actions.showRoom(room(2, "countdown", 31_000));
  app.actions.showCountdown(7);
  // A third member joins mid-countdown: same deadline, so the display keeps ticking.
  app.actions.showRoom(room(3, "countdown", 31_000));
  assert.equal(app.state.countdownSeconds, 7);
  assert.equal(app.state.room?.deadlineMs, 31_000);
  // Membership falls below two: the server cancels the timer.
  app.actions.showRoom(room(1, "waiting", null));
  assert.equal(app.state.countdownSeconds, null);
  // A fresh countdown with a new deadline does not inherit the old number.
  app.actions.showRoom(room(2, "countdown", 90_000));
  app.actions.showCountdown(4);
  app.actions.showRoom(room(2, "countdown", 95_000));
  assert.equal(app.state.countdownSeconds, null);
  app.actions.showCountdown(5);
  app.actions.exitRoom("bye");
  assert.equal(app.state.countdownSeconds, null);
  assert.equal(app.state.copyStatus, "idle");
});

test("display actions accept only whole non-negative seconds and the two copy labels", t => {
  const app = createApp(createNicknameScreen(() => ({ ok: true })));
  t.after(() => app.dispose());
  for (const bad of [-1, 1.5, Number.NaN, "5", undefined, {}])
    assert.throws(() => app.actions.showCountdown(bad as never));
  assert.throws(() => app.actions.setCopyStatus("failed" as never));
  app.actions.showCountdown(0); assert.equal(app.state.countdownSeconds, 0);
  app.actions.setCopyStatus("copied"); assert.equal(app.state.copyStatus, "copied");
  app.actions.setCopyStatus("idle"); assert.equal(app.state.copyStatus, "idle");
  assert.deepEqual(JSON.parse(JSON.stringify(app.state)), app.state);
});

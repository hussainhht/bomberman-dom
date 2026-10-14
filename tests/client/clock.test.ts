import assert from "node:assert/strict";
import test from "node:test";
import {
  createClockEstimator,
  createClockSync,
  INITIAL_SAMPLES,
  MAX_SAMPLES,
  measureClockSample,
  PROBE_TIMEOUT_MS,
  SAMPLE_LIFETIME_MS,
} from "../../src/client/network/clock.js";

// Browser clock reads 1000 when the server clock reads 51000: the server leads by 50000.
const sample = (t0: number, rtt = 40, handling = 2, lead = 50_000) => ({
  t0, t1: t0 + lead + rtt / 2, t2: t0 + lead + rtt / 2 + handling, t3: t0 + rtt + handling,
});

test("sample math subtracts server handling time and recovers a symmetric offset", () => {
  // 40 ms of network plus 2 ms of server handling: the browser waits 42 ms in total.
  const measured = measureClockSample(sample(1000, 40, 2));
  assert.deepEqual(measured, { roundTripMs: 40, offsetMs: 50_000, receivedAtMs: 1042 });
  // Offset is server minus browser, so a server clock behind the browser is negative.
  const behind = measureClockSample({ t0: 5000, t1: 1020, t2: 1022, t3: 5042 });
  assert.equal(behind?.offsetMs, -4000);
  assert.equal(behind?.roundTripMs, 40);
});

test("unusable samples are rejected rather than clamped", () => {
  const bad = [
    { t0: 10, t1: 5, t2: 4, t3: 20 }, // server reply before receipt
    { t0: 10, t1: 5, t2: 6, t3: 9 }, // reply before request
    { t0: 10, t1: 0, t2: 100, t3: 20 }, // handling longer than the round trip
    { t0: Number.NaN, t1: 1, t2: 2, t3: 3 },
    { t0: 0, t1: Infinity, t2: Infinity, t3: 3 },
    { t0: -1, t1: 1, t2: 2, t3: 3 },
  ];
  for (const value of bad) assert.equal(measureClockSample(value), undefined);
  const estimator = createClockEstimator();
  for (const value of bad) assert.equal(estimator.add(value, 100), false);
  assert.equal(estimator.size, 0);
  assert.equal(estimator.serverTime(100), null);
});

test("estimator prefers the lowest round trip, newest on ties, and keeps eight recent samples", () => {
  const estimator = createClockEstimator();
  // A slow sample with a skewed offset, then a fast accurate one.
  assert.ok(estimator.add({ t0: 0, t1: 50_300, t2: 50_300, t3: 400 }, 400)); // rtt 400, offset 50100
  assert.equal(estimator.serverTime(1000), 1000 + 50_100);
  assert.ok(estimator.add(sample(1000, 20, 0), 1020)); // rtt 20, offset 50000
  assert.equal(estimator.serverTime(2000), 52_000);
  // A later sample with the same delay wins the tie.
  assert.ok(estimator.add({ t0: 3000, t1: 53_010, t2: 53_010, t3: 3020 }, 3020)); // offset 50000
  assert.ok(estimator.add({ t0: 4000, t1: 54_011, t2: 54_011, t3: 4020 }, 4020)); // offset 50001
  assert.equal(estimator.serverTime(4100), 4100 + 50_001);
  for (let i = 0; i < 20; i++) estimator.add(sample(5000 + i * 10, 20, 0), 5000 + i * 10 + 20);
  assert.equal(estimator.size, MAX_SAMPLES);
});

test("old samples expire so a low-delay sample cannot govern forever", () => {
  const estimator = createClockEstimator();
  estimator.add(sample(1000, 10, 0, 50_000), 1010);
  estimator.add(sample(20_000, 300, 0, 50_100), 20_300);
  assert.equal(estimator.serverTime(21_000), 21_000 + 50_000); // fast sample still fresh
  const later = 1010 + SAMPLE_LIFETIME_MS + 1;
  assert.equal(estimator.serverTime(later), later + 50_100); // fast sample evicted
  assert.equal(estimator.serverTime(20_300 + SAMPLE_LIFETIME_MS + 1), null);
});

// A controllable clock plus timer queue for the orchestration policy.
function harness(visible = true) {
  let nowMs = 1000;
  let next = 1;
  const queue: { id: number; at: number; run: () => void }[] = [];
  const probes: { requestId: string; at: number }[] = [];
  let probeOk = true;
  let isVisible = visible;
  let listener: (() => void) | undefined;
  const timers = {
    set(run: () => void, delay: number) { const id = next++; queue.push({ id, at: nowMs + delay, run }); return id; },
    clear(handle: unknown) { const i = queue.findIndex(item => item.id === handle); if (i >= 0) queue.splice(i, 1); },
  };
  const sync = createClockSync({
    now: () => nowMs,
    probe: () => {
      if (!probeOk) return { ok: false };
      const requestId = `req_${probes.length + 1}`;
      probes.push({ requestId, at: nowMs });
      return { ok: true, requestId };
    },
    timers,
    visibility: { visible: () => isVisible, subscribe(l) { listener = l; return () => { listener = undefined; }; } },
  });
  const advance = (ms: number) => {
    const target = nowMs + ms;
    for (;;) {
      queue.sort((a, b) => a.at - b.at || a.id - b.id);
      const due = queue[0];
      if (!due || due.at > target) break;
      queue.shift(); nowMs = Math.max(nowMs, due.at); due.run();
    }
    nowMs = target;
  };
  // The server replies after `rtt` total delay with the browser leading by `lead`.
  const answer = (index: number, rtt = 40, lead = 50_000) => {
    const probe = probes[index]!;
    nowMs = probe.at + rtt;
    return sync.receive(probe.requestId, probe.at + lead + rtt / 2, probe.at + lead + rtt / 2, nowMs);
  };
  return {
    sync, probes, advance, answer,
    get now() { return nowMs; }, set now(v: number) { nowMs = v; },
    set probeOk(v: boolean) { probeOk = v; },
    setVisible(v: boolean) { isVisible = v; listener?.(); },
    pending: () => queue.length,
  };
}

test("calibration sends one probe, waits 250 ms between initial probes, then refreshes every 5 s", () => {
  const h = harness();
  h.sync.start();
  assert.equal(h.probes.length, 1);
  assert.equal(h.sync.serverTime(), null);
  h.advance(100); assert.ok(h.answer(0));
  assert.equal(h.sync.serverTime(), h.now + 50_000);
  h.advance(249); assert.equal(h.probes.length, 1);
  h.advance(2); assert.equal(h.probes.length, 2);
  for (let i = 1; i < INITIAL_SAMPLES; i++) { h.advance(10); assert.ok(h.answer(i)); h.advance(250); }
  assert.equal(h.probes.length, INITIAL_SAMPLES); // calibration complete, no sixth quick probe
  const before = h.probes.length;
  h.advance(4000); assert.equal(h.probes.length, before);
  h.advance(2000); assert.equal(h.probes.length, before + 1);
  // Never more than one outstanding probe, so nothing bursts while a reply is missing.
  h.advance(PROBE_TIMEOUT_MS + 10);
  assert.equal(h.probes.length, before + 1);
});

test("late, duplicate, uncorrelated, and timed-out replies never become samples", () => {
  const h = harness();
  h.sync.start();
  assert.equal(h.sync.receive("req_99", 1, 1, h.now + 5), false);
  h.advance(PROBE_TIMEOUT_MS + 1); // probe 0 times out: no sample, no throw
  assert.equal(h.sync.serverTime(), null);
  assert.equal(h.sync.receive(h.probes[0]!.requestId, 51_000, 51_000, h.now), false); // too late
  assert.equal(h.sync.serverTime(), null);
  h.advance(300); assert.equal(h.probes.length, 2);
  assert.ok(h.answer(1));
  assert.equal(h.sync.receive(h.probes[1]!.requestId, 51_000, 51_000, h.now), false); // duplicate
  assert.equal(h.sync.receive(h.probes[1]!.requestId, 51_000, 51_000, h.now), false);
});

test("a failed send supplies no sample and is retried only on the normal cadence", () => {
  const h = harness();
  h.probeOk = false;
  h.sync.start();
  assert.equal(h.probes.length, 0);
  assert.equal(h.pending(), 1);
  h.probeOk = true;
  h.advance(300); assert.equal(h.probes.length, 1);
});

test("hidden tabs suspend probes and a returning tab discards samples and calibrates again", () => {
  const h = harness();
  h.sync.start(); h.advance(30); assert.ok(h.answer(0));
  assert.notEqual(h.sync.serverTime(), null);
  h.setVisible(false);
  assert.equal(h.sync.serverTime(), null);
  const sent = h.probes.length;
  h.advance(60_000); assert.equal(h.probes.length, sent); assert.equal(h.pending(), 0);
  h.setVisible(true);
  assert.equal(h.probes.length, sent + 1);
  assert.equal(h.sync.serverTime(), null); // nothing carried across the hidden interval
  // A reply to a probe abandoned while hidden is ignored.
  assert.equal(h.sync.receive(h.probes[0]!.requestId, 1, 1, h.now), false);
  h.advance(30); assert.ok(h.answer(h.probes.length - 1));
});

test("stopping releases every timer and ignores later replies", () => {
  const h = harness();
  h.sync.start(); h.advance(30); h.answer(0);
  assert.ok(h.pending() > 0);
  h.sync.stop();
  assert.equal(h.pending(), 0);
  assert.equal(h.sync.serverTime(), null);
  assert.equal(h.sync.receive("req_1", 1, 1, h.now), false);
  h.sync.start(); h.sync.stop(); h.sync.stop();
  assert.equal(h.pending(), 0);
});

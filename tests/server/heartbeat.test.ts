import assert from "node:assert/strict";
import test from "node:test";
import { createHeartbeat } from "../../src/server/heartbeat.js";

function fixture() {
  let now = 0;
  const probes: [string, string][] = [];
  const departed: string[] = [];
  const heartbeat = createHeartbeat({ nowMs: () => now, ping: (id, token) => probes.push([id, token]), expire: id => departed.push(id) });
  return { heartbeat, probes, departed, at: (time: number) => { now = time; } };
}

test("idle peers answer a token; only its matching pong schedules the next probe five seconds later", () => {
  const f = fixture();
  f.heartbeat.add("a"); f.heartbeat.add("b");
  assert.deepEqual(f.probes, [["a", "1"], ["b", "1"]]);
  f.at(9000); f.heartbeat.maintain();
  assert.equal(f.heartbeat.pong("a", "wrong"), false);
  assert.equal(f.heartbeat.pong("a", "1"), true);
  assert.equal(f.heartbeat.pong("a", "1"), false);
  f.at(10_000); f.heartbeat.maintain();
  assert.deepEqual(f.departed, ["b"]);
  f.at(13_999); f.heartbeat.maintain();
  assert.equal(f.probes.length, 2);
  f.at(14_000); f.heartbeat.maintain();
  assert.deepEqual(f.probes.at(-1), ["a", "2"]);
  assert.equal(f.heartbeat.pong("a", "1"), false);
  assert.equal(f.heartbeat.pong("a", "2"), true);
  f.heartbeat.dispose();
  f.at(60_000); f.heartbeat.maintain();
  assert.equal(f.probes.length, 3);
});

test("deadline is exclusive for pong, inclusive for expiry, and late input/close never depart twice", () => {
  for (const boundary of [9999.999, 10_000]) {
    const f = fixture(); f.heartbeat.add("a");
    f.at(5000); f.heartbeat.maintain(); // normal maintenance, not a stall
    f.at(boundary);
    assert.equal(f.heartbeat.pong("a", "1"), boundary < 10_000);
    if (boundary === 10_000) {
      assert.equal(f.heartbeat.allow("a"), false);
      f.heartbeat.remove("a"); f.heartbeat.maintain();
      assert.deepEqual(f.departed, ["a"]);
    }
  }
});

test("a ten-second maintenance stall replaces inconclusive probes; old pongs cannot revive the new window", () => {
  const f = fixture(); f.heartbeat.add("a");
  f.at(20_000);
  assert.equal(f.heartbeat.allow("a"), true);
  assert.deepEqual(f.probes, [["a", "1"], ["a", "2"]]);
  assert.equal(f.heartbeat.pong("a", "1"), false);
  assert.deepEqual(f.departed, []);
  f.at(25_000); f.heartbeat.maintain();
  f.at(30_000); f.heartbeat.maintain();
  assert.deepEqual(f.departed, ["a"]);
  assert.equal(f.heartbeat.pong("a", "2"), false);
});

test("application traffic does not renew a probe, and removed peers have no timer/records", () => {
  const f = fixture(); f.heartbeat.add("a"); f.heartbeat.add("b");
  for (let time = 1000; time <= 9000; time += 1000) {
    f.at(time); f.heartbeat.maintain(); assert.equal(f.heartbeat.allow("a"), true);
  }
  f.heartbeat.remove("b");
  f.at(10_000); assert.equal(f.heartbeat.allow("a"), false);
  f.at(60_000); f.heartbeat.maintain();
  assert.deepEqual([f.departed, f.probes.length], [["a"], 2]);
});

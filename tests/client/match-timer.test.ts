import assert from "node:assert/strict";
import test from "node:test";
import { formatMatchTimeSeconds, formatRemainingMatchTime, remainingMatchTimeMs } from "../../src/client/hud/match-timer.js";

test("approved five-minute limit starts full and preserves fractional milliseconds", () => {
  const supplied = Object.freeze([0, 300_000] as const);
  assert.equal(remainingMatchTimeMs(...supplied), 300_000);
  assert.deepEqual(supplied, [0, 300_000]);
  assert.equal(remainingMatchTimeMs(0.25, 300_000), 299_999.75);
  assert.equal(remainingMatchTimeMs(12.5, 1000.75), 988.25);
  assert.equal(remainingMatchTimeMs(0, Number.MIN_VALUE), Number.MIN_VALUE);
});

test("exact and adjacent deadline boundaries clamp without early rounding", () => {
  for (const [time, expected] of [
    [299_999, 1], [299_999.75, 0.25], [300_000, 0],
    [300_000.25, 0], [300_001, 0], [Number.MAX_VALUE, 0],
  ] as const) {
    assert.equal(remainingMatchTimeMs(time, 300_000), expected);
  }
});

test("supplied progress consumes the same amount of remaining time and never increases it", () => {
  const times = [0, 0.25, 1000, 123_456.75, 299_999.75, 300_000, 400_000];
  let previous = 300_000;
  for (const time of times) {
    const remaining = remainingMatchTimeMs(time, 300_000);
    assert.ok(remaining >= 0 && remaining <= previous);
    if (time <= 300_000) assert.equal(time + remaining, 300_000);
    previous = remaining;
  }
});

test("time calculation rejects invalid numeric domains in either argument", () => {
  for (const time of [-0.25, -1, NaN, Infinity, -Infinity]) {
    assert.throws(() => remainingMatchTimeMs(time, 300_000), RangeError);
  }
  for (const limit of [0, -0, -0.25, -1, NaN, Infinity, -Infinity]) {
    assert.throws(() => remainingMatchTimeMs(0, limit), RangeError);
    // A time beyond the limit must not bypass validation.
    assert.throws(() => remainingMatchTimeMs(Number.MAX_VALUE, limit), RangeError);
  }
});

test("time calculation rejects missing or nonnumeric runtime inputs without coercion", () => {
  for (const value of [undefined, null, "0", "300000", true, {}, [], 0n]) {
    assert.throws(() => Reflect.apply(remainingMatchTimeMs, undefined, [value, 300_000]), TypeError);
    assert.throws(() => Reflect.apply(remainingMatchTimeMs, undefined, [0, value]), TypeError);
  }
  assert.throws(() => Reflect.apply(remainingMatchTimeMs, undefined, []), TypeError);
  assert.throws(() => Reflect.apply(remainingMatchTimeMs, undefined, [0]), TypeError);
});

test("whole seconds format as padded ASCII digits through minute boundaries", () => {
  for (const [seconds, expected] of [
    [0, "00:00"], [-0, "00:00"], [1, "00:01"], [9, "00:09"],
    [59, "00:59"], [60, "01:00"], [61, "01:01"],
    [299, "04:59"], [300, "05:00"], [301, "05:01"],
    [3599, "59:59"], [3600, "60:00"], [5999, "99:59"], [6000, "100:00"],
    [Number.MAX_SAFE_INTEGER, "150119987579016:31"],
  ] as const) {
    const formatted = formatMatchTimeSeconds(seconds);
    assert.equal(formatted, expected);
    assert.match(formatted, /^[0-9]{2,}:[0-5][0-9]$/);
  }
});

test("formatting preserves every whole-second value throughout the five-minute range", () => {
  for (let seconds = 0; seconds <= 300; seconds++) {
    const formatted = formatMatchTimeSeconds(seconds);
    assert.equal(formatted.length, 5);
    const [minutesPart, secondsPart] = formatted.split(":");
    assert.equal(Number(minutesPart) * 60 + Number(secondsPart), seconds);
  }
});

test("formatter rejects fractional, negative, nonfinite and unsafe numeric inputs", () => {
  for (const value of [-1, -0.25, 0.25, 299.999, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => formatMatchTimeSeconds(value), RangeError);
  }
});

test("formatter rejects missing or nonnumeric runtime inputs", () => {
  for (const value of [undefined, null, "300", true, {}, [], 300n]) {
    assert.throws(() => Reflect.apply(formatMatchTimeSeconds, undefined, [value]), TypeError);
  }
  assert.throws(() => Reflect.apply(formatMatchTimeSeconds, undefined, []), TypeError);
});

test("exact milliseconds preserve the distinction between floor and approved ceiling display", () => {
  // Floor is retained only to demonstrate the implications of the approved choice.
  for (const [time, floorText, ceilText] of [
    [0.25, "04:59", "05:00"],
    [239_999.75, "01:00", "01:01"],
    [240_000, "01:00", "01:00"],
    [240_000.25, "00:59", "01:00"],
    [299_999.75, "00:00", "00:01"],
    [300_000, "00:00", "00:00"],
  ] as const) {
    const remainingSeconds = remainingMatchTimeMs(time, 300_000) / 1000;
    assert.equal(formatMatchTimeSeconds(Math.floor(remainingSeconds)), floorText);
    assert.equal(formatMatchTimeSeconds(Math.ceil(remainingSeconds)), ceilText);
  }
});

test("approved remaining-time display rounds up until the exact deadline", () => {
  for (const [time, expected] of [
    [0, "05:00"], [0.25, "05:00"], [999.75, "05:00"], [1000, "04:59"],
    [239_999.75, "01:01"], [240_000, "01:00"], [240_000.25, "01:00"],
    [299_000, "00:01"], [299_999.75, "00:01"], [300_000, "00:00"], [300_001, "00:00"],
  ] as const) {
    assert.equal(formatRemainingMatchTime(time, 300_000), expected);
  }
  assert.equal(formatRemainingMatchTime(0, Number.MIN_VALUE), "00:01");
  assert.equal(remainingMatchTimeMs(299_999.75, 300_000), 0.25);
});

test("remaining-time display shares validation and rejects unrepresentable formatted seconds", () => {
  for (const [time, limit] of [[-1, 300_000], [Infinity, 300_000], [0, 0], [0, NaN], [0, Number.MAX_VALUE]]) {
    assert.throws(() => Reflect.apply(formatRemainingMatchTime, undefined, [time, limit]), RangeError);
  }
  assert.throws(() => Reflect.apply(formatRemainingMatchTime, undefined, []), TypeError);
  assert.throws(() => Reflect.apply(formatRemainingMatchTime, undefined, [0]), TypeError);
  assert.throws(() => Reflect.apply(formatRemainingMatchTime, undefined, ["0", 300_000]), TypeError);
  assert.throws(() => Reflect.apply(formatRemainingMatchTime, undefined, [0, "300000"]), TypeError);
});

test("rounded live/frozen/replay displays keep no history across rematches or restarts", () => {
  assert.equal(formatRemainingMatchTime(123_456.75, 300_000), "02:57");
  assert.equal(formatRemainingMatchTime(300_000, 300_000), "00:00");
  assert.equal(formatRemainingMatchTime(0, 300_000), "05:00");
  assert.equal(formatRemainingMatchTime(240_000, 300_000), "01:00");
  assert.equal(formatRemainingMatchTime(0, 300_000), "05:00");
  assert.equal(formatRemainingMatchTime(123_456.75, 300_000), "02:57");
});

test("frozen early end, fresh rematch and replay positions remain independent across calls", () => {
  const frozenFinal = Object.freeze({ time: 123_456.75, limit: 300_000 });
  assert.equal(remainingMatchTimeMs(frozenFinal.time, frozenFinal.limit), 176_543.25);
  assert.equal(remainingMatchTimeMs(300_000, 300_000), 0);
  assert.equal(remainingMatchTimeMs(0, 300_000), 300_000); // Fresh rematch.
  assert.equal(remainingMatchTimeMs(240_000, 300_000), 60_000); // Replay advances.
  assert.equal(remainingMatchTimeMs(0, 300_000), 300_000); // Replay restarts.
  assert.equal(remainingMatchTimeMs(30_000, 60_000), 30_000); // Supplied configuration.
  assert.equal(remainingMatchTimeMs(frozenFinal.time, frozenFinal.limit), 176_543.25);
  assert.deepEqual(frozenFinal, { time: 123_456.75, limit: 300_000 });
});

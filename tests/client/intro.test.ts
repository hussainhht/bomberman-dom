import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate as settle } from "node:timers/promises";
import {
  BEAT, createIntroMusic, ENDING_AT, ENDING_LEAD, LOOP_END, LOOP_START,
} from "../../src/client/audio/intro.js";

function fakeAudio() {
  const sources: Array<{ loop: boolean; loopStart: number; loopEnd: number; startArgs?: number[]; stopAt?: number }> = [];
  const context = {
    currentTime: 10,
    state: "suspended" as AudioContextState,
    destination: {} as AudioDestinationNode,
    allow: true,
    async resume() {
      if (!context.allow) throw new Error("blocked");
      context.state = "running";
    },
    createGain: () => ({
      connect() {},
      gain: { value: 1, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} },
    }) as unknown as GainNode,
    createBufferSource() {
      const source: (typeof sources)[number] & Record<string, unknown> = {
        loop: false, loopStart: 0, loopEnd: 0,
        connect() {},
        start(when: number, offset: number) { source.startArgs = [when, offset]; },
        stop(when: number) { source.stopAt = when; },
      };
      sources.push(source);
      return source as unknown as AudioBufferSourceNode;
    },
    decodeAudioData: async () => ({}) as AudioBuffer,
  };
  return { context, sources, intro: createIntroMusic(() => context, async () => new ArrayBuffer(0)) };
}

test("a burst of gestures starts one loop over the exact loop region", async () => {
  const { sources, intro } = fakeAudio();
  intro.play();
  intro.play();
  await settle();
  intro.play();
  assert.equal(sources.length, 1);
  assert.ok(sources[0]!.loop);
  assert.deepEqual([sources[0]!.loopStart, sources[0]!.loopEnd], [LOOP_START, LOOP_END]);
  assert.deepEqual(sources[0]!.startArgs, [10, LOOP_START]);
});

test("a refused start is retried by the next call without a second copy", async () => {
  const { context, sources, intro } = fakeAudio();
  context.allow = false;
  intro.play();
  await settle();
  assert.equal(context.state, "suspended");
  context.allow = true;
  intro.play();
  await settle();
  assert.equal(context.state, "running");
  assert.equal(sources.length, 1);
});

test("a failed load is retried", async () => {
  const { context, sources } = fakeAudio();
  let attempts = 0;
  const intro = createIntroMusic(() => context, async () => {
    if (!attempts++) throw new Error("offline");
    return new ArrayBuffer(0);
  });
  intro.play();
  await settle();
  intro.play();
  await settle();
  assert.equal(sources.length, 1);
});

test("finish ends on a grid line, once", async () => {
  // Bar line close enough; otherwise the next beat.
  for (const [elapsed, at] of [[2, 4 * BEAT], [0.5, BEAT], [1.5, 4 * BEAT], [33, 50 * BEAT]] as const) {
    const { context, sources, intro } = fakeAudio();
    intro.play();
    await settle();
    context.currentTime = 10 + elapsed;
    intro.finish();
    intro.finish();
    assert.equal(sources.length, 2);
    const line = 10 + at;
    assert.ok(line - context.currentTime <= 1.2);
    assert.ok(Math.abs(sources[0]!.stopAt! - line) < 1e-9, `loop stops at ${sources[0]!.stopAt} for ${elapsed}`);
    assert.equal(sources[1]!.loop, false);
    assert.ok(Math.abs(sources[1]!.startArgs![0]! - (line - ENDING_LEAD)) < 1e-9);
    assert.equal(sources[1]!.startArgs![1], ENDING_AT);
  }
});

test("play after finish silences the ending and loops again", async () => {
  const { context, sources, intro } = fakeAudio();
  intro.play();
  await settle();
  intro.finish();
  context.currentTime = 11;
  intro.play();
  assert.equal(sources.length, 3);
  assert.ok(sources[1]!.stopAt! <= 11.03);
  assert.ok(sources[2]!.loop);
});

test("stop or finish during loading stays silent", async () => {
  for (const end of ["stop", "finish"] as const) {
    const { sources, intro } = fakeAudio();
    intro.finish();
    intro.play();
    intro[end]();
    await settle();
    assert.equal(sources.length, 0);
  }
});

test("missing Web Audio stays silent", () => {
  const intro = createIntroMusic(() => { throw new ReferenceError("AudioContext"); });
  intro.play();
  intro.finish();
  intro.stop();
});

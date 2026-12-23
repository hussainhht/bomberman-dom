import assert from "node:assert/strict";
import test from "node:test";
import { createIntroMusic } from "../../src/client/audio/intro.js";

test("entry gestures share one loop and a late play rejection cannot stop a new loop", async () => {
  const attempts: Array<{ reject(): void; paused: boolean; loop: boolean }> = [];
  const intro = createIntroMusic(() => {
    let reject!: () => void;
    const playback = new Promise<void>((_, fail) => { reject = () => fail(new Error("blocked")); });
    const track = {
      volume: 1, paused: false, loop: false, reject,
      play: () => playback, pause: () => { track.paused = true; },
    };
    attempts.push(track);
    return track;
  });
  intro.play();
  intro.play();
  assert.equal(attempts.length, 1);
  assert.ok(attempts[0]!.loop);
  intro.stop();
  assert.ok(attempts[0]!.paused);
  intro.play();
  attempts[0]!.reject();
  await Promise.resolve();
  intro.play();
  assert.equal(attempts.length, 2);
  assert.ok(attempts[1]!.loop);
  attempts[1]!.reject();
  await Promise.resolve();
  intro.play();
  assert.equal(attempts.length, 3);
  intro.stop();
  assert.ok(attempts[2]!.paused);
});

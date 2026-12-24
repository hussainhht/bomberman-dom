import assert from "node:assert/strict";
import test from "node:test";
import { padDirection } from "../../src/client/input/touch.js";
import {
  createInputController, gameplayKey,
  type CommandDestination, type Direction, type InputStatus, type KeyTransition, type RefreshScheduler,
} from "../../src/client/input/controller.js";

class ManualScheduler implements RefreshScheduler {
  now = 0;
  tasks = new Map<number, { at: number; callback: () => void }>();
  next = 0;
  after(delay: number, callback: () => void) {
    const id = ++this.next;
    this.tasks.set(id, { at: this.now + delay, callback });
    return () => { this.tasks.delete(id); };
  }
  advance(ms: number) {
    this.now += ms;
    // One delivery turn at the supplied time, including deliberately late turns.
    for (const [id, task] of [...this.tasks]) {
      if (task.at <= this.now && this.tasks.delete(id)) task.callback();
    }
  }
}

function key(code: string, overrides: Partial<KeyTransition> = {}): KeyTransition {
  return {
    type: "keydown", code, key: code, location: 0, repeat: false,
    isComposing: false, altKey: false, ctrlKey: false, metaKey: false, ...overrides,
  };
}

function fixture() {
  const clock = new ManualScheduler();
  const sent: string[] = [];
  const statuses: InputStatus[] = [];
  const destinations = new Map<string, { usable: boolean }>();
  function destination(name = "A", combat = true): CommandDestination {
    const availability = { usable: true };
    destinations.set(name, availability);
    return {
      contextId: name,
      combat, usable: () => availability.usable,
      commands: {
        move: (direction, seq) => { sent.push(`${name}:${direction}:${seq}`); },
        bomb: () => { sent.push(`${name}:bomb`); },
      },
    };
  }
  const input = createInputController({ destination: destination(), scheduler: clock, onStatus: status => { statuses.push(status); } });
  input.setFocused(true);
  return { input, clock, sent, statuses, destination, destinations };
}

test("a thumb can steer, stop at center and plant one bomb with another finger", () => {
  const { input, sent, clock } = fixture();
  input.pointerDown(1, padDirection(-0.8, 0.1));
  input.pointerDown(2, "bomb");
  input.pointerDown(2, "bomb");
  input.pointerMove(2, "down");
  clock.advance(110);
  input.pointerMove(1, padDirection(0.2, -0.6));
  input.pointerUp(2);
  input.pointerMove(1, padDirection(0, 0.1));
  input.pointerMove(1, padDirection(0, 1));
  input.pointerMove(1, padDirection(1.3, 0));
  input.pointerMove(1, padDirection(0.9, 0.1));
  input.pointerUp(1);
  input.pointerUp(1);
  assert.deepEqual(sent, ["A:left:1", "A:bomb", "A:left:2", "A:up:3", "A:none:4", "A:down:5", "A:none:6", "A:right:7", "A:none:8"]);
  assert.equal(clock.tasks.size, 0);
});

test("touch respects resets, scene changes, keyboard priority and lobby restrictions", () => {
  const { input, sent, clock, destination } = fixture();
  input.handle(key("KeyW"));
  input.pointerDown(1, "right");
  input.pointerUp(1);
  input.pointerDown(2, "left");
  input.setFocused(false);
  input.pointerDown(3, "bomb");
  input.setFocused(true);
  input.pointerMove(2, "down");
  input.pointerDown(4, "right");
  input.replaceDestination(destination("B", false));
  input.pointerMove(4, "left");
  input.pointerDown(5, "bomb");
  input.pointerDown(6, "up");
  input.reset();
  input.pointerMove(6, "right");
  clock.advance(200);
  assert.deepEqual(sent, ["A:up:1", "A:right-up:2", "A:up:3", "A:left-up:4", "A:none:5", "A:right:6", "A:none:7", "B:up:1", "B:none:2"]);
  assert.equal(clock.tasks.size, 0);
});

test("physical mapping wins, with only the Approved missing/Unidentified-code key fallback", () => {
  const expected: Record<string, Direction | "bomb"> = {
    KeyW: "up", KeyA: "left", KeyS: "down", KeyD: "right",
    ArrowUp: "up", ArrowLeft: "left", ArrowDown: "down", ArrowRight: "right", Space: "bomb",
  };
  for (const [code, intention] of Object.entries(expected)) {
    assert.equal(gameplayKey(key(code, { key: "unrelated" }))?.intention, intention);
  }
  for (const code of ["", "Unidentified"]) {
    for (const [value, intention] of [["w", "up"], ["W", "up"], ["A", "left"], ["s", "down"], ["D", "right"],
      ["ArrowUp", "up"], ["ArrowLeft", "left"], ["ArrowDown", "down"], ["ArrowRight", "right"], [" ", "bomb"]]) {
      assert.equal(gameplayKey(key(code, { key: value! }))?.intention, intention);
    }
    assert.equal(gameplayKey(key(code, { key: "Spacebar" })), null);
    assert.equal(gameplayKey(key(code, { key: "constructor" })), null);
  }
  assert.equal(gameplayKey(key("KeyZ", { key: "w" })), null);
  assert.equal(gameplayKey(key("Numpad8", { key: "ArrowUp" })), null);
});

test("two axes make a diagonal; opposing keys keep the newer one and a release falls back", () => {
  const { input, sent, clock } = fixture();
  input.handle(key("KeyW"));
  input.handle(key("KeyS"));
  input.handle(key("KeyD"));
  input.handle(key("KeyW", { repeat: true }));
  input.handle(key("KeyW")); // Duplicate identity, even without a repeat flag.
  input.handle(key("KeyD", { type: "keyup" }));
  input.handle(key("KeyS", { type: "keyup" }));
  input.handle(key("KeyW", { type: "keyup" }));
  assert.deepEqual(sent, ["A:up:1", "A:down:2", "A:right-down:3", "A:down:4", "A:up:5", "A:none:6"]);
  assert.equal(clock.tasks.size, 0);
  input.dispose();
});

test("separate aliases of one direction retain physical priority and release independently", () => {
  const { input, sent } = fixture();
  input.handle(key("KeyW"));
  input.handle(key("KeyA"));
  input.handle(key("ArrowUp"));
  input.handle(key("ArrowUp", { type: "keyup" }));
  input.handle(key("KeyA", { type: "keyup" }));
  input.handle(key("KeyW", { type: "keyup" }));
  assert.deepEqual(sent, ["A:up:1", "A:left-up:2", "A:up-left:3", "A:left-up:4", "A:up:5", "A:none:6"]);
  sent.length = 0;
  input.handle(key("KeyW"));
  input.handle(key("ArrowUp"));
  input.handle(key("KeyW", { type: "keyup" }));
  assert.deepEqual(sent, ["A:up:7"]);
  input.handle(key("ArrowUp", { type: "keyup" }));
  assert.deepEqual(sent, ["A:up:7", "A:none:8"]);
  input.dispose();
});

test("fallback identities distinguish aliases and normalize WASD case across release", () => {
  const { input, sent } = fixture();
  input.handle(key("Unidentified", { key: "W" }));
  input.handle(key("Unidentified", { key: "ArrowRight" }));
  input.handle(key("Unidentified", { key: "ArrowRight", type: "keyup" }));
  input.handle(key("Unidentified", { key: "w", type: "keyup" }));
  assert.deepEqual(sent, ["A:up:1", "A:right-up:2", "A:up:3", "A:none:4"]);
  input.dispose();
});

test("one bomb per fresh Space press, without periodic refresh or movement priority changes", () => {
  const { input, sent, clock } = fixture();
  input.handle(key("KeyW"));
  input.handle(key("Space"));
  for (let i = 0; i < 5; i++) input.handle(key("Space", { repeat: true }));
  input.handle(key("Space"));
  clock.advance(100);
  assert.deepEqual(sent, ["A:up:1", "A:bomb", "A:up:2"]);
  input.handle(key("Space", { type: "keyup" }));
  input.handle(key("Space"));
  input.handle(key("KeyW", { type: "keyup" }));
  clock.advance(1000);
  assert.deepEqual(sent, ["A:up:1", "A:bomb", "A:up:2", "A:bomb", "A:none:3"]);
  input.dispose();
});

test("100-ms refresh uses one timer; late delivery sends once and starts a new interval", () => {
  const { input, sent, clock } = fixture();
  clock.advance(1000);
  assert.deepEqual(sent, []);
  input.handle(key("KeyW"));
  assert.deepEqual(sent, ["A:up:1"]);
  assert.equal(clock.tasks.size, 1);
  clock.advance(99);
  assert.equal(sent.length, 1);
  clock.advance(1);
  assert.equal(sent.length, 2);
  assert.equal(sent.at(-1), "A:up:2");
  input.handle(key("ArrowUp"));
  assert.equal(clock.tasks.size, 1);
  clock.advance(1000);
  assert.equal(sent.length, 3);
  assert.equal(sent.at(-1), "A:up:3");
  assert.equal(clock.tasks.size, 1);
  clock.advance(99);
  assert.equal(sent.length, 3);
  clock.advance(1);
  assert.equal(sent.length, 4);
  assert.equal(sent.at(-1), "A:up:4");
  input.handle(key("KeyD"));
  assert.equal(sent.at(-1), "A:right-up:5");
  assert.equal(clock.tasks.size, 1);
  input.setFocused(false);
  assert.equal(sent.at(-1), "A:none:6");
  assert.equal(clock.tasks.size, 0);
  clock.advance(5000);
  assert.equal(sent.length, 6);
  input.dispose();
});

test("text, composition, and browser shortcuts stop input without consuming native keys", () => {
  for (const suppression of ["text", "composing", "altKey", "ctrlKey", "metaKey"] as const) {
    const { input, sent, clock } = fixture();
    input.handle(key("KeyW"));
    const event = key("KeyD", suppression === "composing" ? { isComposing: true }
      : suppression === "text" ? {} : { [suppression]: true });
    assert.equal(input.handle(event, suppression === "text"), false);
    assert.deepEqual(sent, ["A:up:1", "A:none:2"]);
    assert.equal(clock.tasks.size, 0);
    assert.equal(input.handle(key("Space", { ctrlKey: true })), false);
    assert.equal(input.handle(key("KeyW", { repeat: true })), true);
    assert.deepEqual(sent, ["A:up:1", "A:none:2"]);
    input.handle(key("KeyW", { type: "keyup", ctrlKey: true }), true);
    input.handle(key("KeyW"));
    assert.equal(sent.at(-1), "A:up:3");
    input.dispose();
  }
});

test("composition lifetime and release bookkeeping cannot revive old movement or Space", () => {
  const { input, sent, clock } = fixture();
  input.handle(key("KeyW"));
  input.handle(key("Space"));
  input.setComposing(true);
  input.handle(key("KeyW", { type: "keyup", isComposing: true }));
  input.handle(key("Space", { type: "keyup", isComposing: true }));
  assert.equal(input.handle(key("KeyD")), false);
  input.setComposing(false);
  assert.equal(clock.tasks.size, 0);
  input.handle(key("KeyW", { repeat: true }));
  input.handle(key("Space", { repeat: true }));
  assert.deepEqual(sent, ["A:up:1", "A:bomb", "A:none:2"]);
  input.handle(key("Space", { type: "keyup" }));
  input.handle(key("Space"));
  assert.equal(sent.at(-1), "A:bomb");
  input.dispose();
});

test("reset/focus return is neutral; fresh presses work even when a keyup was lost off-scope", () => {
  const { input, sent, clock } = fixture();
  input.handle(key("KeyA"));
  input.handle(key("Space"));
  input.handle(key("", { type: "reset" }));
  assert.equal(clock.tasks.size, 0);
  input.setFocused(true);
  input.handle(key("KeyA", { repeat: true }));
  input.handle(key("Space", { repeat: true }));
  clock.advance(1000);
  assert.deepEqual(sent, ["A:left:1", "A:bomb", "A:none:2"]);
  input.handle(key("KeyA"));
  input.handle(key("Space"));
  assert.deepEqual(sent.slice(-2), ["A:left:3", "A:bomb"]);
  input.dispose();
});

test("disabling and re-enabling controls never restores keys or queues intentions", () => {
  const { input, sent, clock } = fixture();
  input.handle(key("KeyW"));
  input.setEnabled(false);
  assert.equal(input.handle(key("Space")), false);
  input.handle(key("KeyW", { type: "keyup" }));
  clock.advance(1000);
  input.setEnabled(true);
  input.handle(key("KeyW", { repeat: true }));
  input.handle(key("Space", { repeat: true }));
  assert.deepEqual(sent, ["A:up:1", "A:none:2"]);
  input.handle(key("KeyD"));
  assert.equal(sent.at(-1), "A:right:3");
  input.dispose();
});

test("context replacement stops the old usable destination and invalidates a queued callback", () => {
  const { input, sent, clock, destination } = fixture();
  input.handle(key("KeyW"));
  const stale = [...clock.tasks.values()][0]!.callback;
  input.replaceDestination(destination("B"));
  stale();
  input.handle(key("KeyW", { repeat: true }));
  input.handle(key("Space", { repeat: true }));
  assert.deepEqual(sent, ["A:up:1", "A:none:2"]);
  assert.equal(clock.tasks.size, 0);
  input.handle(key("KeyD"));
  clock.advance(100);
  assert.deepEqual(sent.slice(-2), ["B:right:1", "B:right:2"]);
  input.dispose();
  assert.equal(sent.at(-1), "B:none:3");
});

test("unusable old destinations receive no queued stop or later replay", () => {
  const { input, sent, clock, destinations, destination } = fixture();
  input.handle(key("KeyW"));
  const old = destinations.get("A")!;
  old.usable = false;
  clock.advance(100);
  assert.deepEqual(sent, ["A:up:1"]);
  assert.equal(clock.tasks.size, 0);
  input.handle(key("Space"));
  old.usable = true;
  input.reset();
  assert.deepEqual(sent, ["A:up:1"]);
  old.usable = false;
  input.replaceDestination(destination("B"));
  input.handle(key("KeyD"));
  assert.deepEqual(sent, ["A:up:1", "B:right:1"]);
  input.dispose();
});

test("combat gating permits movement while suppressing bombs and stale held presses", () => {
  const { input, sent, destination } = fixture();
  input.replaceDestination(destination("walking", false));
  assert.equal(input.handle(key("Space")), false);
  input.handle(key("KeyD"));
  input.replaceDestination(destination("combat", true));
  input.handle(key("Space", { repeat: true }));
  assert.deepEqual(sent, ["walking:right:1", "walking:none:2"]);
  input.handle(key("Space", { type: "keyup" }));
  input.handle(key("Space"));
  assert.equal(sent.at(-1), "combat:bomb");
  input.dispose();
});

test("disposal is idempotent, cancels refreshes, sends one old stop, and ignores late work", () => {
  const { input, sent, clock, destination, statuses } = fixture();
  input.handle(key("KeyW"));
  const stale = [...clock.tasks.values()][0]!.callback;
  input.dispose();
  const observations = statuses.length;
  input.dispose();
  stale();
  input.handle(key("Space"));
  input.setFocused(true);
  input.setEnabled(true);
  input.replaceDestination(destination("B"));
  input.reset();
  clock.advance(1000);
  assert.deepEqual(sent, ["A:up:1", "A:none:2"]);
  assert.equal(statuses.length, observations);
  assert.equal(clock.tasks.size, 0);
});

test("movement sequence counters are scoped to context; switching contexts does not leak counters", () => {
  const { input, sent, clock, destination } = fixture();
  // Context A
  input.handle(key("KeyW"));
  clock.advance(100);
  assert.deepEqual(sent, ["A:up:1", "A:up:2"]);

  // Switch to Context B: stops A with A's sequence (3), starts B fresh
  input.replaceDestination(destination("B"));
  assert.equal(sent.at(-1), "A:none:3");

  input.handle(key("KeyD"));
  clock.advance(100);
  assert.deepEqual(sent.slice(-2), ["B:right:1", "B:right:2"]);

  // Switch back to Context A: stops B with B's sequence (3), A continues from 3 -> 4
  input.replaceDestination(destination("A"));
  assert.equal(sent.at(-1), "B:none:3");

  input.handle(key("KeyS"));
  assert.equal(sent.at(-1), "A:down:4");

  input.dispose();
  assert.equal(sent.at(-1), "A:none:5");
});

test("focus loss increments sequence on stop; regaining focus continues without resetting counter", () => {
  const { input, sent } = fixture();
  input.handle(key("KeyA"));
  assert.deepEqual(sent, ["A:left:1"]);

  // Blur / lost focus
  input.setFocused(false);
  assert.deepEqual(sent, ["A:left:1", "A:none:2"]);

  // Focus return: neutral
  input.setFocused(true);
  assert.equal(sent.length, 2);

  // New press in the same context uses next sequence (3)
  input.handle(key("KeyD"));
  assert.deepEqual(sent, ["A:left:1", "A:none:2", "A:right:3"]);

  input.dispose();
  assert.equal(sent.at(-1), "A:none:4");
});

test("retireContext cleans up context counter", () => {
  const { input, sent, destination } = fixture();
  input.handle(key("KeyW"));
  assert.deepEqual(sent, ["A:up:1"]);
  input.reset();
  assert.deepEqual(sent, ["A:up:1", "A:none:2"]);

  // Retire context A
  input.retireContext("A");

  // Subsequent move in fresh A starts from 1
  input.handle(key("KeyW"));
  assert.deepEqual(sent, ["A:up:1", "A:none:2", "A:up:1"]);

  input.dispose();
});

test("retiring a held context before a route change cancels refresh and cannot recreate its counter", () => {
  const { input, sent, clock, destination } = fixture();
  input.handle(key("KeyW"));
  const staleRefresh = [...clock.tasks.values()][0]!.callback;

  // Session transitions retire the old game before the new view replaces it.
  input.retireContext("A");
  input.replaceDestination(destination("B"));
  staleRefresh();
  assert.equal(clock.tasks.size, 0);
  assert.deepEqual(sent, ["A:up:1"]);

  input.replaceDestination(destination("A"));
  input.handle(key("KeyD"));
  assert.equal(sent.at(-1), "A:right:1");
  input.dispose();
});

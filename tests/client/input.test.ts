import assert from "node:assert/strict";
import test from "node:test";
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
      combat, usable: () => availability.usable,
      commands: { move: direction => { sent.push(`${name}:${direction}`); }, bomb: () => { sent.push(`${name}:bomb`); } },
    };
  }
  const input = createInputController({ destination: destination(), scheduler: clock, onStatus: status => { statuses.push(status); } });
  input.setFocused(true);
  return { input, clock, sent, statuses, destination, destinations };
}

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

test("newest fresh direction wins; opposing keys and release fallback never emit diagonals", () => {
  const { input, sent, clock } = fixture();
  input.handle(key("KeyW"));
  input.handle(key("KeyS"));
  input.handle(key("KeyD"));
  input.handle(key("KeyW", { repeat: true }));
  input.handle(key("KeyW")); // Duplicate identity, even without a repeat flag.
  input.handle(key("KeyD", { type: "keyup" }));
  input.handle(key("KeyS", { type: "keyup" }));
  input.handle(key("KeyW", { type: "keyup" }));
  assert.deepEqual(sent, ["A:up", "A:down", "A:right", "A:down", "A:up", "A:none"]);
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
  assert.deepEqual(sent, ["A:up", "A:left", "A:up", "A:left", "A:up", "A:none"]);
  sent.length = 0;
  input.handle(key("KeyW"));
  input.handle(key("ArrowUp"));
  input.handle(key("KeyW", { type: "keyup" }));
  assert.deepEqual(sent, ["A:up"]);
  input.handle(key("ArrowUp", { type: "keyup" }));
  assert.deepEqual(sent, ["A:up", "A:none"]);
  input.dispose();
});

test("fallback identities distinguish aliases and normalize WASD case across release", () => {
  const { input, sent } = fixture();
  input.handle(key("Unidentified", { key: "W" }));
  input.handle(key("Unidentified", { key: "ArrowRight" }));
  input.handle(key("Unidentified", { key: "ArrowRight", type: "keyup" }));
  input.handle(key("Unidentified", { key: "w", type: "keyup" }));
  assert.deepEqual(sent, ["A:up", "A:right", "A:up", "A:none"]);
  input.dispose();
});

test("one bomb per fresh Space press, without periodic refresh or movement priority changes", () => {
  const { input, sent, clock } = fixture();
  input.handle(key("KeyW"));
  input.handle(key("Space"));
  for (let i = 0; i < 5; i++) input.handle(key("Space", { repeat: true }));
  input.handle(key("Space"));
  clock.advance(100);
  assert.deepEqual(sent, ["A:up", "A:bomb", "A:up"]);
  input.handle(key("Space", { type: "keyup" }));
  input.handle(key("Space"));
  input.handle(key("KeyW", { type: "keyup" }));
  clock.advance(1000);
  assert.deepEqual(sent, ["A:up", "A:bomb", "A:up", "A:bomb", "A:none"]);
  input.dispose();
});

test("100-ms refresh uses one timer; late delivery sends once and starts a new interval", () => {
  const { input, sent, clock } = fixture();
  clock.advance(1000);
  assert.deepEqual(sent, []);
  input.handle(key("KeyW"));
  assert.deepEqual(sent, ["A:up"]);
  assert.equal(clock.tasks.size, 1);
  clock.advance(99);
  assert.equal(sent.length, 1);
  clock.advance(1);
  assert.equal(sent.length, 2);
  input.handle(key("ArrowUp"));
  assert.equal(clock.tasks.size, 1);
  clock.advance(1000);
  assert.equal(sent.length, 3);
  assert.equal(clock.tasks.size, 1);
  clock.advance(99);
  assert.equal(sent.length, 3);
  clock.advance(1);
  assert.equal(sent.length, 4);
  input.handle(key("KeyD"));
  assert.equal(sent.at(-1), "A:right");
  assert.equal(clock.tasks.size, 1);
  input.setFocused(false);
  assert.equal(sent.at(-1), "A:none");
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
    assert.deepEqual(sent, ["A:up", "A:none"]);
    assert.equal(clock.tasks.size, 0);
    assert.equal(input.handle(key("Space", { ctrlKey: true })), false);
    assert.equal(input.handle(key("KeyW", { repeat: true })), true);
    assert.deepEqual(sent, ["A:up", "A:none"]);
    input.handle(key("KeyW", { type: "keyup", ctrlKey: true }), true);
    input.handle(key("KeyW"));
    assert.equal(sent.at(-1), "A:up");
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
  assert.deepEqual(sent, ["A:up", "A:bomb", "A:none"]);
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
  assert.deepEqual(sent, ["A:left", "A:bomb", "A:none"]);
  input.handle(key("KeyA"));
  input.handle(key("Space"));
  assert.deepEqual(sent.slice(-2), ["A:left", "A:bomb"]);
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
  assert.deepEqual(sent, ["A:up", "A:none"]);
  input.handle(key("KeyD"));
  assert.equal(sent.at(-1), "A:right");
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
  assert.deepEqual(sent, ["A:up", "A:none"]);
  assert.equal(clock.tasks.size, 0);
  input.handle(key("KeyD"));
  clock.advance(100);
  assert.deepEqual(sent.slice(-2), ["B:right", "B:right"]);
  input.dispose();
  assert.equal(sent.at(-1), "B:none");
});

test("unusable old destinations receive no queued stop or later replay", () => {
  const { input, sent, clock, destinations, destination } = fixture();
  input.handle(key("KeyW"));
  const old = destinations.get("A")!;
  old.usable = false;
  clock.advance(100);
  assert.deepEqual(sent, ["A:up"]);
  assert.equal(clock.tasks.size, 0);
  input.handle(key("Space"));
  old.usable = true;
  input.reset();
  assert.deepEqual(sent, ["A:up"]);
  old.usable = false;
  input.replaceDestination(destination("B"));
  input.handle(key("KeyD"));
  assert.deepEqual(sent, ["A:up", "B:right"]);
  input.dispose();
});

test("combat gating permits movement while suppressing bombs and stale held presses", () => {
  const { input, sent, destination } = fixture();
  input.replaceDestination(destination("walking", false));
  assert.equal(input.handle(key("Space")), false);
  input.handle(key("KeyD"));
  input.replaceDestination(destination("combat", true));
  input.handle(key("Space", { repeat: true }));
  assert.deepEqual(sent, ["walking:right", "walking:none"]);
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
  assert.deepEqual(sent, ["A:up", "A:none"]);
  assert.equal(statuses.length, observations);
  assert.equal(clock.tasks.size, 0);
});

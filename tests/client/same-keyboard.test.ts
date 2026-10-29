import assert from "node:assert/strict";
import test from "node:test";
import {
  createInputController, gameplayKey,
  type CommandDestination, type KeyTransition, type RefreshScheduler,
} from "../../src/client/input/controller.js";
import { localTestKeys, partnerTestKeys } from "../../src/client/testing/same-keyboard.js";

class ManualScheduler implements RefreshScheduler {
  now = 0;
  tasks = new Map<number, { at: number; callback: () => void }>();
  next = 0;
  after(delay: number, callback: () => void) {
    const id = ++this.next;
    this.tasks.set(id, { at: this.now + delay, callback });
    return () => { this.tasks.delete(id); };
  }
}

function key(code: string, overrides: Partial<KeyTransition> = {}): KeyTransition {
  return {
    type: "keydown", code, key: code, location: 0, repeat: false,
    isComposing: false, altKey: false, ctrlKey: false, metaKey: false, ...overrides,
  };
}

function seat(name: string, sent: string[], keys: typeof localTestKeys) {
  const destination: CommandDestination = {
    contextId: name,
    combat: true,
    usable: () => true,
    commands: {
      move: (direction, seq) => { sent.push(`${direction}:${seq}`); },
      bomb: () => { sent.push("bomb"); },
    },
  };
  const controller = createInputController({
    destination,
    scheduler: new ManualScheduler(),
    keys,
  });
  controller.setFocused(true);
  return controller;
}

test("same-keyboard seats use separate keys and do not clear each other", () => {
  assert.equal(gameplayKey(key("ArrowUp"), localTestKeys), null);
  assert.equal(gameplayKey(key("KeyW"), localTestKeys)?.intention, "up");
  assert.equal(gameplayKey(key("Space"), localTestKeys)?.intention, "bomb");
  assert.equal(gameplayKey(key("ArrowDown"), partnerTestKeys)?.intention, "down");
  assert.equal(gameplayKey(key("Enter"), partnerTestKeys)?.intention, "bomb");
  assert.equal(gameplayKey(key("KeyW"), partnerTestKeys), null);
  assert.equal(gameplayKey(key("ArrowUp"))?.intention, "up");

  const localSent: string[] = [];
  const partnerSent: string[] = [];
  const local = seat("local", localSent, localTestKeys);
  const partner = seat("partner", partnerSent, partnerTestKeys);

  assert.equal(local.handle(key("KeyW")), true);
  assert.equal(partner.handle(key("KeyW")), false);
  assert.deepEqual(localSent, ["up:1"]);
  assert.deepEqual(partnerSent, []);

  assert.equal(partner.handle(key("ArrowDown")), true);
  assert.equal(local.handle(key("ArrowDown")), false);
  assert.deepEqual(localSent, ["up:1"]);
  assert.deepEqual(partnerSent, ["down:1"]);

  assert.equal(local.handle(key("Space")), true);
  assert.equal(partner.handle(key("Enter")), true);
  assert.equal(localSent.at(-1), "bomb");
  assert.equal(partnerSent.at(-1), "bomb");
});

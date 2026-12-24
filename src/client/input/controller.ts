import { combineHeadings, headingsOf, type Direction, type Heading } from "../../game/movement.js";
import { defaultSettings, gameplayKeyMap } from "./settings.js";

// Local command boundary, not a wire message, request allocator, or simulation.
export type { Direction } from "../../game/movement.js";
export interface IntentionCommands {
  move(direction: Direction, inputSeq: number): void;
  bomb(): void;
  /** Present only where the character can use one, so the key stays free elsewhere. */
  ability?(): void;
}
export interface CommandDestination {
  contextId?: string | undefined;
  commands: IntentionCommands;
  usable(): boolean;
  combat: boolean;
}
export interface RefreshScheduler {
  after(delayMs: number, callback: () => void): () => void;
}
export interface KeyTransition {
  type: "keydown" | "keyup" | "reset";
  code: string;
  key: string;
  location: number;
  repeat: boolean;
  isComposing: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}
export interface InputStatus {
  direction: Direction;
  focused: boolean;
  enabled: boolean;
  composing: boolean;
  combat: boolean;
  usable: boolean;
  inputSeq: number;
}

/** One press, one request. Never repeated by a held key. */
type Press = "bomb" | "ability";
export type GameplayIntention = Heading | Press;
const isPress = (intention: Direction | Press): intention is Press => intention === "bomb" || intention === "ability";
export interface GameplayKeyMap {
  physical: Readonly<Record<string, GameplayIntention>>;
  fallback: Readonly<Record<string, GameplayIntention>>;
}

export const standardKeyMap = gameplayKeyMap(defaultSettings());

export function gameplayKey(
  input: Pick<KeyTransition, "code" | "key" | "location">,
  map: GameplayKeyMap = standardKeyMap,
) {
  const fallback = !input.code || input.code === "Unidentified";
  const key = fallback && /^[a-z]$/i.test(input.key) ? input.key.toLowerCase() : input.key;
  const name = fallback ? key : input.code;
  const mapping = fallback ? map.fallback : map.physical;
  // Own-property lookup keeps names such as "constructor" from becoming keys.
  if (!Object.hasOwn(mapping, name)) return null;
  return { id: `${fallback ? "key" : "code"}:${name}:${input.location}`, intention: mapping[name]! };
}

export type InputController = ReturnType<typeof createInputController>;

export function createInputController({
  destination: initialDestination,
  scheduler,
  onStatus = () => {},
  keys = standardKeyMap,
}: {
  destination: CommandDestination;
  scheduler: RefreshScheduler;
  onStatus?: (status: InputStatus) => void;
  keys?: GameplayKeyMap;
}) {
  let destination = initialDestination;
  let keyMap = keys;
  const held = new Map<string, Direction | Press>();
  const contextSeqs = new Map<string, number>();
  let direction: Direction = "none";
  let focused = false;
  let enabled = true;
  let composing = false;
  let disposed = false;
  let generation = 0;
  let cancelRefresh: (() => void) | null = null;

  function contextKey(target: CommandDestination): string {
    return target.contextId ?? "default";
  }
  function allocateSeq(target: CommandDestination): number {
    const key = contextKey(target);
    const current = contextSeqs.get(key) ?? 0;
    if (current >= Number.MAX_SAFE_INTEGER) {
      throw new RangeError("Movement input sequence safe integer overflow");
    }
    const next = current + 1;
    contextSeqs.set(key, next);
    return next;
  }
  function currentSeq(target: CommandDestination): number {
    return contextSeqs.get(contextKey(target)) ?? 0;
  }

  const active = () => !disposed && focused && enabled && !composing && destination.usable();
  const report = () => {
    if (!disposed) {
      onStatus({
        direction,
        focused,
        enabled,
        composing,
        combat: destination.combat,
        usable: destination.usable(),
        inputSeq: currentSeq(destination),
      });
    }
  };
  function cancel() {
    generation++;
    cancelRefresh?.();
    cancelRefresh = null;
  }
  function armRefresh() {
    const epoch = generation;
    const target = destination;
    cancelRefresh = scheduler.after(100, () => {
      if (disposed || epoch !== generation || target !== destination) return;
      cancelRefresh = null;
      if (!active()) { reset(); return; }
      if (direction === "none") return;
      const seq = allocateSeq(target);
      target.commands.move(direction, seq);
      // Re-arm relative to delivery, without replaying elapsed refresh intervals.
      if (!disposed && epoch === generation && active()) armRefresh();
      report();
    });
  }
  function reset() {
    const oldDirection = direction;
    const target = destination;
    cancel();
    held.clear();
    direction = "none";
    if (oldDirection !== "none" && target.usable()) {
      const seq = allocateSeq(target);
      target.commands.move("none", seq);
    }
    report();
  }
  const accepts = (intention: Direction | Press) =>
    !isPress(intention) || (destination.combat && (intention === "bomb" || destination.commands.ability !== undefined));
  function press(intention: Press) {
    if (intention === "bomb") destination.commands.bomb();
    else destination.commands.ability?.();
  }
  function updateDirection() {
    // Two held keys on different axes make a diagonal. Opposite keys keep the newer one.
    const headings = [...held.values()].reverse().flatMap(value => isPress(value) ? [] : headingsOf(value));
    const newest = headings[0];
    const next = newest ? headings.map(older => combineHeadings(newest, older)).find(pair => pair !== newest) ?? newest : "none";
    if (next === direction) return;
    cancel();
    direction = next;
    const epoch = generation;
    const seq = allocateSeq(destination);
    destination.commands.move(direction, seq);
    if (epoch === generation && active() && direction !== "none") armRefresh();
    report();
  }

  return {
    // A pointer owns one press. Sliding can change direction, never plant a
    // bomb or restore a press that was cleared by a menu or scene change.
    pointerDown(pointerId: number, intention: Direction | Press) {
      const id = `pointer:${pointerId}`;
      if (!active() || held.has(id) || !accepts(intention)) return;
      held.set(id, intention);
      if (isPress(intention)) press(intention);
      else updateDirection();
    },
    pointerMove(pointerId: number, next: Direction) {
      const id = `pointer:${pointerId}`;
      const previous = held.get(id);
      if (previous === undefined || isPress(previous) || previous === next || !active()) return;
      held.delete(id);
      held.set(id, next);
      updateDirection();
    },
    pointerUp(pointerId: number) {
      if (!held.delete(`pointer:${pointerId}`)) return;
      if (active()) updateDirection();
      else reset();
    },
    handle(input: KeyTransition, editable = false): boolean {
      if (disposed) return false;
      if (input.type === "reset") {
        focused = false;
        composing = false;
        reset();
        return false;
      }
      const key = gameplayKey(input, keyMap);
      const suppressed = editable || input.isComposing || input.altKey || input.ctrlKey || input.metaKey || !active();
      // Releases are always observed, even with modifiers or while suppressed.
      if (input.type === "keyup") {
        if (key) held.delete(key.id);
        if (suppressed) reset();
        else updateDirection();
        return !suppressed && key !== null && accepts(key.intention);
      }
      if (suppressed) { reset(); return false; }
      if (!key || !accepts(key.intention)) return false;
      // A repeat after focus/reset never restores held input. A new non-repeat
      // keydown is a fresh press even if its previous keyup happened off-scope.
      if (input.repeat || held.has(key.id)) return true;
      held.set(key.id, key.intention);
      if (isPress(key.intention)) press(key.intention);
      else updateDirection();
      return true;
    },
    setFocused(value: boolean) {
      if (disposed || focused === value) return;
      focused = value;
      if (!value) { composing = false; reset(); }
      else report();
    },
    setEnabled(value: boolean) {
      if (disposed || enabled === value) return;
      enabled = value;
      reset();
    },
    setComposing(value: boolean) {
      if (disposed || composing === value) return;
      composing = value;
      if (value) reset();
      else report();
    },
    setKeys(next: GameplayKeyMap) {
      if (disposed) return;
      keyMap = next;
      reset();
    },
    replaceDestination(next: CommandDestination) {
      if (disposed) return;
      // Stop is sent to the old usable destination before it is retired.
      reset();
      destination = next;
      report();
    },
    retireContext(contextId: string) {
      if (destination.contextId === contextId) {
        cancel();
        held.clear();
        direction = "none";
      }
      contextSeqs.delete(contextId);
    },
    reset() { if (!disposed) reset(); },
    dispose() {
      if (disposed) return;
      try { reset(); }
      finally { disposed = true; cancel(); held.clear(); contextSeqs.clear(); }
    },
  };
}

// Local command boundary, not a wire message, request allocator, or simulation.
export type Direction = "up" | "down" | "left" | "right" | "none";
export interface IntentionCommands {
  move(direction: Direction): void;
  bomb(): void;
}
export interface CommandDestination {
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
}

const physicalKeys: Readonly<Record<string, Exclude<Direction, "none"> | "bomb">> = {
  KeyW: "up", KeyA: "left", KeyS: "down", KeyD: "right",
  ArrowUp: "up", ArrowLeft: "left", ArrowDown: "down", ArrowRight: "right", Space: "bomb",
};
const fallbackKeys: typeof physicalKeys = {
  w: "up", a: "left", s: "down", d: "right",
  ArrowUp: "up", ArrowLeft: "left", ArrowDown: "down", ArrowRight: "right", " ": "bomb",
};

export function gameplayKey(input: Pick<KeyTransition, "code" | "key" | "location">) {
  const fallback = !input.code || input.code === "Unidentified";
  const key = fallback && /^[WASD]$/i.test(input.key) ? input.key.toLowerCase() : input.key;
  const name = fallback ? key : input.code;
  const mapping = fallback ? fallbackKeys : physicalKeys;
  // Own-property lookup keeps names such as "constructor" from becoming keys.
  if (!Object.hasOwn(mapping, name)) return null;
  return { id: `${fallback ? "key" : "code"}:${name}:${input.location}`, intention: mapping[name]! };
}

export function createInputController({ destination: initialDestination, scheduler, onStatus = () => {} }: {
  destination: CommandDestination;
  scheduler: RefreshScheduler;
  onStatus?: (status: InputStatus) => void;
}) {
  let destination = initialDestination;
  const held = new Map<string, Exclude<Direction, "none"> | "bomb">();
  let direction: Direction = "none";
  let focused = false;
  let enabled = true;
  let composing = false;
  let disposed = false;
  let generation = 0;
  let cancelRefresh: (() => void) | null = null;

  const active = () => !disposed && focused && enabled && !composing && destination.usable();
  const report = () => {
    if (!disposed) onStatus({ direction, focused, enabled, composing, combat: destination.combat, usable: destination.usable() });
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
      target.commands.move(direction);
      // Re-arm relative to delivery, without replaying elapsed refresh intervals.
      if (!disposed && epoch === generation && active()) armRefresh();
    });
  }
  function reset() {
    const oldDirection = direction;
    const target = destination;
    cancel();
    held.clear();
    direction = "none";
    if (oldDirection !== "none" && target.usable()) target.commands.move("none");
    report();
  }
  function updateDirection() {
    const newest = [...held.values()].reverse().find(value => value !== "bomb") ?? "none";
    if (newest === direction) return;
    cancel();
    direction = newest;
    const epoch = generation;
    destination.commands.move(direction);
    if (epoch === generation && active() && direction !== "none") armRefresh();
    report();
  }

  return {
    handle(input: KeyTransition, editable = false): boolean {
      if (disposed) return false;
      if (input.type === "reset") {
        focused = false;
        composing = false;
        reset();
        return false;
      }
      const key = gameplayKey(input);
      const suppressed = editable || input.isComposing || input.altKey || input.ctrlKey || input.metaKey || !active();
      // Releases are always observed, even with modifiers or while suppressed.
      if (input.type === "keyup") {
        if (key) held.delete(key.id);
        if (suppressed) reset();
        else updateDirection();
        return !suppressed && key !== null && (key.intention !== "bomb" || destination.combat);
      }
      if (suppressed) { reset(); return false; }
      if (!key || (key.intention === "bomb" && !destination.combat)) return false;
      // A repeat after focus/reset never restores held input. A new non-repeat
      // keydown is a fresh press even if its previous keyup happened off-scope.
      if (input.repeat || held.has(key.id)) return true;
      held.set(key.id, key.intention);
      if (key.intention === "bomb") destination.commands.bomb();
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
    replaceDestination(next: CommandDestination) {
      if (disposed) return;
      // Stop is sent to the old usable destination before it is retired.
      reset();
      destination = next;
      report();
    },
    reset() { if (!disposed) reset(); },
    dispose() {
      if (disposed) return;
      try { reset(); }
      finally { disposed = true; cancel(); held.clear(); }
    },
  };
}

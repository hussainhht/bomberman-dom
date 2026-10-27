import type { MoveDirection } from "../shared/protocol/game.js";
import type { Connection } from "./connections.js";
import { getRoomByPlayer } from "./rooms.js";
import type { RuleSnapshot, RuleStep } from "./authoritative-delivery.js";
import { isCounterId, isMilliseconds, isPlayerId, isSequence } from "../shared/protocol/common.js";
import { isMoveDirection } from "../shared/protocol/game.js";

export type IdentifiedRuleInput = {
  playerId: string; receivedAtMs: number; acceptedOrder: number;
} & ({ kind: "move"; requestId: string; inputSeq: number; direction: MoveDirection }
  | { kind: "bomb"; requestId: string }
  | { kind: "departure" });
export type RuleInterval = { startMs: number; endMs: number };
export type RuleStepInput = { tick: number; interval: RuleInterval; serverTimeMs: number; inputs: IdentifiedRuleInput[] };

// Exact function names follow INTERFACES.md. State and entity schemas stay
// generic until Qasim supplies them. Fixtures implement this port in tests only.
export interface RulePort<Creation, State, Display, Transition, InputResult> {
  createMatch(input: Creation): State;
  stepMatch(state: State, input: RuleStepInput): { state: State; inputResults: InputResult[]; transitions: Transition[]; important: boolean };
  getMatchSnapshot(state: State): RuleSnapshot<Display>;
}

export function createRuleSession<Creation, State, Display, Transition, InputResult>(options: {
  port: RulePort<Creation, State, Display, Transition, InputResult>;
  creation: Creation;
  delivery: { start(snapshot: RuleSnapshot<Display>): void; completeStep(step: RuleStep<Display, Transition>): void; dispose(): void };
}) {
  let state = options.port.createMatch(options.creation);
  let snapshot = options.port.getMatchSnapshot(state);
  options.delivery.start(snapshot);
  let disposed = false;
  return {
    step(input: RuleStepInput): readonly InputResult[] {
      if (disposed || snapshot.outcome !== null) throw new Error("Cannot advance a finished rule session");
      if (input.tick !== snapshot.tick + 1 || !isMilliseconds(input.interval.startMs) || !isMilliseconds(input.interval.endMs) ||
        !Number.isFinite(input.serverTimeMs) || input.serverTimeMs < input.interval.endMs ||
        Math.abs(input.interval.endMs - input.interval.startMs - 1000 / 60) > 0.000001)
        throw new Error("Invalid supplied rule interval");
      const result = options.port.stepMatch(state, structuredClone(input));
      const next = options.port.getMatchSnapshot(result.state);
      options.delivery.completeStep({ ...next, transitions: result.transitions, important: result.important });
      state = result.state;
      snapshot = next;
      return structuredClone(result.inputResults);
    },
    get snapshot() { return structuredClone(snapshot); },
    dispose(): void { if (disposed) return; disposed = true; options.delivery.dispose(); },
  };
}

// Admission/order adapter for a future full-rule driver. Payload UUIDs never
// enter this API: callers pass the actual registry record, checked again here.
// Request-ID deduplication remains the WebSocket dispatcher's responsibility.
export function createRuleInputQueue(options: {
  roomId: string; connections: ReadonlyMap<string, Connection>; capacity: number;
  playerIds: readonly string[];
}) {
  if (!Number.isSafeInteger(options.capacity) || options.capacity < 1 || options.playerIds.length < 2 || options.playerIds.length > 4 ||
    new Set(options.playerIds).size !== options.playerIds.length || !options.playerIds.every(isPlayerId)) throw new Error("Input capacity and roster required");
  let order = 0;
  let queue: IdentifiedRuleInput[] = [];
  const departed = new Set<string>();
  return {
    intention(connection: Connection, intention: { kind: "bomb"; requestId: string } | { kind: "move"; requestId: string; inputSeq: number; direction: MoveDirection }, receivedAtMs: number): boolean {
      const id = connection.playerId;
      const room = getRoomByPlayer(id);
      if (!isMilliseconds(receivedAtMs) || !isCounterId(intention.requestId, "req") || !options.playerIds.includes(id) ||
        (intention.kind === "move" && (!isSequence(intention.inputSeq) || intention.inputSeq === 0 || !isMoveDirection(intention.direction))) ||
        options.connections.get(id) !== connection || room?.id !== options.roomId || room.phase !== "playing" ||
        connection.socket.readyState !== 1 || departed.has(id) || queue.length >= options.capacity) return false;
      queue.push({ ...intention, playerId: id, receivedAtMs, acceptedOrder: ++order });
      return true;
    },
    departure(playerId: string, receivedAtMs: number): boolean {
      if (!options.playerIds.includes(playerId) || !isMilliseconds(receivedAtMs) || departed.has(playerId)) return false;
      departed.add(playerId);
      // Retire held/queued intentions before the rules process this departure.
      queue = queue.filter(input => input.playerId !== playerId);
      queue.push({ kind: "departure", playerId, receivedAtMs, acceptedOrder: ++order });
      return true;
    },
    take(interval: RuleInterval): IdentifiedRuleInput[] {
      if (!isMilliseconds(interval.startMs) || !isMilliseconds(interval.endMs) || interval.endMs < interval.startMs)
        throw new Error("Invalid input interval");
      const due = queue.filter(input => input.receivedAtMs <= interval.startMs);
      queue = queue.filter(input => input.receivedAtMs > interval.startMs);
      return structuredClone(due);
    },
    get size() { return queue.length; },
    dispose(): void { queue = []; departed.clear(); },
  };
}

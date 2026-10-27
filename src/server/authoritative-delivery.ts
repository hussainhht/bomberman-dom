import { readAuthorityFrame, type AuthorityCodec, type AuthorityFrame, type MatchOutcome } from "../shared/protocol/authority.js";
import type { Connection } from "./connections.js";
import { finishRoom, getRoom } from "./rooms.js";
import { broadcastRoom, send } from "./websocket.js";

export type RuleSnapshot<State> = { tick: number; matchTimeMs: number; state: State; outcome: MatchOutcome | null };
// Qasim's stepMatch returns these data; the network layer computes no outcomes,
// explosions, lives, block destruction or pickup rules.
export type RuleStep<State, Transition> = RuleSnapshot<State> & { transitions: Transition[]; important: boolean };

export function createAuthoritativeDelivery<State, Transition>(options: {
  roomId: string; matchId: string; rulesVersion: string;
  connections: ReadonlyMap<string, Connection>;
  codec: AuthorityCodec<State, Transition>;
  nowMs: () => number;
  // Explicit integration budgets, with no unapproved production defaults.
  maxFrameBytes: number; maxTransitionsPerStep: number;
  // Retire the scheduler/input queues before final results are published.
  stopSimulation: () => void;
  changed?: () => void;
}) {
  if (!Number.isSafeInteger(options.maxFrameBytes) || options.maxFrameBytes < 1 ||
    !Number.isSafeInteger(options.maxTransitionsPerStep) || options.maxTransitionsPerStep < 1)
    throw new Error("Explicit publication budgets are required");
  let seq = 0;
  let tick = -1;
  let time = 0;
  let finished = false;
  let roster: readonly string[] = [];
  let pending: Transition[] = [];
  let latest: AuthorityFrame<State, Transition> | undefined;

  function prepare(type: AuthorityFrame<State, Transition>["type"], snapshot: RuleSnapshot<State>, transitions: Transition[]) {
    const room = getRoom(options.roomId);
    if (!room || room.phase !== "playing") throw new Error("Authoritative delivery requires a playing room");
    const raw = {
      protocolVersion: 1, type, roomId: options.roomId, matchId: options.matchId, seq,
      tick: snapshot.tick, matchTimeMs: snapshot.matchTimeMs,
      payload: { state: snapshot.state, transitions, outcome: snapshot.outcome,
        ...(type === "game:start" ? { rulesVersion: options.rulesVersion, ...options.codec.initial(snapshot.state) } : {}) },
    };
    const frame = readAuthorityFrame(raw, options.codec);
    if (!frame) throw new Error("Invalid authoritative snapshot/transition/outcome");
    const ids = options.codec.playerIds(frame.payload.state);
    const expected = type === "game:start" ? room.players.map(player => player.id) : roster;
    if (ids.length !== expected.length || !ids.every(id => expected.includes(id))) throw new Error("Authoritative roster changed");
    const encoded = JSON.stringify(frame);
    if (Buffer.byteLength(encoded, "utf8") > options.maxFrameBytes) throw new Error("Authoritative frame exceeds integration budget");
    return { frame, encoded, ids };
  }
  function publish(prepared: ReturnType<typeof prepare>) {
    latest = structuredClone(prepared.frame);
    seq++;
    const room = getRoom(options.roomId);
    // A departed/transferred identity never receives its former room's traffic.
    for (const player of room?.players ?? []) {
      const peer = options.connections.get(player.id);
      if (peer) send(peer.socket, prepared.encoded);
    }
  }
  return {
    start(snapshot: RuleSnapshot<State>): void {
      if (tick !== -1 || finished) throw new Error("Match already started");
      const prepared = prepare("game:start", snapshot, []);
      roster = [...prepared.ids]; tick = 0; time = 0;
      publish(prepared);
    },
    completeStep(step: RuleStep<State, Transition>): void {
      if (finished || tick < 0) throw new Error("Match is not running");
      if (step.tick !== tick + 1 || Math.abs(step.matchTimeMs - step.tick * (1000 / 60)) > 0.000001 || step.matchTimeMs < time)
        throw new Error("Complete each fixed step once and in order");
      if (step.transitions.length > options.maxTransitionsPerStep) throw new Error("Transition budget exceeded");
      // Validate BEFORE committing timing or pending effects, including on steps
      // with no publication. Failure leaves the last accepted state untouched.
      const transitions = [...pending, ...step.transitions];
      const ending = step.outcome !== null;
      const prepared = prepare(ending ? "game:end" : "game:update", step, transitions);
      const due = ending || step.important || step.transitions.length > 0 || step.tick % 3 === 0;
      tick = step.tick; time = step.matchTimeMs;
      pending = due ? [] : structuredClone(transitions);
      if (!due) return;
      if (ending) {
        finished = true;
        options.stopSimulation();
        // Freeze authoritative gameplay and start the independent results clock.
        finishRoom(options.roomId, options.nowMs());
      }
      publish(prepared);
      if (ending) {
        const room = getRoom(options.roomId);
        if (room) broadcastRoom(room, options.connections);
        options.changed?.();
      }
    },
    // Same-connection recovery resends a complete latest publication with its
    // original sequence. It cannot replay effects as a new shared publication.
    resend(playerId: string): boolean {
      const room = getRoom(options.roomId);
      const peer = options.connections.get(playerId);
      if (!latest || !peer || !room?.players.some(player => player.id === playerId)) return false;
      send(peer.socket, latest);
      return true;
    },
    get finished() { return finished; },
    get latest() { return latest ? structuredClone(latest) : undefined; },
    dispose(): void { if (!finished) options.stopSimulation(); finished = true; pending = []; latest = undefined; roster = []; },
  };
}

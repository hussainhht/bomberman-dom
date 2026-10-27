import { readAuthorityFrame, type AuthorityCodec, type AuthorityFrame } from "../../shared/protocol/authority.js";
import type { CommonMessage } from "../../shared/protocol/common.js";

type Context = { roomId: string | undefined; playerId: string | undefined };
const receivers = new Set<{ receive(message: CommonMessage, context: Context): void; reset(): void }>();

export function createAuthoritativeReceiver<State, Transition>(codec: AuthorityCodec<State, Transition>,
  deliver: (frame: AuthorityFrame<State, Transition>, historyComplete: boolean) => void) {
  let current: { roomId: string; matchId: string; seq: number; tick: number; time: number; ids: readonly string[]; ended: boolean; complete: boolean } | undefined;
  return {
    receive(message: CommonMessage, context: Context): void {
      const frame = readAuthorityFrame(message, codec);
      if (!frame || frame.roomId !== context.roomId || !context.playerId) return;
      const ids = codec.playerIds(frame.payload.state);
      if (!ids.includes(context.playerId)) return;
      if (frame.type === "game:start") {
        if (current?.roomId === frame.roomId) return;
        current = { roomId: frame.roomId, matchId: frame.matchId, seq: 0, tick: 0, time: 0, ids: [...ids], ended: false, complete: true };
      } else {
        if (!current || current.ended || frame.roomId !== current.roomId || frame.matchId !== current.matchId ||
          frame.seq <= current.seq || frame.tick < current.tick || frame.matchTimeMs < current.time ||
          ids.length !== current.ids.length || !ids.every(id => current!.ids.includes(id))) return;
        current.complete &&= frame.seq === current.seq + 1;
        current.seq = frame.seq; current.tick = frame.tick; current.time = frame.matchTimeMs;
        current.ended = frame.type === "game:end";
      }
      deliver(structuredClone(frame), current.complete);
    },
    reset(): void { current = undefined; },
  };
}

// Session socket calls route/reset. Bader supplies the reviewed entity codec and
// records only these normalized frames through his Rel3c actions/capture path.
export function subscribeAuthoritative<State, Transition>(codec: AuthorityCodec<State, Transition>,
  deliver: (frame: AuthorityFrame<State, Transition>, historyComplete: boolean) => void): () => void {
  const receiver = createAuthoritativeReceiver(codec, deliver);
  receivers.add(receiver);
  return () => { receivers.delete(receiver); receiver.reset(); };
}
export function routeAuthoritative(message: CommonMessage, context: Context): void {
  for (const receiver of receivers) receiver.receive(message, context);
}
export function resetAuthoritative(): void { for (const receiver of receivers) receiver.reset(); }

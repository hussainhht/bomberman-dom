// Transport-only heartbeat state. The owner supplies monotonic time, ping effects,
// and the one departure path; nothing here enters gameplay or replay state.
export const PROBE_INTERVAL_MS = 5_000;
export const PONG_WINDOW_MS = 10_000;

type Probe = { token: string; sentAtMs: number };
type Peer = { nextAtMs: number; counter: number; probe: Probe | undefined };

export function createHeartbeat(options: {
  nowMs: () => number;
  ping: (id: string, token: string) => void;
  expire: (id: string) => void;
}) {
  const peers = new Map<string, Peer>();
  let maintainedAtMs = options.nowMs();

  function probe(id: string, peer: Peer, now: number): void {
    const token = String(++peer.counter);
    peer.probe = { token, sentAtMs: now };
    peer.nextAtMs = now + PONG_WINDOW_MS;
    options.ping(id, token);
  }
  function expire(id: string): false {
    peers.delete(id); // retire before effects, including a synchronous close
    options.expire(id);
    return false;
  }
  function maintain(now = options.nowMs()): void {
    const stalled = now - maintainedAtMs >= PONG_WINDOW_MS;
    maintainedAtMs = now;
    for (const [id, peer] of peers) {
      if (now < peer.nextAtMs) continue;
      if (!peer.probe || stalled) probe(id, peer, now);
      else expire(id);
    }
  }
  // Called before application input AND before processing pong frames. A late
  // pong cannot revive an expired peer. After a maintenance stall the old token
  // is invalidated and the fresh probe receives its complete response window.
  function allow(id: string): boolean {
    const now = options.nowMs();
    if (now - maintainedAtMs >= PONG_WINDOW_MS) maintain(now);
    const peer = peers.get(id);
    if (!peer) return false;
    return peer.probe && now >= peer.nextAtMs ? expire(id) : true;
  }
  return {
    add(id: string): void {
      if (peers.has(id)) return;
      const peer: Peer = { nextAtMs: 0, counter: 0, probe: undefined };
      peers.set(id, peer);
      probe(id, peer, options.nowMs());
    },
    remove: (id: string) => peers.delete(id),
    pong(id: string, token: string): boolean {
      if (!allow(id)) return false;
      const peer = peers.get(id)!;
      if (peer.probe?.token !== token) return false;
      peer.probe = undefined;
      peer.nextAtMs = options.nowMs() + PROBE_INTERVAL_MS;
      return true;
    },
    allow,
    maintain,
    nextDeadlineMs: () => {
      let next = Infinity;
      for (const peer of peers.values()) next = Math.min(next, peer.nextAtMs);
      return next;
    },
    get size() { return peers.size; },
    dispose: () => peers.clear(),
  };
}

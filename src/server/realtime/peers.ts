import type { RawData, WebSocket, WebSocketServer } from "ws";
import { createHeartbeat } from "../heartbeat.js";
import { isOpen } from "./replies.js";

/**
 * Everyone connected right now: their sockets, listeners and heartbeat. What a
 * connection means to the game is up to the owner, which supplies the record.
 */
export function createPeers<Peer extends { readonly socket: WebSocket }>(transport: WebSocketServer, { nowMs, join, receive, leave, closed }: {
  nowMs: () => number;
  join(socket: WebSocket): Peer;
  receive(peer: Peer, text: string, receivedAtMs: number): void;
  /** Once per connection, when it fails or closes. */
  leave(peer: Peer): void;
  /** The transport itself closed. */
  closed(): void;
}) {
  const peers = new Map<string, Peer>();
  /** Stops listening to one connection. Its error listener stays until it has closed. */
  const detach = new Map<string, () => void>();
  let nextId = 1;

  // A lost network never closes the socket by itself. Terminating an
  // unresponsive one runs the normal close path, so no idle player remains.
  const heartbeat = createHeartbeat({
    nowMs,
    ping: (id, token) => {
      const socket = peers.get(id)?.socket;
      if (socket && isOpen(socket)) socket.ping(token);
    },
    expire: id => peers.get(id)?.socket.terminate(),
  });
  const timer = setInterval(() => heartbeat.maintain(), 1_000);
  timer.unref();

  function onConnection(socket: WebSocket): void {
    const id = String(nextId++);
    const peer = join(socket);
    peers.set(id, peer);
    heartbeat.add(id);

    const onPong = (data: Buffer) => { heartbeat.pong(id, data.toString()); };
    const onMessage = (data: RawData, isBinary: boolean) => {
      if (!heartbeat.allow(id)) return;
      const receivedAtMs = nowMs();
      // Only text carries a message. A binary frame is answered like any other broken one.
      receive(peer, isBinary ? "" : data.toString(), receivedAtMs);
    };
    // A failed connection is finished at once, but ws may still be sending its
    // close status (1009 for an oversized message), so leave the socket alone.
    // The heartbeat keeps watching until it closes, in case it never answers.
    const depart = () => {
      if (!detach.has(id)) return;
      detach.get(id)!();
      leave(peer);
    };
    detach.set(id, () => {
      detach.delete(id);
      socket.off("pong", onPong);
      socket.off("message", onMessage);
    });
    socket.on("pong", onPong);
    socket.on("message", onMessage);
    socket.on("error", depart);
    socket.once("close", () => {
      heartbeat.remove(id);
      peers.delete(id);
      depart();
      socket.off("error", depart);
    });
  }

  transport.on("connection", onConnection);
  transport.once("close", closed);

  return {
    /** In order of arrival. */
    all: () => peers.values(),
    dispose(): void {
      transport.off("connection", onConnection);
      transport.off("close", closed);
      for (const stop of [...detach.values()]) stop();
      clearInterval(timer);
      heartbeat.dispose();
      peers.clear();
    },
  };
}

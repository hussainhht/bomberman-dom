import crypto from "node:crypto";
import type { WebSocket, WebSocketServer } from "ws";
import { createPlayerConnectedMessage } from "../shared/protocol/connection.js";
import { broadcastRoom, handleRoomRequests } from "./websocket.js";
import { applyRoomDeadlines, nextRoomDeadlineMs, subscribeRoomExpiry } from "./rooms.js";
import { createMatchManager, type MatchDeparture, type MatchManager } from "./matches.js";
import { createHeartbeat } from "./heartbeat.js";
import { createRoomExpiredMessage } from "../shared/protocol/lifecycle.js";
import { send } from "./websocket.js";
import type { LobbyMotionConfig } from "./lobby-movement.js";
import { createLobbyMovement } from "./lobby-preview.js";

export type Connection = Readonly<{
  playerId: string;
  socket: WebSocket;
}>;

// The registry belongs to this transport, separate from rooms/gameplay state.
// The returned view lets server callers inspect identity without allocating it.
export function trackConnections(
  transport: WebSocketServer,
  log: (line: string) => void = console.log,
  nowMs: () => number = () => performance.now(),
  options: { lobbyMotion?: LobbyMotionConfig; onMatchDeparture?: (departure: MatchDeparture) => void; onMatchManager?: (manager: MatchManager) => void } = {},
): ReadonlyMap<string, Connection> {
  const connections = new Map<string, Connection>();
  // One match manager and fixed-step driver per transport, disposed with it.
  const matchManager = createMatchManager({ connections, nowMs, log,
    ...(options.onMatchDeparture ? { onDeparture: options.onMatchDeparture } : {}) });
  options.onMatchManager?.(matchManager);
  const lobbyMovement = createLobbyMovement(options.lobbyMotion);
  const publishRoom = (room: import("../shared/types.js").Room) => {
    lobbyMovement.sync(room, nowMs());
    broadcastRoom(room, connections, matchManager);
  };
  const departures = new Map<string, () => void>();
  let disposed = false;
  let deadlineTimer: ReturnType<typeof setTimeout> | undefined;
  const heartbeat = createHeartbeat({
    nowMs,
    ping(id, token) {
      const socket = connections.get(id)?.socket;
      if (!socket) return;
      try { socket.ping(token); }
      catch { departures.get(id)?.(); socket.terminate(); }
    },
    expire(id) {
      const socket = connections.get(id)?.socket;
      departures.get(id)?.();
      socket?.terminate();
    },
  });
  const unsubscribeExpiry = subscribeRoomExpiry(expired => {
      const notice = createRoomExpiredMessage(expired.id);
      for (const player of expired.players) {
        const peer = connections.get(player.id);
        if (peer) send(peer.socket, notice);
      }
  });
  const deadlines = (at: number) => {
    for (const room of applyRoomDeadlines(at)) publishRoom(room);
  };
  // Wake at the nearest session deadline, rather than the next one-second poll.
  // The interval below remains a maintenance/stall observation fallback; both
  // enter this idempotent boundary, independently of the gameplay driver.
  const schedule = () => {
    clearTimeout(deadlineTimer);
    deadlineTimer = undefined;
    if (disposed) return;
    const next = Math.min(nextRoomDeadlineMs(), heartbeat.nextDeadlineMs(), lobbyMovement.nextDeadlineMs());
    if (!Number.isFinite(next)) return;
    deadlineTimer = setTimeout(maintain, Math.max(0, Math.ceil(next - nowMs())));
    deadlineTimer.unref();
  };
  function maintain() {
    if (disposed) return;
    heartbeat.maintain();
    deadlines(nowMs());
    for (const room of lobbyMovement.advance(nowMs())) publishRoom(room);
    schedule();
  }
  let nextNumber = 1;
  // Maintenance also releases idle results rooms. Admissions independently
  // apply deadlines, so delayed callbacks never prolong name/seat protection.
  const maintenance = setInterval(maintain, 1000);
  maintenance.unref();
  transport.once("close", () => {
    disposed = true;
    clearInterval(maintenance);
    clearTimeout(deadlineTimer);
    for (const depart of [...departures.values()]) depart();
    heartbeat.dispose();
    unsubscribeExpiry();
    lobbyMovement.dispose();
    matchManager.dispose();
  });

  transport.on("connection", (socket, request) => {
    let playerId = crypto.randomUUID();
    while (connections.has(playerId)) playerId = crypto.randomUUID();
    const connection = Object.freeze({ playerId, socket });
    connections.set(playerId, connection);
    const disposeRoomRequests = handleRoomRequests(connection, connections, nowMs, matchManager, {
      beforeInput: () => heartbeat.allow(playerId),
      changed: schedule,
      applyDeadlines: deadlines,
      disconnect: () => depart(),
      lobbyMovement,
      syncLobby: room => lobbyMovement.sync(room, nowMs()),
    });
    let departed = false;
    const onPong = (data: Buffer) => { heartbeat.pong(playerId, data.toString()); schedule(); };
    function depart() {
      if (departed) return;
      departed = true;
      connections.delete(playerId);
      heartbeat.remove(playerId);
      departures.delete(playerId);
      socket.off("pong", onPong);
      disposeRoomRequests();
    }
    departures.set(playerId, depart);
    socket.on("pong", onPong);

    // This number labels log lines only; identity is the server-generated UUID.
    const label = `#${nextNumber++}`;
    const address = request.socket.remoteAddress ?? "unknown address";
    log(
      `[ws] connected: ${label} (${address}, ${transport.clients.size} open)`,
    );

    // ws emits "error" before closing on invalid input such as an oversized
    // message; without a listener that error would stop the whole server.
    const onError = (error: Error) => {
      log(`[ws] error: ${label} (${error.message})`);
      depart();
      // ws has already started its protocol close for receiver errors (1009
      // included). Let that status reach the peer; an open terminal failure has
      // no handshake to preserve and can be terminated immediately.
      if (socket.readyState === 1) socket.terminate();
    };
    socket.on("error", onError);

    socket.once("close", (code, reason) => {
      depart();
      socket.off("error", onError);
      const detail =
        reason.length > 0 ? `${code}, ${reason.toString()}` : `${code}`;
      log(
        `[ws] disconnected: ${label} (code ${detail}, ${transport.clients.size} open)`,
      );
    });

    socket.send(JSON.stringify(createPlayerConnectedMessage(playerId)));
    heartbeat.add(playerId);
    schedule();
  });

  return connections;
}

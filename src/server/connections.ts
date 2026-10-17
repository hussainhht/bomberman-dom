import crypto from "node:crypto";
import type { WebSocket, WebSocketServer } from "ws";
import { createPlayerConnectedMessage } from "../shared/protocol/connection.js";
import { broadcastRoom, handleRoomRequests } from "./websocket.js";
import { applyRoomDeadlines } from "./rooms.js";
import { createMatchManager } from "./matches.js";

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
): ReadonlyMap<string, Connection> {
  const connections = new Map<string, Connection>();
  // One match manager and fixed-step driver per transport, disposed with it.
  const matchManager = createMatchManager({ connections, nowMs, log });
  let nextNumber = 1;
  // Maintenance also releases idle results rooms. Admissions independently
  // apply deadlines, so delayed callbacks never prolong name/seat protection.
  const maintenance = setInterval(() => {
    for (const room of applyRoomDeadlines(nowMs())) broadcastRoom(room, connections, matchManager);
  }, 1000);
  maintenance.unref();
  transport.once("close", () => {
    clearInterval(maintenance);
    matchManager.dispose();
  });

  transport.on("connection", (socket, request) => {
    let playerId = crypto.randomUUID();
    while (connections.has(playerId)) playerId = crypto.randomUUID();
    const connection = Object.freeze({ playerId, socket });
    connections.set(playerId, connection);
    const disposeRoomRequests = handleRoomRequests(connection, connections, nowMs, matchManager);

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
    };
    socket.on("error", onError);

    socket.once("close", (code, reason) => {
      disposeRoomRequests();
      connections.delete(playerId);
      socket.off("error", onError);
      const detail =
        reason.length > 0 ? `${code}, ${reason.toString()}` : `${code}`;
      log(
        `[ws] disconnected: ${label} (code ${detail}, ${transport.clients.size} open)`,
      );
    });

    socket.send(JSON.stringify(createPlayerConnectedMessage(playerId)));
  });

  return connections;
}

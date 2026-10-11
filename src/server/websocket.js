import { WebSocketServer } from "ws";

// Approved transport settings. Admission and event validation belong to callers.
export function createGameWebSocketServer(server) {
  return new WebSocketServer({
    server,
    path: "/ws",
    perMessageDeflate: false,
    maxPayload: 8192,
  });
}

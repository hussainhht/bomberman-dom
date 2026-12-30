import { WebSocketServer, type ServerOptions } from "ws";

// Approved transport settings. Admission and event validation belong to callers.
export function createGameWebSocketServer(
  server?: NonNullable<ServerOptions["server"]>,
): WebSocketServer {
  return new WebSocketServer({
    ...(server ? { server, path: "/ws" } : { noServer: true }),
    perMessageDeflate: false,
    maxPayload: 8192,
  });
}

import { WebSocketServer } from "ws";

// Approved transport settings. The application owns the HTTP server and hands over
// the upgrades it accepts; admission and event validation belong to the game server.
export function createGameTransport(): WebSocketServer {
  return new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 8192 });
}

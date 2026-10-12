import type { WebSocketServer } from "ws";

// Development logging for transport connections. Identity, admission, and message
// dispatch belong to later tasks; the number only labels lines in this log.
export function logConnections(
  transport: WebSocketServer,
  log: (line: string) => void = console.log,
): void {
  let nextNumber = 1;

  transport.on("connection", (socket, request) => {
    const label = `#${nextNumber++}`;
    const address = request.socket.remoteAddress ?? "unknown address";
    log(
      `[ws] connected: ${label} (${address}, ${transport.clients.size} open)`,
    );

    // ws emits "error" before closing on invalid input such as an oversized
    // message; without a listener that error would stop the whole server.
    socket.on("error", (error) => {
      log(`[ws] error: ${label} (${error.message})`);
    });

    socket.on("close", (code, reason) => {
      const detail =
        reason.length > 0 ? `${code}, ${reason.toString()}` : `${code}`;
      log(
        `[ws] disconnected: ${label} (code ${detail}, ${transport.clients.size} open)`,
      );
    });
  });
}

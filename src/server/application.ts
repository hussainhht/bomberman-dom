import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo, ListenOptions } from "node:net";
import type { Duplex } from "node:stream";
import { createHttpApp } from "./http/app.js";
import { locateFrontend } from "./http/frontend.js";
import { createGameWebSocketServer } from "./realtime/transport.js";
import { createGameOrchestrator, type OrchestratorOptions } from "./orchestrator.js";

/** Node leaves an upgraded socket without an error listener, so a reset here would end the process. */
function refuseUpgrade(socket: Duplex): void {
  socket.on("error", () => {});
  socket.once("finish", () => socket.destroy());
  socket.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
}

/** One HTTP server for the page and the game connection, with the lifetime of both. */
export async function createApplication({
  frontendDir = null,
  enableOrchestrator = false,
  orchestratorOptions,
  shareOrigin = null,
}: {
  frontendDir?: string | null;
  enableOrchestrator?: boolean;
  orchestratorOptions?: OrchestratorOptions;
  /** Network address shown in invite links when the host itself plays on localhost. */
  shareOrigin?: string | null;
} = {}) {
  const root = frontendDir === null ? null : await locateFrontend(frontendDir);
  const server = createServer(createHttpApp({ root, shareOrigin }));
  const transport = createGameWebSocketServer();
  /** Node stops counting a socket as an HTTP connection once it asks to upgrade. */
  const upgraded = new Set<Duplex>();
  const onUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    upgraded.add(socket);
    socket.once("close", () => upgraded.delete(socket));
    if ((request.url ?? "").split("?")[0] !== "/ws") return refuseUpgrade(socket);
    transport.handleUpgrade(request, socket, head, client => transport.emit("connection", client, request));
  };
  server.on("upgrade", onUpgrade);
  transport.on("error", error => console.error("WebSocket transport failed:", error.message));
  // Receiver errors (including the byte cap) must stay local to that connection.
  transport.on("connection", socket => socket.on("error", () => {}));
  const orchestrator = enableOrchestrator
    ? createGameOrchestrator(transport, orchestratorOptions)
    : undefined;
  const shutdown = new AbortController();
  let closing: Promise<void> | undefined;

  async function close(): Promise<void> {
    shutdown.abort();
    // Stop accepting first. This settles only once every socket below is gone.
    const serverClosed = new Promise<void>(resolveClose => server.close(() => resolveClose()));
    orchestrator?.dispose();
    for (const socket of transport.clients) socket.terminate();
    await new Promise<void>(resolveTransport => transport.close(() => resolveTransport()));
    server.closeAllConnections();
    // A refused peer that never reads would otherwise keep its unsent answer, and this call, open.
    for (const socket of upgraded) socket.destroy();
    await serverClosed;
    server.off("upgrade", onUpgrade);
  }

  return {
    server,
    transport,
    orchestrator,
    listen(options: ListenOptions): Promise<AddressInfo> {
      return new Promise((resolveListen, reject) => {
        const closed = () => new Error("The application is closed.");
        if (shutdown.signal.aborted) return reject(closed());
        const settle = () => {
          server.off("error", onError);
          server.off("listening", onListening);
          shutdown.signal.removeEventListener("abort", onClosed);
        };
        const onError = (error: unknown) => { settle(); reject(error); };
        const onClosed = () => {
          onError(closed());
          // A bind that is already failing reports it later, and an error nobody hears ends the process.
          server.once("error", () => {});
        };
        const onListening = () => {
          settle();
          const address = server.address();
          if (!address || typeof address === "string") reject(new Error("Expected a TCP server address."));
          else resolveListen(address);
        };
        server.once("error", onError);
        server.once("listening", onListening);
        shutdown.signal.addEventListener("abort", onClosed);
        try {
          server.listen(options);
        } catch (error) {
          onError(error); // Invalid options throw instead of emitting.
        }
      });
    },
    close: () => closing ??= close(),
  };
}

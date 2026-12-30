import { createReadStream } from "node:fs";
import { readFile, realpath, stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo, ListenOptions } from "node:net";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";
import type { Duplex } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import { createGameWebSocketServer } from "./websocket.js";
import { createGameOrchestrator, type OrchestratorOptions } from "./orchestrator.js";

const contentTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
  ".mp3": "audio/mpeg",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

const compress = promisify(gzip);
const compressible = new Set([".html", ".js", ".css", ".json", ".svg"]);
// Vite puts a content hash in these names, so a changed file has a new URL.
const hashedAsset = /^\/assets\/[^/]+-[\w-]{8}\.(?:js|css)$/;
// The page names its screen in the address, so a refresh or a shared link asks for one of these.
const screenPath = /^\/(?:solo|(?:lobby|match|results)\/[A-Za-z]{6})\/?$/;

function finish(response: ServerResponse, status: number) {
  response.writeHead(status);
  response.end();
}

type CompressedFiles = Map<string, { etag: string; body: Buffer }>;

async function serveFrontend(root: string | null, compressed: CompressedFiles, request: IncomingMessage, response: ServerResponse) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.setHeader("Allow", "GET, HEAD");
    finish(response, 405);
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent((request.url ?? "/").split("?")[0] ?? "/");
  } catch {
    finish(response, 400);
    return;
  }
  if (!pathname.startsWith("/") || /[\0\\]/.test(pathname)) {
    finish(response, 400);
    return;
  }
  if (!root || pathname.split("/").includes("..")) {
    finish(response, 404);
    return;
  }
  let file;
  let info;
  try {
    file = await realpath(resolve(root, `.${pathname === "/" || screenPath.test(pathname) ? "/index.html" : pathname}`));
    const withinRoot = relative(root, file);
    if (isAbsolute(withinRoot) || withinRoot === ".." || withinRoot.startsWith(`..${sep}`)) {
      finish(response, 404);
      return;
    }
    info = await stat(file);
    if (!info.isFile()) {
      finish(response, 404);
      return;
    }
  } catch (error) {
    if (error instanceof Error && "code" in error && ["ENOENT", "ENOTDIR", "EACCES"].includes(String(error.code))) {
      finish(response, 404);
      return;
    }
    throw error;
  }
  const extension = extname(file);
  const zipped = compressible.has(extension) && /\bgzip\b/.test(String(request.headers["accept-encoding"] ?? ""));
  const etag = `"${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}${zipped ? "-gz" : ""}"`;
  response.setHeader("Cache-Control", hashedAsset.test(pathname) ? "public, max-age=31536000, immutable" : "no-cache");
  response.setHeader("ETag", etag);
  response.setHeader("X-Content-Type-Options", "nosniff");
  if (compressible.has(extension)) response.setHeader("Vary", "Accept-Encoding");
  if (request.headers["if-none-match"] === etag) {
    finish(response, 304);
    return;
  }
  response.setHeader("Content-Type", contentTypes[extension] ?? "application/octet-stream");
  if (zipped) {
    let entry = compressed.get(file);
    if (entry?.etag !== etag) {
      entry = { etag, body: await compress(await readFile(file)) };
      compressed.set(file, entry);
    }
    response.writeHead(200, { "Content-Encoding": "gzip", "Content-Length": entry.body.length });
    response.end(request.method === "HEAD" ? undefined : entry.body);
    return;
  }
  response.writeHead(200, { "Content-Length": info.size });
  if (request.method === "HEAD") response.end();
  else await pipeline(createReadStream(file), response);
}

/** Node leaves an upgraded socket without an error listener, so a reset here would end the process. */
function refuseUpgrade(socket: Duplex): void {
  socket.on("error", () => {});
  socket.once("finish", () => socket.destroy());
  socket.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
}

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
  let root: string | null = null;
  if (frontendDir !== null) {
    try {
      root = await realpath(frontendDir);
      if (!(await stat(resolve(root, "index.html"))).isFile()) throw new Error("Missing index.html");
    } catch (cause) {
      throw new Error("Built frontend not found. Run npm run build before npm start.", { cause });
    }
  }
  const compressed: CompressedFiles = new Map();
  const server = createServer((request, response) => {
    if (request.method === "GET" && request.url === "/health") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ status: "ok" }));
      return;
    }
    if (request.method === "GET" && request.url === "/share-origin") {
      response.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      response.end(JSON.stringify({ origin: shareOrigin }));
      return;
    }
    serveFrontend(root, compressed, request, response).catch(error => {
      if (response.destroyed) return;
      console.error("Frontend request failed:", error.message);
      if (response.headersSent) response.destroy();
      else finish(response, 500);
    });
  });
  const transport = createGameWebSocketServer();
  const onUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer) => {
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
        const onClosed = () => onError(closed());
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

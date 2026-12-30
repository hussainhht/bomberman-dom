import express, { type NextFunction, type Request, type RequestHandler, type Response } from "express";
import type { RequestListener, ServerResponse } from "node:http";
import { createFrontendHandler, finish } from "./frontend.js";

/** A failure must never tell the browser anything about this computer. */
function fail(error: unknown, response: ServerResponse): void {
  if (response.destroyed) return; // The browser went away first.
  console.error("HTTP request failed:", error instanceof Error ? error.message : error);
  if (response.headersSent) response.destroy();
  else finish(response, 500);
}

/** Express also answers HEAD and queries on a GET route. These two addresses are exact. */
const exactGet = (target: string): RequestHandler => (request, _response, next) => {
  next(request.method === "GET" && request.url === target ? undefined : "route");
};

/**
 * All HTTP except WebSocket upgrades, which Node hands to the application directly.
 * Replies use writeHead and end: res.json and express.static would add validators,
 * redirects, ranges and other content types.
 */
export function createHttpApp({ root, shareOrigin }: { root: string | null; shareOrigin: string | null }): RequestListener {
  const frontend = createFrontendHandler(root);
  const app = express();
  app.disable("x-powered-by");
  app.enable("case sensitive routing");
  app.enable("strict routing");

  app.get("/health", exactGet("/health"), (_request, response) => {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ status: "ok" }));
  });
  app.get("/share-origin", exactGet("/share-origin"), (_request, response) => {
    response.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    response.end(JSON.stringify({ origin: shareOrigin }));
  });
  app.use((request, response) => frontend(request, response));
  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => fail(error, response));

  return (request, response) => {
    // Express runs no middleware at all for an address it cannot parse. Its own
    // last resort is an HTML page, so the frontend handler answers those as well.
    const undispatched: NextFunction = (error?: unknown) => {
      if (error) fail(error, response);
      else frontend(request, response).catch((cause: unknown) => fail(cause, response));
    };
    app(request as Request, response as Response, undispatched);
  };
}

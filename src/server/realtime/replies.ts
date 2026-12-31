import type { WebSocket } from "ws";

/** The private answer to one request. */
export type RequestResult =
  | { status: "accepted"; data: Record<string, unknown> }
  | { status: "rejected"; code: string; message: string };

export const isOpen = (socket: WebSocket): boolean => socket.readyState === 1;

export function rejection(code: string, message: string): RequestResult {
  return { status: "rejected", code, message };
}

export function send(socket: WebSocket, message: Record<string, unknown>): void {
  if (isOpen(socket)) socket.send(JSON.stringify(message));
}

export function sendError(socket: WebSocket, requestId: string | null, code: string, message: string): void {
  send(socket, { protocolVersion: 1, type: "system:error", requestId, payload: { code, message } });
}

export function sendResult(socket: WebSocket, requestId: string, result: RequestResult): void {
  send(socket, { protocolVersion: 1, type: "request:result", requestId, payload: result });
}

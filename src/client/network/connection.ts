import { parseCommonMessage, type CommonMessage } from "../../shared/protocol/common.js";

export type ConnectionStatus = "idle" | "connecting" | "open" | "closed" | "disposed";

export type ConnectionNotification =
  | { kind: "status"; status: ConnectionStatus }
  | { kind: "message"; message: CommonMessage }
  | { kind: "invalid_message"; direction: "inbound" | "outbound" };

export interface ConnectionOptions {
  url: string;
  validateIncoming?: (raw: unknown) => { ok: true; message: CommonMessage } | { ok: false; kind: string };
  validateOutgoing?: (message: CommonMessage) => { ok: true; message: CommonMessage } | { ok: false; kind: string };
  WebSocketImpl?: typeof WebSocket;
}

export interface BrowserConnection {
  connect(): void;
  disconnect(): void;
  subscribe(listener: (notification: ConnectionNotification) => void): () => void;
  getStatus(): ConnectionStatus;
  send(message: CommonMessage): { ok: true } | { ok: false; kind: string };
  dispose(): void;
}

export const MAX_CLIENT_MESSAGE_BYTES = 8192;

export function createConnection(options: ConnectionOptions): BrowserConnection {
  const { url, validateIncoming, validateOutgoing } = options;
  const WebSocketCtor = options.WebSocketImpl ?? (typeof WebSocket !== "undefined" ? WebSocket : null);
  if (!WebSocketCtor) {
    throw new Error("No WebSocket constructor available");
  }
  const connectingState = WebSocketCtor.CONNECTING ?? 0;
  const openState = WebSocketCtor.OPEN ?? 1;

  let status: ConnectionStatus = "idle";
  let socket: WebSocket | null = null;
  const listeners = new Set<(notification: ConnectionNotification) => void>();
  let disposed = false;

  function notify(notification: ConnectionNotification) {
    if (disposed && notification.kind !== "status") return;
    for (const listener of [...listeners]) {
      try {
        listener(notification);
      } catch (err) {
        // Notification listener exceptions do not crash connection
        console.error("Connection notification listener threw:", err);
      }
    }
  }

  function setStatus(next: ConnectionStatus) {
    if (status === next) return;
    status = next;
    notify({ kind: "status", status: next });
  }

  function detach(ws: WebSocket): void {
    ws.onopen = null;
    ws.onmessage = null;
    ws.onclose = null;
    ws.onerror = null;
  }

  function closeSocket(): void {
    const ws = socket;
    if (!ws) return;
    socket = null;
    detach(ws);
    try {
      if (ws.readyState === connectingState || ws.readyState === openState) ws.close(1000);
    } catch { /* ignore close error */ }
  }

  return {
    connect() {
      if (disposed || status === "connecting" || status === "open") return;
      setStatus("connecting");

      try {
        const ws = new WebSocketCtor(url);
        socket = ws;

        ws.onopen = () => {
          if (disposed || ws !== socket) {
            try { ws.close(1000); } catch { /* ignore */ }
            return;
          }
          setStatus("open");
        };

        ws.onmessage = event => {
          if (disposed || ws !== socket || status !== "open") return;
          const raw = typeof event.data === "string" ? event.data : "";
          const parsed = validateIncoming ? validateIncoming(raw) : parseCommonMessage(raw);
          if (parsed.ok) {
            notify({ kind: "message", message: parsed.message });
          } else {
            notify({ kind: "invalid_message", direction: "inbound" });
          }
        };

        ws.onclose = () => {
          if (disposed || ws !== socket) return;
          socket = null;
          detach(ws);
          setStatus("closed");
        };

        ws.onerror = () => {
          // Standard browser WebSocket emits error then close; close handler updates status.
        };
      } catch (err) {
        socket = null;
        setStatus("closed");
      }
    },

    disconnect() {
      if (disposed) return;
      closeSocket();
      setStatus("closed");
    },

    subscribe(listener: (notification: ConnectionNotification) => void): () => void {
      if (disposed) return () => {};
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    getStatus(): ConnectionStatus {
      return status;
    },

    send(message: CommonMessage): { ok: true } | { ok: false; kind: string } {
      if (disposed || status !== "open" || !socket) {
        return { ok: false, kind: "not_open" };
      }

      if (validateOutgoing) {
        const validation = validateOutgoing(message);
        if (!validation.ok) {
          notify({ kind: "invalid_message", direction: "outbound" });
          return { ok: false, kind: validation.kind };
        }
      }

      const serialized = JSON.stringify(message);
      const byteLength = new TextEncoder().encode(serialized).length;
      if (byteLength > MAX_CLIENT_MESSAGE_BYTES) {
        return { ok: false, kind: "oversized_message" };
      }

      try {
        socket.send(serialized);
        return { ok: true };
      } catch (err) {
        return { ok: false, kind: "send_failed" };
      }
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      closeSocket();
      setStatus("disposed");
      listeners.clear();
    },
  };
}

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

  return {
    connect() {
      if (disposed || status !== "idle") return;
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
      const ws = socket;
      socket = null;
      if (ws) {
        try {
          const connecting = (WebSocketCtor as unknown as { CONNECTING: number }).CONNECTING ?? 0;
          const open = (WebSocketCtor as unknown as { OPEN: number }).OPEN ?? 1;
          if (ws.readyState === connecting || ws.readyState === open) {
            ws.close(1000);
          }
        } catch {
          // ignore close error
        }
      }
      setStatus("disposed");
      listeners.clear();
    },
  };
}

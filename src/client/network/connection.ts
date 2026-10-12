import { parseCommonMessage } from "../../shared/protocol/common.js";
import { isPlayerConnectedMessage } from "../../shared/protocol/connection.js";
import { createRequestSender, type JoinSendResult } from "./requests.js";

// The page's single browser WebSocket. It is a session-owned network effect, so it
// stays outside Rel3c state and screens; later features reuse this module instead
// of opening their own sockets. No automatic reconnect: recovery is manual (LOBBIES.md).
let socket: WebSocket | undefined;
let playerId: string | undefined;
let requests: ReturnType<typeof createRequestSender> | undefined;

export function getPlayerId(): string | undefined {
  return playerId;
}

export function sendJoin(nickname: string): JoinSendResult {
  return requests?.join(nickname) ?? { ok: false, reason: "not_connected" };
}

const log = import.meta.env.DEV
  ? (message: string) => console.log(`[ws] ${message}`)
  : () => {};

// Same origin as the page: Vite proxies /ws to Node in development.
function endpoint(): string {
  const scheme = location.protocol === "https:" ? "wss:" : "ws:";
  return `${scheme}//${location.host}/ws`;
}

export function connect(): void {
  if (socket) return;

  const current = new WebSocket(endpoint());
  socket = current;
  requests = createRequestSender(current);

  current.addEventListener("open", () => log("connected"));
  current.addEventListener("error", () => log("connection error"));
  const onMessage = (event: MessageEvent<unknown>) => {
    if (socket !== current) return;
    const parsed = parseCommonMessage(event.data);
    if (!parsed.ok) {
      log(
        parsed.kind === "unsupported_version"
          ? "Your game version is incompatible with the server. Please refresh the page to load the latest version."
          : "invalid server message",
      );
      return;
    }
    if (!isPlayerConnectedMessage(parsed.message)) {
      log("invalid connection assignment");
      return;
    }
    // Assignment is stable for this socket; a later message cannot replace it.
    if (playerId !== undefined) return;
    playerId = parsed.message.payload.playerId;
    log(`playerId = ${playerId}`);
  };
  current.addEventListener("message", onMessage);
  current.addEventListener("close", (event) => {
    current.removeEventListener("message", onMessage);
    log(`disconnected (code ${event.code})`);
    if (socket === current) {
      socket = undefined;
      playerId = undefined;
      requests = undefined;
    }
  });
}

export function disconnect(): void {
  const current = socket;
  socket = undefined;
  playerId = undefined;
  requests = undefined;
  current?.close(1000);
}

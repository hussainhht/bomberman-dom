// The page's single browser WebSocket. It is a session-owned network effect, so it
// stays outside Rel3c state and screens; later features reuse this module instead
// of opening their own sockets. No automatic reconnect: recovery is manual (LOBBIES.md).
let socket: WebSocket | undefined;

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

  current.addEventListener("open", () => log("connected"));
  current.addEventListener("error", () => log("connection error"));
  current.addEventListener("close", (event) => {
    log(`disconnected (code ${event.code})`);
    if (socket === current) socket = undefined;
  });
}

export function disconnect(): void {
  const current = socket;
  socket = undefined;
  current?.close(1000);
}

import { parseCommonMessage } from "../../shared/protocol/common.js";
import { isClockPongMessage } from "../../shared/protocol/clock.js";
import { isPlayerConnectedMessage } from "../../shared/protocol/connection.js";
import { createClockSync, type Visibility } from "./clock.js";
import { createRequestSender, type JoinSendResult, type ChatSendResult, type MoveSendResult } from "./requests.js";
import { playersInsideMap, readGameStart, readGameUpdate, type GameCell, type MoveDirection } from "../../shared/protocol/game.js";
import { copyChatEntry, createChatMessage, createChatResult, isChatMessage, isChatResult } from "../../shared/protocol/chat.js";
import { createLobbyControlResult, isLobbyControlResult } from "../../shared/protocol/lobby-controls.js";
import type { MapId, RoomVisibility } from "../../shared/constants.js";
import { isPlayAgainResult, isRoomExpiredMessage } from "../../shared/protocol/lifecycle.js";
import { resetAuthoritative, routeAuthoritative } from "./authoritative.js";
import { readLobbyPositions } from "../../shared/protocol/lobby-movement.js";
import {
  isPlayerJoinedMessage,
  isRoomUpdateMessage,
  isSystemErrorMessage,
  type RoomServerMessage,
  type RoomUpdateMessage,
} from "../../shared/protocol/room.js";

// The page's single browser WebSocket. It is a session-owned network effect, so it
// stays outside Rel3c state and screens; later features reuse this module instead
// of opening their own sockets. No automatic reconnect: recovery is manual (LOBBIES.md).
let socket: WebSocket | undefined;
let playerId: string | undefined;
let roomId: string | undefined;
let room: RoomUpdateMessage["payload"] | undefined;
let revision: number | undefined;
let expectedTransfer: { roomId: string; requestId: string } | undefined;
let lastAdmissionCounter = 0;
let requests: ReturnType<typeof createRequestSender> | undefined;
// Current match context for this socket: the only match whose updates are applied.
// Plain data kept outside Rel3c state; replaced or dropped with the room/socket.
type MatchContext = {
  id: string;
  seq: number;
  tick: number;
  matchTimeMs: number;
  columns: number;
  rows: number;
  walls: readonly string[];
  blocks: readonly GameCell[];
  playerIds: ReadonlySet<string>;
};
let match: MatchContext | undefined;
// Removes every native handler this module attached to the current socket.
let detachSocket: (() => void) | undefined;
// Display-only browser-to-server clock mapping for this socket; a new socket starts
// with no estimate, since a server restart is a new clock domain.
let clock: ReturnType<typeof createClockSync> | undefined;
const listeners = new Set<(message: RoomServerMessage) => void>();
const closeListeners = new Set<() => void>();

// Probes pause while the tab is hidden (TIMING.md); the clock module stays DOM-free.
function pageVisibility(): Visibility {
  const page = typeof document === "undefined" ? undefined : document;
  return {
    visible: () => page?.visibilityState !== "hidden",
    subscribe(listener) {
      page?.addEventListener("visibilitychange", listener);
      return () => page?.removeEventListener("visibilitychange", listener);
    },
  };
}

export function subscribeConnectionClose(listener: () => void): () => void {
  closeListeners.add(listener);
  return () => {
    closeListeners.delete(listener);
  };
}

export function getPlayerId(): string | undefined {
  return playerId;
}

// Estimated server session time in milliseconds, or null while synchronizing.
// For countdown display only: it never starts or advances anything.
export function getServerTimeMs(): number | null {
  return clock?.serverTime() ?? null;
}

export function getRoomId(): string | undefined {
  return roomId;
}
export function getRoomState(): RoomUpdateMessage["payload"] | undefined {
  return room ? structuredClone(room) : undefined;
}
// Subscribers receive validated serializable data; callers own unsubscription.
export function subscribeRoomMessages(
  listener: (message: RoomServerMessage) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function sendJoin(nickname: string): JoinSendResult {
  return requests?.join(nickname) ?? { ok: false, reason: "not_connected" };
}
export function sendCreateLobby(nickname: string): JoinSendResult {
  return (
    requests?.createLobby(nickname) ?? { ok: false, reason: "not_connected" }
  );
}
export function sendJoinByCode(nickname: string, code: string): JoinSendResult {
  return (
    requests?.joinByCode(nickname, code) ?? {
      ok: false,
      reason: "not_connected",
    }
  );
}

export function sendMapChoice(roomId: string, mapId: MapId): JoinSendResult {
  return requests?.setMap(roomId, mapId) ?? { ok: false, reason: "not_connected" };
}
export function sendVisibility(roomId: string, visibility: RoomVisibility): JoinSendResult {
  return requests?.setVisibility(roomId, visibility) ?? { ok: false, reason: "not_connected" };
}

// A movement intention only: the browser never supplies positions, timing or identity.
// The match ID and numbering come from the validated start of the current match.
export function sendMovement(direction: MoveDirection): MoveSendResult {
  if (!match) return { ok: false, reason: "not_in_match" };
  return requests?.move(match.id, direction) ?? { ok: false, reason: "not_connected" };
}
export function sendLobbyMovement(direction: MoveDirection): MoveSendResult {
  if (!roomId || !room || (room.phase !== "waiting" && room.phase !== "countdown")) return { ok: false, reason: "not_in_lobby" };
  return requests?.lobbyMove(roomId, direction) ?? { ok: false, reason: "not_connected" };
}
export function getMatchId(): string | undefined {
  return match?.id;
}

export function sendChat(text: string): ChatSendResult {
  if (!roomId) return { ok: false, reason: "not_in_room" };
  return requests?.chat(text, roomId) ?? { ok: false, reason: "not_connected" };
}

// Results/replay UI supplies its retained completed room. One pending request,
// one shared socket, no automatic retries or speculative screen transition.
export function sendPlayAgain(sourceRoomId: string) {
  return requests?.playAgain(sourceRoomId) ?? { ok: false as const, reason: "not_connected" as const };
}

const log = import.meta.env?.DEV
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
  const sender = createRequestSender(current);
  requests = sender;
  const sync = createClockSync({
    now: () => performance.now(),
    probe: () => sender.probe(),
    visibility: pageVisibility(),
  });
  clock = sync;

  const onOpen = () => {
    log("connected");
    if (socket === current) sync.start();
  };
  const onError = () => log("connection error");
  const onMessage = (event: MessageEvent<unknown>) => {
    // t3 for a clock probe: captured before any parsing work.
    const receivedAtMs = performance.now();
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
    const message = parsed.message;
    if (message.type.startsWith("game:")) routeAuthoritative(message, { roomId, playerId });
    if (isClockPongMessage(message)) {
      sync.receive(
        message.requestId,
        message.payload.receivedAtMs,
        message.payload.sentAtMs,
        receivedAtMs,
      );
      return;
    }
    if (isPlayerConnectedMessage(message)) {
      // Assignment is stable for this socket; a later message cannot replace it.
      if (playerId !== undefined) return;
      playerId = message.payload.playerId;
      log(`playerId = ${playerId}`);
      return;
    }
    let accepted: RoomServerMessage;
    if (isPlayAgainResult(message)) {
      const source = sender.settleRematch(message.requestId);
      if (source === undefined) return;
      const p = message.payload;
      if (p.status === "accepted") {
        if (source !== p.data.sourceRoomId || (roomId !== undefined && roomId !== source)) return;
        expectedTransfer = { roomId: p.data.roomId, requestId: message.requestId };
      }
      accepted = { protocolVersion: 1, type: "request:result", requestId: message.requestId,
        payload: p.status === "accepted" ? { status: "accepted", data: { roomId: p.data.roomId, sourceRoomId: p.data.sourceRoomId } }
          : { status: "rejected", code: "REMATCH_UNAVAILABLE", message: p.message } };
    } else if (isRoomExpiredMessage(message)) {
      if (message.roomId !== roomId) return;
      roomId = undefined;
      room = undefined;
      revision = undefined;
      match = undefined;
      sender.resetRoom();
      accepted = { protocolVersion: 1, type: "room:expired", roomId: message.roomId, payload: { reason: "finished_timeout" } };
    } else if (isPlayerJoinedMessage(message)) {
      const admissionCounter = Number(message.requestId.slice(4));
      if (admissionCounter <= lastAdmissionCounter) return;
      const transfer = expectedTransfer?.roomId === message.roomId && expectedTransfer.requestId === message.requestId;
      if (
        message.payload.playerId !== playerId ||
        (roomId !== undefined && message.roomId !== roomId && !transfer)
      )
        return;
      // A repeated admission acknowledgement must never replay stale history.
      if (roomId === message.roomId) return;
      if (transfer) {
        sender.resetRoom();
        expectedTransfer = undefined;
        match = undefined;
        room = undefined;
        resetAuthoritative();
      }
      roomId = message.roomId;
      lastAdmissionCounter = admissionCounter;
      revision = undefined;
      log(`roomId = ${roomId}`);
      accepted = {
        protocolVersion: 1, type: "player:joined", requestId: message.requestId, roomId,
        payload: { playerId: message.payload.playerId, chatHistory: (message.payload.chatHistory ?? []).map(copyChatEntry) },
      };
    } else if (isRoomUpdateMessage(message)) {
      if (
        message.roomId !== roomId ||
        !message.payload.players.some((player) => player.id === playerId)
      )
        return;
      if (revision !== undefined && (message.revision === undefined || message.revision <= revision)) return;
      revision = message.revision;
      const payload = message.payload;
      if (payload.phase === "finished") match = undefined;
      room = {
        phase: payload.phase,
        players: payload.players.map(player => ({ id: player.id, nickname: player.nickname })),
        ...(payload.code !== undefined ? { code: payload.code } : {}),
        ...(payload.visibility !== undefined ? { visibility: payload.visibility } : {}),
        ...(payload.mapId !== undefined ? { mapId: payload.mapId } : {}),
        ...(payload.hostPlayerId !== undefined ? { hostPlayerId: payload.hostPlayerId } : {}),
        ...(payload.deadlineMs !== undefined ? { deadlineMs: payload.deadlineMs } : {}),
        ...(payload.lobby !== undefined ? { lobby: readLobbyPositions(payload.lobby, payload.players.map(player => player.id))! } : {}),
      };
      log(`room:update = ${JSON.stringify(room)}`);
      accepted = { protocolVersion: 1, type: "room:update", roomId: message.roomId,
        ...(revision !== undefined ? { revision } : {}), payload: structuredClone(room) };
    } else if (message.type === "game:start") {
      // One start per room on this socket; a repeat or foreign room is stale context.
      const start = readGameStart(message);
      if (!start || match !== undefined || start.roomId !== roomId || playerId === undefined) return;
      const ids = new Set(Object.keys(start.payload.state.players));
      if (!ids.has(playerId) || !playersInsideMap(start.payload.state.players, start.payload.map.columns, start.payload.map.rows)) return;
      match = {
        id: start.matchId, seq: 0, tick: 0, matchTimeMs: 0,
        columns: start.payload.map.columns, rows: start.payload.map.rows,
        walls: start.payload.map.walls, blocks: start.payload.map.blocks, playerIds: ids,
      };
      log(`game:start match=${match.id}`);
      accepted = start;
    } else if (message.type === "game:update") {
      const update = readGameUpdate(message);
      if (!update || !match || update.roomId !== roomId || update.matchId !== match.id) return;
      // Duplicate, older or time-reversed data cannot change current state.
      if (update.seq <= match.seq || update.tick < match.tick || update.matchTimeMs < match.matchTimeMs) return;
      const ids = Object.keys(update.payload.state.players);
      if (ids.length !== match.playerIds.size || !ids.every((id) => match!.playerIds.has(id))) return;
      if (!playersInsideMap(update.payload.state.players, match.columns, match.rows)) return;
      match.seq = update.seq;
      match.tick = update.tick;
      match.matchTimeMs = update.matchTimeMs;
      accepted = update;
    } else if (isChatMessage(message)) {
      if (message.roomId !== roomId) return;
      accepted = createChatMessage(message.roomId, { ...message.payload, serverTimeMs: message.serverTimeMs });
    } else if (isChatResult(message) &&
      (message.payload.status !== "accepted" || message.payload.data.roomId === roomId) &&
      sender.settleChat(message.requestId, roomId)) {
      const p = message.payload;
      if (p.status === "accepted" && p.data.roomId !== roomId) return;
      accepted = createChatResult(message.requestId, p.status === "accepted"
        ? { status: "accepted", data: { roomId: p.data.roomId, messageId: p.data.messageId } }
        : { status: "rejected", code: p.code, message: p.message });
    } else if (isLobbyControlResult(message)) {
      if (!sender.settleControl(message.requestId, roomId)) return;
      accepted = createLobbyControlResult(message.requestId, message.payload.status === "rejected"
        ? { code: message.payload.code, message: message.payload.message } : undefined);
    } else if (isSystemErrorMessage(message)) {
      if (message.requestId !== null) {
        sender.settleControl(message.requestId, roomId);
        sender.settleChat(message.requestId, roomId);
        sender.settleRematch(message.requestId);
      }
      log(message.payload.message);
      accepted = message;
    } else {
      log("invalid server message");
      return;
    }
    for (const listener of listeners) listener(structuredClone(accepted));
  };
  const onClose = (event: Event) => {
    detach();
    log(`disconnected (code ${(event as CloseEvent).code})`);
    sync.stop();
    if (socket === current) {
      socket = undefined;
      clock = undefined;
      playerId = undefined;
      roomId = undefined;
      match = undefined;
      room = undefined;
      revision = undefined;
      expectedTransfer = undefined;
      lastAdmissionCounter = 0;
      resetAuthoritative();
      requests = undefined;
      for (const listener of closeListeners) listener();
    }
  };
  const detach = () => {
    current.removeEventListener("open", onOpen);
    current.removeEventListener("error", onError);
    current.removeEventListener("message", onMessage);
    current.removeEventListener("close", onClose);
    if (detachSocket === detach) detachSocket = undefined;
  };
  detachSocket = detach;
  current.addEventListener("open", onOpen);
  current.addEventListener("error", onError);
  current.addEventListener("message", onMessage);
  current.addEventListener("close", onClose);
}

export function disconnect(): void {
  const current = socket;
  clock?.stop();
  clock = undefined;
  socket = undefined;
  playerId = undefined;
  roomId = undefined;
  match = undefined;
  room = undefined;
  revision = undefined;
  expectedTransfer = undefined;
  lastAdmissionCounter = 0;
  resetAuthoritative();
  requests = undefined;
  // The owner is retiring this session: no handler may run for it after this point.
  detachSocket?.();
  current?.close(1000);
  if (current) for (const listener of closeListeners) listener();
}

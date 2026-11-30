import {
  createPlayerJoinMessage,
  hasNicknameText,
  createPrivateLobbyMessage,
  createJoinByCodeMessage,
  type LobbyAdmissionMessage,
} from "../../src/shared/protocol/join.js";
import { createClockPingMessage } from "../../src/shared/protocol/clock.js";
import { isRoomCode, normalizeRoomCode } from "../../src/shared/room-code.js";
import { createMapChoiceMessage, createMapSizeMessage, createVisibilityMessage, isLobbyControlMessage, type LobbyControlMessage } from "../../src/shared/protocol/lobby-controls.js";
import type { MapId, MapSize, RoomVisibility } from "../../src/shared/constants.js";
import { validateChatText, type ChatTextCode } from "../../src/shared/chat.js";
import { createChatSendMessage, type ChatSendMessage } from "../../src/shared/protocol/chat.js";
import { createPlayerMoveMessage, isMoveDirection, type MoveDirection, type PlayerMoveMessage } from "../../src/shared/protocol/game.js";
import { createPlayAgainRequest, type PlayAgainRequest } from "../../src/shared/protocol/lifecycle.js";
import { createLobbyMove, type LobbyMoveRequest } from "../../src/shared/protocol/lobby-movement.js";

export type JoinSendFailure =
  | "empty_nickname"
  | "invalid_code"
  | "invalid_option"
  | "request_limit_reached"
  | "not_connected"
  | "too_large"
  | "send_failed"
  | "request_id_exhausted";

export type JoinSendResult =
  | { ok: true }
  | { ok: false; reason: JoinSendFailure };

// A clock probe shares the connection's request counter; the caller correlates the
// pong by this ID, so a failed send reports no ID and is never retried or queued.
export type ProbeSendResult =
  | { ok: true; requestId: string }
  | { ok: false; reason: JoinSendFailure };

export type ChatSendResult =
  | { ok: true; requestId: string }
  | { ok: false; reason: JoinSendFailure | ChatTextCode | "chat_pending" | "not_in_room" };

// A movement intention is a direction plus the next number in this player's movement
// sequence for the current match (TIMING.md); the number is consumed only when sent.
export type MoveSendResult =
  | { ok: true; inputSeq: number }
  | { ok: false; reason: JoinSendFailure | "invalid_direction" | "input_sequence_exhausted" | "not_in_match" | "not_in_lobby" };

type RequestTransport = {
  readonly readyState: number;
  send(message: string): void;
};

// One adapter/counter per socket, outside Rel3c state. Future requests must share
// this counter; replacing a socket creates a fresh adapter. No retries/queue.
export function createRequestSender(transport: RequestTransport) {
  let nextRequest = 1;
  const pendingControls = new Map<string, string>();
  let pendingChat: { requestId: string; roomId: string } | undefined;
  let pendingRematch: { requestId: string; roomId: string } | undefined;
  // Movement numbering restarts for every match ID and never wraps or repeats.
  let movement: { matchId: string; nextInputSeq: number } | undefined;
  let lobbyMovement: { roomId: string; nextInputSeq: number } | undefined;
  const send = (
    make: (id: string) => LobbyAdmissionMessage | LobbyControlMessage | ChatSendMessage | PlayerMoveMessage | PlayAgainRequest | LobbyMoveRequest,
    controlRoomId?: string,
  ): JoinSendResult => {
    if (transport.readyState !== WebSocket.OPEN)
      return { ok: false, reason: "not_connected" };
    if (!Number.isSafeInteger(nextRequest))
      return { ok: false, reason: "request_id_exhausted" };

    const requestId = `req_${nextRequest}`;
    const request = make(requestId);
    if (controlRoomId !== undefined) {
      if (!isLobbyControlMessage(request)) return { ok: false, reason: "invalid_option" };
      if (pendingControls.size >= 32) return { ok: false, reason: "request_limit_reached" };
    }
    const message = JSON.stringify(request);
    // Approved inclusive 8 KiB UTF-8 client-message cap (INTERFACES.md).
    if (new TextEncoder().encode(message).byteLength > 8192) {
      return { ok: false, reason: "too_large" };
    }

    nextRequest += 1;
    if (controlRoomId !== undefined) pendingControls.set(requestId, controlRoomId);
    try {
      transport.send(message);
      return { ok: true };
    } catch {
      pendingControls.delete(requestId);
      // A failed send is never queued/retried, and its ID is never reused.
      return { ok: false, reason: "send_failed" };
    }
  };
  const admission = (nickname: string, make: (id: string) => LobbyAdmissionMessage): JoinSendResult =>
    hasNicknameText(nickname) ? send(make) : { ok: false, reason: "empty_nickname" };
  return {
    playAgain(roomId: string): ProbeSendResult {
      if (pendingRematch) return { ok: false, reason: "request_limit_reached" };
      let requestId = "";
      const result = send(id => { requestId = id; return createPlayAgainRequest(roomId, id); });
      if (!result.ok) return result;
      pendingRematch = { requestId, roomId };
      return { ok: true, requestId };
    },
    settleRematch(requestId: string): string | undefined {
      if (pendingRematch?.requestId !== requestId) return undefined;
      const source = pendingRematch.roomId;
      pendingRematch = undefined;
      return source;
    },
    resetRoom(): void {
      pendingControls.clear();
      pendingChat = undefined;
      movement = undefined;
      lobbyMovement = undefined;
    },
    lobbyMove(roomId: string, direction: MoveDirection): MoveSendResult {
      if (!isMoveDirection(direction)) return { ok: false, reason: "invalid_direction" };
      const context = lobbyMovement?.roomId === roomId ? lobbyMovement : { roomId, nextInputSeq: 1 };
      if (!Number.isSafeInteger(context.nextInputSeq)) return { ok: false, reason: "input_sequence_exhausted" };
      const result = send(id => createLobbyMove(roomId, context.nextInputSeq, direction, id));
      if (!result.ok) return result;
      const inputSeq = context.nextInputSeq++;
      lobbyMovement = context;
      return { ok: true, inputSeq };
    },
    chat(text: string, roomId: string): ChatSendResult {
      if (pendingChat) return { ok: false, reason: "chat_pending" };
      const validated = validateChatText(text);
      if (!validated.ok) return { ok: false, reason: validated.code };
      let requestId = "";
      const result = send(id => { requestId = id; return createChatSendMessage(text, id); });
      if (!result.ok) return result;
      pendingChat = { requestId, roomId };
      return { ok: true, requestId };
    },
    settleChat(requestId: string, currentRoomId: string | undefined): boolean {
      if (pendingChat?.requestId !== requestId) return false;
      const matches = pendingChat.roomId === currentRoomId;
      pendingChat = undefined;
      return matches;
    },
    move(matchId: string, direction: MoveDirection): MoveSendResult {
      if (!isMoveDirection(direction)) return { ok: false, reason: "invalid_direction" };
      const context = movement?.matchId === matchId ? movement : { matchId, nextInputSeq: 1 };
      if (!Number.isSafeInteger(context.nextInputSeq)) return { ok: false, reason: "input_sequence_exhausted" };
      const inputSeq = context.nextInputSeq;
      const result = send(id => createPlayerMoveMessage(matchId, inputSeq, direction, id));
      if (!result.ok) return result;
      context.nextInputSeq = inputSeq + 1;
      movement = context;
      return { ok: true, inputSeq };
    },
    setMap: (roomId: string, mapId: MapId) => send(id => createMapChoiceMessage(roomId, mapId, id), roomId),
    setMapSize: (roomId: string, mapSize: MapSize) => send(id => createMapSizeMessage(roomId, mapSize, id), roomId),
    setVisibility: (roomId: string, visibility: RoomVisibility) => send(id => createVisibilityMessage(roomId, visibility, id), roomId),
    settleControl(requestId: string, currentRoomId: string | undefined): boolean {
      const originalRoomId = pendingControls.get(requestId);
      pendingControls.delete(requestId);
      return originalRoomId !== undefined && originalRoomId === currentRoomId;
    },
    probe(): ProbeSendResult {
      if (transport.readyState !== WebSocket.OPEN)
        return { ok: false, reason: "not_connected" };
      if (!Number.isSafeInteger(nextRequest))
        return { ok: false, reason: "request_id_exhausted" };
      const requestId = `req_${nextRequest}`;
      nextRequest += 1;
      try {
        transport.send(JSON.stringify(createClockPingMessage(requestId)));
        return { ok: true, requestId };
      } catch {
        return { ok: false, reason: "send_failed" };
      }
    },
    join: (nickname: string) =>
      admission(nickname, (id) => createPlayerJoinMessage(nickname, id)),
    createLobby: (nickname: string) =>
      admission(nickname, (id) => createPrivateLobbyMessage(nickname, id)),
    joinByCode(nickname: string, draft: string): JoinSendResult {
      const code = normalizeRoomCode(draft);
      if (!isRoomCode(code)) return { ok: false, reason: "invalid_code" };
      return admission(nickname, (id) =>
        createJoinByCodeMessage(nickname, code, id),
      );
    },
  };
}

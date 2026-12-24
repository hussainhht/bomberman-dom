// TESTING ONLY: a second authoritative player on this PC. Remove before development.
// Identity stays on the WebSocket, so this seat opens its own connection.

import { PROTOCOL_VERSION, type CommonMessage } from "../../shared/protocol/common.js";
import { createLobbyMove } from "../../shared/protocol/lobby-movement.js";
import { createConnection, type BrowserConnection } from "../network/connection.js";
import {
  createIntentionCommandDestination,
  createRequestIdAllocator,
  type RequestIdAllocator,
} from "../input/boundary.js";
import {
  type CommandDestination,
  type GameplayKeyMap,
  type InputController,
} from "../input/controller.js";
import type { KeyboardPartnerView } from "../state.js";
import { defaultSettings, gameplayKeyMap } from "../input/settings.js";
import { createPauseClient } from "../arena/pause-client.js";

export const TESTING_DISCLAIMER = "Same-keyboard mode is for local development testing only.";
export const PARTNER_KEY_LINE = "Second player on this PC: Arrow keys move, Enter bomb, / ability";
export const PARTNER_IDLE_DETAIL = "Arrow keys also move you until the second player is added.";

export const localTestKeys = gameplayKeyMap(defaultSettings(), true);

export const partnerTestKeys: GameplayKeyMap = {
  physical: {
    ArrowUp: "up",
    ArrowLeft: "left",
    ArrowDown: "down",
    ArrowRight: "right",
    Enter: "bomb",
    NumpadEnter: "bomb",
    Slash: "ability",
  },
  fallback: {
    ArrowUp: "up",
    ArrowLeft: "left",
    ArrowDown: "down",
    ArrowRight: "right",
    Enter: "bomb",
    "/": "ability",
  },
};

const idleDestination: CommandDestination = {
  contextId: undefined,
  commands: { move: () => {}, bomb: () => {} },
  usable: () => false,
  combat: false,
};

export interface KeyboardPartner {
  connect(roomCode: string): void;
  votePause(accept: boolean): void;
  disconnect(): void;
  dispose(): void;
}

export function createKeyboardPartner(options: {
  url: string;
  controller: InputController;
  onChange: (view: KeyboardPartnerView) => void;
}): KeyboardPartner {
  let connection: BrowserConnection | null = null;
  let allocator: RequestIdAllocator | null = null;
  let joinRequestId: string | null = null;
  let nickname = "Arrow Pad";
  let roomId: string | null = null;
  let playerId: string | null = null;
  let matchId: string | null = null;
  let pauseClient: ReturnType<typeof createPauseClient> | null = null;
  let canVotePause = false;
  let status: KeyboardPartnerView["status"] = "off";
  let detail = PARTNER_IDLE_DETAIL;
  let suppressClose = false;
  let silent = false;

  function publish() {
    if (silent) return;
    options.onChange({ status, detail, canVotePause });
  }

  const identity = () => roomId && matchId && playerId ? { roomId, matchId, playerId } : null;

  function refreshPauseVote() {
    const seat = identity();
    const next = Boolean(seat && pauseClient?.project(seat, true, null, performance.now()).canVote);
    if (next === canVotePause) return;
    canVotePause = next;
    publish();
  }

  function closeSocket() {
    const current = connection, seat = roomId, leaveId = allocator?.next() ?? "";
    connection = null;
    allocator = null;
    joinRequestId = null;
    roomId = null;
    playerId = null;
    matchId = null;
    pauseClient = null;
    canVotePause = false;
    if (!current) return;
    // Without this the server would hold the seat for someone coming back.
    if (seat && current.getStatus() === "open") {
      current.send({ protocolVersion: PROTOCOL_VERSION, type: "player:leave", requestId: leaveId, roomId: seat, payload: {} });
    }
    suppressClose = true;
    current.dispose();
    suppressClose = false;
  }

  function park() {
    options.controller.setEnabled(false);
    options.controller.replaceDestination(idleDestination);
  }

  function fail(text: string) {
    closeSocket();
    park();
    nickname = "Arrow Pad";
    status = "failed";
    detail = text;
    publish();
  }

  function sendJoin(roomCode: string) {
    if (!connection || !allocator || connection.getStatus() !== "open") {
      fail("Arrow-key player could not reach the server.");
      return;
    }
    const requestId = allocator.next();
    joinRequestId = requestId;
    const message: CommonMessage = {
      protocolVersion: PROTOCOL_VERSION,
      type: "player:join",
      requestId,
      payload: { nickname, mode: "code", code: roomCode },
    };
    const sent = connection.send(message);
    if (!sent.ok) fail("Arrow-key player could not join the room.");
  }

  function onMessage(message: CommonMessage, roomCode: string) {
    if (message.type === "request:result" && message.requestId === joinRequestId) {
      const result = message.payload.status;
      if (result === "rejected") {
        if (message.payload.code === "NICKNAME_TAKEN" && nickname === "Arrow Pad") {
          nickname = "Keys 2";
          sendJoin(roomCode);
          return;
        }
        const text = message.payload.message;
        fail(typeof text === "string" ? text : "Could not add the arrow-key player.");
        return;
      }
      if (result === "accepted") {
        const data = message.payload.data;
        roomId = data && typeof data === "object" && "roomId" in data && typeof data.roomId === "string" ? data.roomId : null;
        playerId = data && typeof data === "object" && "playerId" in data && typeof data.playerId === "string" ? data.playerId : null;
        if (roomId) {
          options.controller.setEnabled(true);
          options.controller.replaceDestination({
            contextId: roomId, combat: false,
            usable: () => connection?.getStatus() === "open" && status === "joined",
            commands: {
              move(direction, inputSeq) {
                if (roomId && connection && allocator) connection.send(createLobbyMove(roomId, inputSeq, direction, allocator.next()));
              },
              bomb() {},
            },
          });
        }
        status = "joined";
        detail = `${nickname} is in this lobby. Arrow keys move; Enter bombs when the match starts.`;
        publish();
      }
      return;
    }

    if (message.type === "room:update" && message.roomId === roomId && status === "joined") {
      const phase = message.payload.phase;
      const deadline = message.payload.countdownEndsAtMs;
      if (phase !== "waiting" && phase !== "countdown" ||
          phase === "countdown" && typeof deadline === "number" && typeof message.serverTimeMs === "number" && message.serverTimeMs >= deadline - 3000) {
        options.controller.reset();
        options.controller.setEnabled(false);
      } else {
        options.controller.setEnabled(true);
      }
      return;
    }
    const seat = identity();
    if (seat && pauseClient) {
      if (pauseClient.accept(message, seat, performance.now()) ||
          (message.type === "request:result" && pauseClient.handleReply(message, performance.now()))) refreshPauseVote();
    }
    if (message.type === "game:end" && message.matchId === matchId) {
      matchId = null;
      pauseClient?.reset();
      refreshPauseVote();
      park();
      return;
    }
    if (message.type !== "game:start" || !connection || !allocator) return;
    if (typeof message.matchId !== "string" || message.roomId !== roomId) return;
    matchId = message.matchId;
    options.controller.setEnabled(true);
    options.controller.replaceDestination(createIntentionCommandDestination({
      context: { kind: "match", matchId },
      connection,
      requestAllocator: allocator,
      ...(message.payload.gameMode === "bad_blood" ? { onAbility() {} } : {}),
    }));
    pauseClient = createPauseClient(connection, allocator);
    status = "in_match";
    detail = `${nickname} is in the match. Arrow keys move, Enter places a bomb.`;
    publish();
  }

  return {
    votePause(accept) {
      const seat = identity();
      if (!seat || !canVotePause || !pauseClient) return;
      pauseClient.send("game:pause-vote", seat, performance.now(), accept);
      refreshPauseVote();
    },
    connect(roomCode: string) {
      if (status === "connecting" || status === "joined" || status === "in_match") return;
      const code = roomCode.trim().toUpperCase();
      if (!/^[ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/.test(code)) {
        status = "failed";
        detail = "Room code is not ready yet.";
        publish();
        return;
      }
      closeSocket();
      park();
      nickname = "Arrow Pad";
      const next = createConnection({ url: options.url });
      const nextAllocator = createRequestIdAllocator();
      connection = next;
      allocator = nextAllocator;
      status = "connecting";
      detail = "Connecting arrow-key player...";
      publish();
      next.subscribe(note => {
        if (connection !== next) return;
        if (note.kind === "status" && note.status === "open") sendJoin(code);
        if (note.kind === "status" && (note.status === "closed" || note.status === "disposed")) {
          if (suppressClose || status === "failed" || status === "off") return;
          fail("Arrow-key player disconnected.");
        }
        if (note.kind === "message") onMessage(note.message, code);
      });
      next.connect();
    },
    disconnect() {
      if (status === "off" && connection === null) return;
      closeSocket();
      park();
      nickname = "Arrow Pad";
      status = "off";
      detail = PARTNER_IDLE_DETAIL;
      publish();
    },
    dispose() {
      silent = true;
      closeSocket();
    },
  };
}

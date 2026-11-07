// TESTING ONLY: a second authoritative player on this PC. Remove before development.
// Identity stays on the WebSocket, so this seat opens its own connection.

import { PROTOCOL_VERSION, type CommonMessage } from "../../shared/protocol/common.js";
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

export const TESTING_DISCLAIMER = "Same-keyboard mode is for local development testing only.";
export const LOCAL_KEY_LINE = "You: W A S D move, Space bomb";
export const PARTNER_KEY_LINE = "Second player on this PC: Arrow keys move, Enter bomb";
export const PARTNER_IDLE_DETAIL = "Arrow keys also move you until the second player is added.";

export const localTestKeys: GameplayKeyMap = {
  physical: {
    KeyW: "up",
    KeyA: "left",
    KeyS: "down",
    KeyD: "right",
    Space: "bomb",
  },
  fallback: {
    w: "up",
    a: "left",
    s: "down",
    d: "right",
    " ": "bomb",
  },
};

export const partnerTestKeys: GameplayKeyMap = {
  physical: {
    ArrowUp: "up",
    ArrowLeft: "left",
    ArrowDown: "down",
    ArrowRight: "right",
    Enter: "bomb",
    NumpadEnter: "bomb",
  },
  fallback: {
    ArrowUp: "up",
    ArrowLeft: "left",
    ArrowDown: "down",
    ArrowRight: "right",
    Enter: "bomb",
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
  let status: KeyboardPartnerView["status"] = "off";
  let detail = PARTNER_IDLE_DETAIL;
  let suppressClose = false;
  let silent = false;

  function publish() {
    if (silent) return;
    options.onChange({ status, detail });
  }

  function closeSocket() {
    const current = connection;
    connection = null;
    allocator = null;
    joinRequestId = null;
    if (!current) return;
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
        status = "joined";
        detail = `${nickname} is in this lobby. Arrow keys move and Enter bombs when the match starts.`;
        publish();
      }
      return;
    }

    if (message.type !== "game:start" || !connection || !allocator) return;
    const matchId = message.matchId;
    if (typeof matchId !== "string") return;
    options.controller.setEnabled(true);
    options.controller.replaceDestination(createIntentionCommandDestination({
      context: { kind: "match", matchId },
      connection,
      requestAllocator: allocator,
    }));
    status = "in_match";
    detail = `${nickname} is in the match. Arrow keys move, Enter places a bomb.`;
    publish();
  }

  return {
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

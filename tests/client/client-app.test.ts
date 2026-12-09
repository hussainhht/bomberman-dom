import assert from "node:assert/strict";
import test from "node:test";
import {
  initialClientAppState,
  clientAppSchema,
} from "../../src/client/state.js";
import {
  ClientSessionController,
  type ChatSubmission,
  type RoomPlayerSummary,
} from "../../src/client/session/lifecycle.js";
import {
  createConnection,
  type BrowserConnection,
} from "../../src/client/network/connection.js";
import type { CommonMessage } from "../../src/shared/protocol/common.js";
import { createApp } from "Rel3c";
import { lobbySprite } from "../../src/client/screens/lobby-presentation.js";

class MockWebSocket {
  static instances: MockWebSocket[] = [];
  url: string;
  readyState = 1; // OPEN
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  sentData: string[] = [];

  constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
  }

  simulateOpen() {
    this.readyState = 1;
    this.onopen?.();
  }

  simulateMessage(data: string) {
    this.onmessage?.({ data });
  }

  send(data: string) {
    this.sentData.push(data);
  }

  close() {
    this.readyState = 3;
    this.onclose?.();
  }
}

function createMockConnection() {
  return createConnection({
    url: "ws://localhost:3000/ws",
    WebSocketImpl: MockWebSocket as unknown as typeof WebSocket,
    validateIncoming(raw) {
      try {
        const data = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (typeof data === "object" && data !== null && "type" in data) {
          return { ok: true, message: data as unknown as CommonMessage };
        }
      } catch { /* ignore */ }
      return { ok: false, kind: "invalid_shape" };
    },
    validateOutgoing(data) {
      return { ok: true, message: data };
    },
  });
}

test("initialClientAppState initializes with entry screen and default layout", () => {
  const state = initialClientAppState();
  assert.equal(state.screen, "entry");
  assert.equal(state.connectionStatus, "idle");
  assert.equal(state.nickname, "");
  assert.equal(state.roomCodeInput, "");
  assert.equal(state.roomId, null);
  assert.equal(state.roomCode, null);
  assert.equal(state.phase, "waiting");
  assert.equal(state.layout.width, 1280);
  assert.equal(state.layout.height, 720);
  assert.equal(state.postMatch.replayActive, false);
});

test("clientAppSchema actions update state reactively", () => {
  const app = createApp({
    initialState: initialClientAppState(),
    schema: clientAppSchema,
    view: () => null as any,
  });

  // Resize
  app.actions.resize({ width: 1920, height: 1080 });
  assert.equal(app.state.layout.width, 1920);
  assert.equal(app.state.layout.height, 1080);

  // Form fields
  app.actions.setNickname("Walter");
  assert.equal(app.state.nickname, "Walter");

  app.actions.setRoomCodeInput("ABCDEF");
  assert.equal(app.state.roomCodeInput, "ABCDEF");

  app.actions.setChatDraft("Hello world");
  assert.equal(app.state.chatDraft, "Hello world");

  // Replay toggle
  app.actions.openReplay();
  assert.equal(app.state.postMatch.replayActive, true);
  app.actions.closeReplay();
  assert.equal(app.state.postMatch.replayActive, false);

  // Outcome
  app.actions.setOutcome({
    kind: "winner",
    winnerPlayerId: "p1",
    reason: "last_player_standing",
    endedAtMatchTimeMs: 120000,
  });
  assert.equal(app.state.screen, "results");
  assert.equal(app.state.outcome?.winnerPlayerId, "p1");

  app.dispose();
});

test("screen transitions release exited scene state and keep the result through room expiry", t => {
  const connection = createMockConnection();
  const controller = new ClientSessionController({ connection });
  const app = createApp({ initialState: initialClientAppState(), schema: clientAppSchema });
  t.after(() => { app.dispose(); controller.dispose(); connection.dispose(); });
  const entry = controller.getState();
  const waiting = { ...entry, screen: "countdown" as const, roomId: "room_1", countdownEndsAtMs: 10000 };
  app.actions.updateFromSession(waiting);
  app.actions.showLobbyFrame({ time: 8000, avatars: [{
    id: "p1", nickname: "Walter", characterId: "walter_white", appearance: "walter", isHost: true,
    x: 1.5, y: 1.5, facing: "down", moving: false, boarded: false, local: true, cabinProgress: null,
    ...lobbySprite("walter", "down", false, 8000),
  }] });
  assert.equal(app.state.lobbyAvatars.length, 1);
  assert.equal(app.state.countdownSeconds, 2);
  app.actions.updateFromSession(waiting);
  assert.equal(app.state.sceneTimeMs, 8000, "the same deadline retains the sampled time");
  app.actions.showLobbyFrame({ time: 11000, avatars: [] });
  assert.equal(app.state.countdownSeconds, 0);
  assert.equal(app.state.screen, "countdown", "only server admission to the match ends the countdown");
  app.actions.updateFromSession({ ...waiting, screen: "waiting", countdownEndsAtMs: null });
  assert.equal(app.state.sceneTimeMs, null);
  assert.equal(app.state.phase, "waiting");
  app.actions.updateFromSession({ ...waiting, countdownEndsAtMs: 20000, countdownRemainingMs: 10000 });
  assert.equal(app.state.countdownSeconds, 10);

  const arena = { ...waiting, screen: "arena" as const, matchId: "match_1", countdownEndsAtMs: null };
  app.actions.updateFromSession(arena);
  assert.equal(app.state.lobbyAvatars.length, 0);
  assert.equal(app.state.sceneTimeMs, null);
  app.actions.syncSceneEntities([{ id: "block", kind: "block", x: 1.5, y: 1.5 }]);
  app.actions.setArenaMap({ settingId: "desert_rv", columns: 3, rows: 3, walls: ["###", "#.#", "###"], artwork: true });
  app.actions.updateMatchTime("00:00");
  app.actions.setOutcome({ kind: "draw", reason: "time_limit", winnerPlayerId: null, endedAtMatchTimeMs: 300000 });
  app.actions.openReplay();
  app.actions.updateFromSession({ ...arena, screen: "results", roomId: null, connectionStatus: "closed" });
  assert.equal(app.state.sceneEntities.length, 1);
  assert.equal(app.state.arenaMap.settingId, "desert_rv");
  assert.equal(app.state.outcome?.reason, "time_limit");
  assert.equal(app.state.postMatch.replayActive, true);

  app.actions.updateFromSession(entry);
  assert.equal(app.state.sceneEntities.length, 0);
  assert.equal(app.state.arenaMap.walls.length, 0);
  assert.equal(app.state.matchTime, "05:00");
  assert.equal(app.state.outcome, null);
  assert.equal(app.state.postMatch.replayActive, false);
});

test("match chat keeps drafts and pending acknowledgement while moving from play to results", t => {
  const connection = createMockConnection();
  const controller = new ClientSessionController({ connection });
  const app = createApp({ initialState: initialClientAppState(), schema: clientAppSchema });
  t.after(() => { app.dispose(); controller.dispose(); connection.dispose(); });

  const arena = { ...controller.getState(), screen: "arena" as const, connectionStatus: "open" as const,
    roomId: "room_1", matchId: "match_1" };
  app.actions.updateFromSession(arena);
  app.actions.setChatDraft("still being delivered");
  app.actions.setRoomChat({ open: true, pending: true });
  app.actions.updateFromSession(arena);
  assert.equal(app.state.chatOpen, true);

  const results = { ...arena, screen: "results" as const };
  app.actions.updateFromSession(results);
  assert.equal(app.state.chatOpen, false);
  assert.equal(app.state.chatPending, true);
  assert.equal(app.state.chatDraft, "still being delivered");

  app.actions.setRoomChat({ open: true, pending: false });
  app.actions.openReplay();
  assert.equal(app.state.chatOpen, false);
  app.actions.setRematchStatus({ status: "pending" });
  app.actions.updateFromSession({ ...results, roomId: null });
  assert.equal(app.state.chatOpen, false);
  assert.equal(app.state.chatPending, false);
  assert.equal(app.state.chatDraft, "");
  assert.equal(app.state.postMatch.replayActive, true);
  assert.equal(app.state.postMatch.rematchStatus, "failed");
});

test("shared room chat keeps bounded history and preserves previews while chat is open", t => {
  const connection = createMockConnection();
  const controller = new ClientSessionController({ connection });
  const app = createApp({ initialState: initialClientAppState(), schema: clientAppSchema });
  t.after(() => { app.dispose(); controller.dispose(); connection.dispose(); });

  const waiting = { ...controller.getState(), screen: "waiting" as const, connectionStatus: "open" as const, roomId: "room_1" };
  app.actions.updateFromSession(waiting);
  const history = Array.from({ length: 102 }, (_, index) => ({
    id: `chat_${index}`, senderPlayerId: "player_1", senderNickname: "Walter", text: `Message ${index}`, timestampMs: index,
  }));
  const before = app.state;
  app.actions.setChatHistory(history);
  assert.equal(app.state.chatMessages.length, 100);
  assert.equal(app.state.chatMessages[0]?.id, "chat_2");
  assert.equal(app.state.players, before.players);
  assert.equal(app.state.sceneEntities, before.sceneEntities);

  app.actions.setChatPreviews(history.slice(-4));
  assert.deepEqual(app.state.chatPreviews.map(message => message.id), ["chat_99", "chat_100", "chat_101"]);
  const previews = app.state.chatPreviews;
  app.actions.setRoomChat({ open: true });
  assert.equal(app.state.chatPreviews, previews);
  app.actions.setRoomChat({ open: false });
  assert.equal(app.state.chatPreviews, previews);
  app.actions.setRoomChat({ open: true });
  const arena = { ...waiting, screen: "arena" as const, matchId: "match_1", chatMessages: history.slice(-100) };
  app.actions.updateFromSession(arena);
  assert.equal(app.state.chatOpen, false);
  assert.deepEqual(app.state.chatPreviews, []);
  assert.equal(app.state.chatMessages.at(-1)?.id, "chat_101");

  app.actions.setChatPreviews(history.slice(-1));
  app.actions.updateFromSession({ ...arena, roomId: "room_2", chatMessages: [] });
  assert.deepEqual(app.state.chatMessages, []);
  assert.deepEqual(app.state.chatPreviews, []);
});

test("session correlates an in-flight arena chat acknowledgement after match completion", t => {
  const connection = createMockConnection();
  connection.connect();
  const ws = MockWebSocket.instances.at(-1)!;
  ws.simulateOpen();
  const controller = new ClientSessionController({ connection });
  t.after(() => { controller.dispose(); connection.dispose(); });

  controller.transitionScreen("arena", { roomId: "room_1", matchId: "match_1" });
  const outcomes: ChatSubmission[] = [];
  assert.equal(controller.sendChatMessage("last arena chat", result => outcomes.push(result)), true);
  const requestId = JSON.parse(ws.sentData.at(-1)!).requestId;
  controller.transitionScreen("results", { roomId: "room_1", matchId: "match_1" });
  assert.equal(controller.sendChatMessage("blocked while the first message is pending"), false);
  ws.simulateMessage(JSON.stringify({ protocolVersion: 1, type: "request:result", requestId,
    payload: { status: "accepted", data: { roomId: "room_1", messageId: "chat_1" } } }));
  assert.deepEqual(outcomes, [{ ok: true }]);
  assert.equal(controller.sendChatMessage("eligible results chat", result => outcomes.push(result)), true);
  const retiredId = JSON.parse(ws.sentData.at(-1)!).requestId;
  assert.equal(controller.joinRematch("Walter"), true);
  const rematchId = JSON.parse(ws.sentData.at(-1)!).requestId;
  ws.simulateMessage(JSON.stringify({ protocolVersion: 1, type: "request:result", requestId: rematchId,
    payload: { status: "accepted", data: { roomId: "room_2", roomCode: "FGHJKL" } } }));
  ws.simulateMessage(JSON.stringify({ protocolVersion: 1, type: "request:result", requestId: retiredId,
    payload: { status: "accepted", data: { roomId: "room_1", messageId: "chat_2" } } }));
  assert.deepEqual(outcomes, [{ ok: true }]);
  assert.equal(controller.getState().screen, "waiting");
  assert.equal(controller.sendChatMessage("new crew chat"), true);
});

test("ClientSessionController handles join, room:update, chat, and leaveRoom cleanly", t => {
  const connection = createMockConnection();
  connection.connect();
  const ws = MockWebSocket.instances[MockWebSocket.instances.length - 1]!;
  ws.simulateOpen();

  const controller = new ClientSessionController({ connection });
  t.after(() => { controller.dispose(); connection.dispose(); });

  // 1. Join quick play
  assert.equal(controller.joinQuickPlay("   "), false, "Empty nickname must be rejected");
  assert.equal(controller.joinQuickPlay("A very long nickname that exceeds 16 chars"), false);

  const joinSuccess = controller.joinQuickPlay("Jesse");
  assert.equal(joinSuccess, true);
  const joins = ws.sentData.map(text => JSON.parse(text)).filter(message => message.type === "player:join");
  assert.equal(joins.length, 1);
  const sentJoin = joins[0]!;
  assert.equal(sentJoin.type, "player:join");
  assert.equal(sentJoin.payload.nickname, "Jesse");
  assert.equal(sentJoin.payload.mode, "quick_play");

  // 2. Server responds with accepted request:result
  ws.simulateMessage(JSON.stringify({
    protocolVersion: 1,
    type: "request:result",
    requestId: sentJoin.requestId,
    payload: {
      status: "accepted",
      data: {
        playerId: "player_jesse",
        roomId: "room_123",
        roomCode: "METH99",
        isHost: true,
      },
    },
  }));

  assert.equal(controller.getState().screen, "waiting");
  assert.equal(controller.getState().playerId, "player_jesse");
  assert.equal(controller.getState().roomId, "room_123");
  assert.equal(controller.getState().roomCode, "METH99");
  assert.equal(controller.getState().isHost, true);

  // 3. Server broadcasts room:update with 2 players and countdown
  ws.simulateMessage(JSON.stringify({
    protocolVersion: 1,
    type: "room:update",
    roomId: "room_123",
    payload: {
      roomId: "room_123",
      roomCode: "METH99",
      phase: "countdown",
      countdown: {
        remainingMs: 9500,
        deadlineServerTimeMs: Date.now() + 9500,
      },
      players: [
        { id: "player_jesse", nickname: "Jesse", isHost: true, characterId: "jesse_pinkman" },
        { id: "player_walter", nickname: "Walter", isHost: false, characterId: "walter_white" },
      ],
    },
  }));

  assert.equal(controller.getState().screen, "countdown");
  assert.equal(controller.getState().players.length, 2);
  assert.equal(controller.getState().players[0]?.appearance, "jesse");
  assert.equal(controller.getState().players[1]?.appearance, "walter");
  assert.equal(controller.getState().countdownRemainingMs, 9500);

  // 4. Send chat message
  const chatSent = controller.sendChatMessage("Yeah science!");
  assert.equal(chatSent, true);
  const sentChat = JSON.parse(ws.sentData[ws.sentData.length - 1]!);
  assert.equal(sentChat.type, "chat:send");
  assert.equal(sentChat.payload.text, "Yeah science!");

  // Server delivers chat:message
  ws.simulateMessage(JSON.stringify({
    protocolVersion: 1,
    type: "chat:message",
    roomId: "room_123",
    payload: {
      messageId: "chat_1",
      playerId: "player_jesse",
      nickname: "Jesse",
      text: "Yeah science!",
    },
  }));

  assert.equal(controller.getState().chatMessages.length, 1);
  assert.equal(controller.getState().chatMessages[0]?.text, "Yeah science!");

  // 5. Leave room
  controller.leaveRoom();
  assert.equal(controller.getState().screen, "entry");
  assert.equal(controller.getState().roomId, null);
  assert.equal(controller.getState().roomCode, null);
  assert.equal(controller.getState().nickname, "Jesse", "Nickname is preserved for prefill");

  const sentLeave = JSON.parse(ws.sentData[ws.sentData.length - 1]!);
  assert.equal(sentLeave.type, "player:leave");

  // Late room publications and non-admission acknowledgements cannot reopen a lobby.
  ws.simulateMessage(JSON.stringify({
    protocolVersion: 1, type: "room:update", roomId: "room_123",
    payload: { phase: "waiting", players: [] },
  }));
  ws.simulateMessage(JSON.stringify({
    protocolVersion: 1, type: "request:result", requestId: sentChat.requestId,
    payload: { status: "accepted", data: { roomId: "room_123", messageId: "chat_1" } },
  }));
  assert.equal(controller.getState().screen, "entry");
  assert.equal(controller.getState().roomId, null);

  controller.dispose();
});

test("ClientSessionController joinByCode validates 6-letter room code", t => {
  const connection = createMockConnection();
  connection.connect();
  const ws = MockWebSocket.instances[MockWebSocket.instances.length - 1]!;
  ws.simulateOpen();

  const controller = new ClientSessionController({ connection });
  t.after(() => { controller.dispose(); connection.dispose(); });

  assert.equal(controller.joinByCode("Walter", "ABC"), false, "Short room code must be rejected");
  assert.equal(controller.joinByCode("Walter", "TOOLONG"), false, "Long room code must be rejected");

  const success = controller.joinByCode("Walter", "KQMPTR");
  assert.equal(success, true);

  const sent = JSON.parse(ws.sentData[ws.sentData.length - 1]!);
  assert.equal(sent.type, "player:join");
  assert.equal(sent.payload.mode, "code");
  assert.equal(sent.payload.code, "KQMPTR");

  controller.dispose();
});

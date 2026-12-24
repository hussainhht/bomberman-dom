import assert from "node:assert/strict";
import test from "node:test";
import {
  ClientSessionController,
  type ClientSessionState,
} from "../../src/client/session/lifecycle.js";
import {
  createConnection,
  type BrowserConnection,
} from "../../src/client/network/connection.js";
import { createInputController } from "../../src/client/input/controller.js";
import { LocalMovementPredictor, RemotePlayerInterpolator } from "../../src/client/arena/movement-sync.js";
import { AuthoritativeMatchConsumer } from "../../src/client/arena/match-consumer.js";
import type { CommonMessage } from "../../src/shared/protocol/common.js";
import { createRoomExpiredMessage } from "../../src/shared/protocol/lifecycle.js";

// Mock WebSocket implementation for connection tests
class MockWebSocket {
  static instances: MockWebSocket[] = [];
  url: string;
  readyState = 0; // CONNECTING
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

  simulateClose(code = 1000) {
    this.readyState = 3;
    this.onclose?.();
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

function createMockDestination(contextId?: string) {
  return {
    contextId,
    commands: {
      move: () => {},
      bomb: () => {},
    },
    usable: () => true,
    combat: true,
  };
}

test("chat draft owners receive only correlated acknowledgements, retain failures, and retire late callbacks", t => {
  const connection = createMockConnection();
  const controller = new ClientSessionController({ connection });
  t.after(() => { controller.dispose(); connection.dispose(); });
  connection.connect();
  const ws = MockWebSocket.instances.at(-1)!; ws.simulateOpen();
  const roomId = "room_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  controller.transitionScreen("waiting", { roomId });
  const outcomes: unknown[] = [];
  assert.equal(controller.sendChatMessage("Draft", result => outcomes.push(result)), true);
  const sent = JSON.parse(ws.sentData.at(-1)!);
  assert.equal(controller.sendChatMessage("Draft again"), false);
  ws.simulateMessage(JSON.stringify({ protocolVersion: 1, type: "request:result", requestId: "req_999", payload: { status: "accepted", data: { roomId, messageId: "chat_1" } } }));
  assert.equal(outcomes.length, 0);
  ws.simulateMessage(JSON.stringify({ protocolVersion: 1, type: "request:result", requestId: sent.requestId, payload: { status: "rejected", code: "CHAT_RATE_LIMITED", message: "Wait before sending." } }));
  assert.deepEqual(outcomes.slice(), [{ ok: false, message: "Wait before sending." }]);
  assert.equal(controller.sendChatMessage("Retry", result => outcomes.push(result)), true);
  ws.simulateClose();
  assert.deepEqual(outcomes.at(-1), { ok: false, message: "Connection lost. Your message may not have arrived." });
  const reconnected = createMockConnection();
  controller.replaceConnection(reconnected);
  t.after(() => reconnected.dispose());
  reconnected.connect();
  const nextSocket = MockWebSocket.instances.at(-1)!; nextSocket.simulateOpen();
  assert.equal(controller.sendChatMessage("Retired", result => outcomes.push(result)), true);
  const retired = JSON.parse(nextSocket.sentData.at(-1)!);
  controller.leaveRoom();
  nextSocket.simulateMessage(JSON.stringify({ protocolVersion: 1, type: "request:result", requestId: retired.requestId, payload: { status: "accepted", data: { roomId, messageId: "chat_2" } } }));
  nextSocket.simulateMessage(JSON.stringify({ protocolVersion: 1, type: "request:result", requestId: retired.requestId, payload: { status: "rejected", code: "CHAT_RATE_LIMITED", message: "Old room rejection" } }));
  assert.equal(outcomes.length, 2, "room exit cancels the pending timer and callback");
  assert.equal(controller.getState().error, null, "late chat outcomes cannot leak into the next screen");
});

test("missing chat confirmation times out without clearing the owner's draft or resending", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const connection = createMockConnection();
  const controller = new ClientSessionController({ connection });
  t.after(() => { controller.dispose(); connection.dispose(); });
  connection.connect();
  const ws = MockWebSocket.instances.at(-1)!; ws.simulateOpen();
  controller.transitionScreen("waiting", { roomId: "room_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" });
  const outcomes: unknown[] = [];
  controller.sendChatMessage("Unconfirmed draft", result => outcomes.push(result));
  t.mock.timers.tick(9999);
  assert.equal(outcomes.length, 0);
  t.mock.timers.tick(1);
  assert.deepEqual(outcomes.slice(), [{ ok: false, message: "No delivery confirmation. Check history before retrying; your message may have arrived." }]);
  assert.equal(ws.sentData.filter(text => JSON.parse(text).type === "chat:send").length, 1);
  assert.equal(controller.sendChatMessage("Deliberate retry"), true);
});

test("the live session keeps the latest 100 distinct room messages and clears history on confirmed rematch", t => {
  const connection = createMockConnection();
  const controller = new ClientSessionController({ connection });
  t.after(() => { controller.dispose(); connection.dispose(); });
  connection.connect();
  const socket = MockWebSocket.instances.at(-1)!;
  socket.simulateOpen();
  const sourceRoom = "room_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const nextRoom = "room_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const playerId = "11111111-1111-4111-8111-111111111111";
  controller.setIdentity(playerId, "Gus");
  controller.transitionScreen("results", { roomId: sourceRoom, matchId: "match_1" });

  function receive(type: string, fields: Record<string, unknown>) {
    socket.simulateMessage(JSON.stringify({ protocolVersion: 1, type, ...fields }));
  }
  function chat(index: number, roomId: string) {
    receive("chat:message", { roomId, serverTimeMs: index, payload: {
      messageId: `chat_${index}`, playerId, nickname: "Gus", text: `Message ${index}`,
    } });
  }
  for (let index = 1; index <= 150; index++) chat(index, sourceRoom);
  chat(100, sourceRoom);
  chat(151, nextRoom);
  const history = controller.getState().chatMessages;
  assert.deepEqual(history.map(entry => entry.id), Array.from({ length: 100 }, (_, index) => `chat_${index + 51}`));
  assert.equal(history[0]?.senderNickname, "Gus");

  const publishRoom = (roomId: string, revision: number, mapId: string) =>
    receive("room:update", { roomId, revision, payload: {
      mapId, phase: roomId === sourceRoom ? "results" : "waiting", players: {},
    } });
  publishRoom(sourceRoom, 9, "desert_rv");
  publishRoom(sourceRoom, 8, "super_meth_lab");
  assert.equal(controller.getState().mapId, "desert_rv");

  assert.equal(controller.joinRematch("Gus"), true);
  const denied = JSON.parse(socket.sentData.at(-1)!);
  assert.equal(controller.joinRematch("Gus"), false);
  receive("request:result", { requestId: denied.requestId, payload: { status: "rejected", code: "REMATCH_UNAVAILABLE" } });
  assert.equal(controller.getState().roomId, sourceRoom);
  assert.deepEqual(controller.getState().chatMessages, history);
  assert.equal(controller.joinRematch("Gus"), true);
  const accepted = JSON.parse(socket.sentData.at(-1)!);
  publishRoom(nextRoom, 0, "super_meth_lab");
  assert.equal(controller.getState().roomId, sourceRoom);
  receive("request:result", { requestId: accepted.requestId, payload: {
    status: "accepted", data: { playerId, roomId: nextRoom, roomCode: "KQMPTR", nickname: "Gus" },
  } });
  publishRoom(nextRoom, 0, "super_meth_lab");
  publishRoom(sourceRoom, 10, "desert_rv");
  chat(151, sourceRoom);
  chat(1, nextRoom);
  assert.equal(controller.getState().screen, "waiting");
  assert.equal(controller.getState().roomId, nextRoom);
  assert.equal(controller.getState().mapId, "super_meth_lab");
  assert.deepEqual(controller.getState().chatMessages.map(entry => entry.id), ["chat_1"]);
  assert.equal(MockWebSocket.instances.at(-1), socket);
});

test("lobby revisions reject stale positions and the arena transition retires the lobby sample", t => {
  const connection = createMockConnection();
  const controller = new ClientSessionController({ connection });
  t.after(() => { controller.dispose(); connection.dispose(); });
  connection.connect();
  const ws = MockWebSocket.instances.at(-1)!; ws.simulateOpen();
  const id = "11111111-1111-4111-8111-111111111111", roomId = "room_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  controller.setIdentity(id, "Gus"); controller.transitionScreen("waiting", { roomId });
  const update = (revision: number, x: number, targetRoom = roomId) => ws.simulateMessage(JSON.stringify({
    protocolVersion: 1, type: "room:update", roomId: targetRoom, revision, serverTimeMs: 5000,
    payload: { phase: "waiting", roomCode: "KQMPTR", hostPlayerId: id, players: { [id]: { nickname: "Gus", characterId: "gus_fring" } },
      lobby: { columns: 12, rows: 8, positions: { [id]: { x, y: 5.5, direction: "none", settledInputSeq: 0 } } } },
  }));
  update(2, 1.5); assert.equal(controller.getState().lobby!.positions[id]!.x, 1.5);
  assert.equal(controller.getState().players[0]!.appearance, "gus");
  update(1, 8); update(3, 999); update(999, 8, "room_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
  assert.equal(controller.getState().lobby!.positions[id]!.x, 1.5);
  update(3, 3.5); assert.equal(controller.getState().lobby!.positions[id]!.x, 3.5);
  controller.transitionScreen("arena", { roomId, matchId: "match_1" });
  assert.equal(controller.getState().lobby, null);
  assert.equal(controller.getState().lobbyServerTimeMs, null);
  controller.leaveRoom(); update(4, 4.5); assert.equal(controller.getState().lobby, null);
});

test("session controller initializes with entry screen and reflects connection status", () => {
  const connection = createMockConnection();
  const controller = new ClientSessionController({ connection });

  assert.equal(controller.getState().screen, "entry");
  assert.equal(controller.getState().connectionStatus, "idle");
  assert.equal(controller.getState().playerId, null);
  assert.equal(controller.getState().roomId, null);

  // Connect
  connection.connect();
  assert.equal(controller.getState().connectionStatus, "connecting");

  const ws = MockWebSocket.instances[MockWebSocket.instances.length - 1]!;
  ws.simulateOpen();
  assert.equal(controller.getState().connectionStatus, "open");

  controller.dispose();
  assert.equal(controller.getState().connectionStatus, "disposed");
});

test("changing screens preserves healthy connection without reconnecting", () => {
  const connection = createMockConnection();
  connection.connect();
  const ws = MockWebSocket.instances[MockWebSocket.instances.length - 1]!;
  ws.simulateOpen();
  assert.equal(connection.getStatus(), "open");

  let retiredContext: string | null = null;
  const mockScheduler = { after: () => () => {} };
  const inputController = createInputController({
    destination: createMockDestination("room-1"),
    scheduler: mockScheduler,
  });

  const movementPredictor = new LocalMovementPredictor();
  const remoteInterpolator = new RemotePlayerInterpolator();

  movementPredictor.init({ x: 1.5, y: 1.5 });
  movementPredictor.recordInput(1, "right");

  const controller = new ClientSessionController({
    connection,
    inputController,
    movementPredictor,
    remoteInterpolator,
  });

  // 1. Transition to waiting room
  controller.transitionScreen("waiting", { roomId: "room-1", isHost: true });
  assert.equal(controller.getState().screen, "waiting");
  assert.equal(controller.getState().roomId, "room-1");
  assert.equal(controller.getState().isHost, true);
  // Connection MUST stay open!
  assert.equal(connection.getStatus(), "open");

  // 2. Transition to arena (match)
  controller.transitionScreen("arena", { roomId: "room-1", matchId: "match-1" });
  assert.equal(controller.getState().screen, "arena");
  assert.equal(controller.getState().matchId, "match-1");
  assert.equal(connection.getStatus(), "open");

  // 3. Transition to results (post-match)
  controller.transitionScreen("results");
  assert.equal(controller.getState().screen, "results");
  assert.equal(connection.getStatus(), "open");
  // Prediction buffer must be cleared when exiting arena
  assert.equal(movementPredictor.getPendingInputCount(), 0);

  controller.dispose();
});

test("replaceConnection unsubscribes old adapter and binds new connection cleanly", () => {
  const conn1 = createMockConnection();
  const conn2 = createMockConnection();

  let messageCount = 0;
  const controller = new ClientSessionController({
    connection: conn1,
    onAuthoritativeMessage: () => {
      messageCount++;
    },
  });

  conn1.connect();
  const ws1 = MockWebSocket.instances[MockWebSocket.instances.length - 1]!;
  ws1.simulateOpen();

  // Send message on conn1 -> processed
  ws1.simulateMessage(JSON.stringify({ protocolVersion: 1, type: "room:state", payload: {} }));
  assert.equal(messageCount, 1);

  // Replace connection with conn2
  controller.replaceConnection(conn2);
  conn2.connect();
  const ws2 = MockWebSocket.instances[MockWebSocket.instances.length - 1]!;
  ws2.simulateOpen();
  assert.equal(controller.getState().connectionStatus, "open");

  // Stale message arriving on old socket ws1 MUST be ignored
  ws1.simulateMessage(JSON.stringify({ protocolVersion: 1, type: "room:state", payload: {} }));
  assert.equal(messageCount, 1);

  // Fresh message on new socket ws2 is delivered
  ws2.simulateMessage(JSON.stringify({ protocolVersion: 1, type: "room:state", payload: {} }));
  assert.equal(messageCount, 2);

  controller.dispose();
});

test("setIdentity and setError update session state synchronously", () => {
  const connection = createMockConnection();
  const controller = new ClientSessionController({ connection });

  controller.setIdentity("player-uuid-1", "WalterWhite");
  assert.equal(controller.getState().playerId, "player-uuid-1");
  assert.equal(controller.getState().nickname, "WalterWhite");

  controller.setError("Room is full");
  assert.equal(controller.getState().error, "Room is full");

  // Screen transition clears error
  controller.transitionScreen("entry");
  assert.equal(controller.getState().error, null);

  controller.dispose();
});

test("routes game:start, game:update, and game:end to AuthoritativeMatchConsumer and updates screen", () => {
  const connection = createMockConnection();
  const matchConsumer = new AuthoritativeMatchConsumer({
    localPlayerId: "player-1",
  });

  const controller = new ClientSessionController({
    connection,
    matchConsumer,
  });

  connection.connect();
  const ws = MockWebSocket.instances[MockWebSocket.instances.length - 1]!;
  ws.simulateOpen();

  const start = {
      protocolVersion: 1,
      type: "game:start",
      roomId: "room_1",
      matchId: "match_1",
      seq: 0,
      tick: 0,
      matchTimeMs: 0,
      payload: {
        map: {
          settingId: "super_meth_lab",
          columns: 13,
          rows: 11,
          walls: ["#############", "#...........#", "#############"],
        },
        state: {
          players: {
            "player-1": {
              id: "player-1",
              nickname: "Walter",
              characterId: "walter_white",
              appearance: "walter",
              x: 1.5,
              y: 1.5,
              facing: "down",
              lives: 3,
              eliminated: false,
              protectedUntilMs: 0,
              bombCapacity: 1,
              placedBombs: 0,
              flameRange: 1,
              speedTilesPerSecond: 3,
              speedLevel: 0,
            },
          },
        },
      },
  };
  // A start cannot establish membership or replace the current match.
  ws.simulateMessage(JSON.stringify(start));
  assert.equal(controller.getState().screen, "entry");
  controller.transitionScreen("countdown", { roomId: "room_1" });
  ws.simulateMessage(JSON.stringify({ ...start, roomId: "room_old" }));
  assert.equal(controller.getState().screen, "countdown");
  ws.simulateMessage(JSON.stringify(start));

  assert.equal(controller.getState().screen, "arena");
  assert.equal(controller.getState().matchId, "match_1");
  assert.equal(matchConsumer.getPlayers().length, 1);
  assert.equal(matchConsumer.getPlayers()[0]?.nickname, "Walter");

  // 2. game:update message arrives
  ws.simulateMessage(
    JSON.stringify({
      protocolVersion: 1,
      type: "game:update",
      matchId: "match_1",
      seq: 1,
      tick: 3,
      matchTimeMs: 50,
      payload: {
        state: {
          players: {
            "player-1": {
              id: "player-1",
              nickname: "Walter",
              characterId: "walter_white",
              appearance: "walter",
              x: 1.65,
              y: 1.5,
              facing: "right",
              lives: 3,
              eliminated: false,
              protectedUntilMs: 0,
              bombCapacity: 1,
              placedBombs: 0,
              flameRange: 1,
              speedTilesPerSecond: 3,
              speedLevel: 0,
            },
          },
        },
      },
    }),
  );

  assert.equal(matchConsumer.getLastSeq(), 1);
  assert.equal(matchConsumer.getMatchTimeMs(), 50);
  ws.simulateMessage(JSON.stringify(start));
  assert.equal(matchConsumer.getLastSeq(), 1);

  // 3. game:end message arrives
  ws.simulateMessage(
    JSON.stringify({
      protocolVersion: 1,
      type: "game:end",
      matchId: "match_1",
      seq: 2,
      tick: 6,
      matchTimeMs: 100,
      payload: {
        state: {
          players: {
            "player-1": {
              id: "player-1",
              nickname: "Walter",
              characterId: "walter_white",
              appearance: "walter",
              x: 1.65,
              y: 1.5,
              facing: "right",
              lives: 3,
              eliminated: false,
              protectedUntilMs: 0,
              bombCapacity: 1,
              placedBombs: 0,
              flameRange: 1,
              speedTilesPerSecond: 3,
              speedLevel: 0,
            },
          },
          outcome: {
            kind: "winner",
            winnerPlayerId: "player-1",
            reason: "last_player_standing",
            endedAtMatchTimeMs: 100,
          },
        },
      },
    }),
  );

  assert.equal(controller.getState().screen, "results");
  assert.equal(matchConsumer.isMatchFinished(), true);
  assert.equal(matchConsumer.getOutcome()?.kind, "winner");
  assert.equal(matchConsumer.getOutcome()?.winnerPlayerId, "player-1");
  ws.simulateMessage(JSON.stringify(start));
  assert.equal(controller.getState().screen, "results");

  // 4. Leaving results cleans up match consumer
  controller.transitionScreen("entry");
  assert.equal(matchConsumer.getPlayers().length, 0);

  controller.dispose();
});

test("leaving a match and manualRecovery transition to entry and preserve prefilled nickname", t => {
  const connection = createMockConnection();
  const controller = new ClientSessionController({ connection });
  t.after(() => { controller.dispose(); connection.dispose(); });
  connection.connect();
  const socket = MockWebSocket.instances.at(-1)!;
  socket.simulateOpen();

  controller.setIdentity("p-123", "Bader");
  controller.transitionScreen("results", { roomId: "r-1", matchId: "m-1" });

  // Leave match
  controller.leaveRoom();
  assert.equal(controller.getState().screen, "entry");
  assert.equal(controller.getState().nickname, "Bader", "Nickname must be preserved for prefill");
  assert.equal(controller.getState().roomId, null);
  assert.equal(controller.getState().matchId, null);
  assert.equal(JSON.parse(socket.sentData.at(-1)!).type, "player:leave", "the server frees the seat at once");
  assert.equal(controller.getState().connectionStatus, "open", "the start screen keeps a live room list");

  // Manual recovery
  const newConnection = createMockConnection();
  t.after(() => newConnection.dispose());
  controller.transitionScreen("waiting", { roomId: "r-2" });
  controller.manualRecovery(newConnection);
  assert.equal(controller.getState().screen, "entry");
  assert.equal(controller.getState().nickname, "Bader");
  assert.equal(controller.getState().roomId, null);
  assert.equal(controller.getConnection(), newConnection);

});

test("stale terminal packets and room expiry cannot move the wrong screen or close the results socket", t => {
  const connection = createMockConnection();
  const controller = new ClientSessionController({ connection });
  t.after(() => { controller.dispose(); connection.dispose(); });
  connection.connect();
  const socket = MockWebSocket.instances.at(-1)!;
  socket.simulateOpen();
  const roomId = "room_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const previousRoom = "room_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const matchId = "match_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  controller.transitionScreen("arena", { roomId, matchId });
  const terminal = { protocolVersion: 1, type: "game:end", seq: 2, tick: 1, matchTimeMs: 1000 / 60, payload: {} };
  socket.simulateMessage(JSON.stringify({ ...terminal, roomId, matchId: "old-match" }));
  socket.simulateMessage(JSON.stringify({ ...terminal, roomId: previousRoom, matchId }));
  socket.simulateMessage(JSON.stringify(createRoomExpiredMessage(roomId)));
  assert.equal(controller.getState().screen, "arena");
  assert.equal(controller.getState().roomId, roomId);

  controller.transitionScreen("results", { roomId, matchId });
  socket.simulateMessage(JSON.stringify(createRoomExpiredMessage(previousRoom)));
  assert.equal(controller.getState().roomId, roomId);
  socket.simulateMessage(JSON.stringify(createRoomExpiredMessage(roomId)));
  assert.equal(controller.getState().screen, "results");
  assert.equal(controller.getState().matchId, matchId);
  assert.equal(controller.getState().roomId, null);
  assert.equal(controller.getState().connectionStatus, "open");
  controller.leaveRoom();
  assert.equal(controller.getState().screen, "entry");
  assert.equal(controller.getState().connectionStatus, "open");
});

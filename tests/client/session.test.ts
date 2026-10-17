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

  // 1. game:start message arrives
  ws.simulateMessage(
    JSON.stringify({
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
    }),
  );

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

  // 4. Leaving results cleans up match consumer
  controller.transitionScreen("entry");
  assert.equal(matchConsumer.getPlayers().length, 0);

  controller.dispose();
});

test("leaveMatch and manualRecovery transition to entry and preserve prefilled nickname", () => {
  const connection = createMockConnection();
  const controller = new ClientSessionController({ connection });

  controller.setIdentity("p-123", "Bader");
  controller.transitionScreen("arena", { roomId: "r-1", matchId: "m-1" });
  assert.equal(controller.getState().screen, "arena");

  // Leave match
  controller.leaveMatch();
  assert.equal(controller.getState().screen, "entry");
  assert.equal(controller.getState().nickname, "Bader", "Nickname must be preserved for prefill");
  assert.equal(controller.getState().roomId, null);
  assert.equal(controller.getState().matchId, null);

  // Manual recovery
  const newConnection = createMockConnection();
  controller.transitionScreen("waiting", { roomId: "r-2" });
  controller.manualRecovery(newConnection);
  assert.equal(controller.getState().screen, "entry");
  assert.equal(controller.getState().nickname, "Bader");
  assert.equal(controller.getState().roomId, null);
  assert.equal(controller.getConnection(), newConnection);

  controller.dispose();
});

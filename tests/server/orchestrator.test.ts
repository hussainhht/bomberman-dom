import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import WebSocket from "ws";
import { createApplication } from "../../src/server/application.js";

async function createServerFixture(t: TestContext, options = {}) {
  const application = await createApplication({
    enableOrchestrator: true,
    orchestratorOptions: {
      countdownDurationMs: 60, // Short countdown for fast test execution
      stepIntervalMs: 16,
      publishIntervalTicks: 2,
      ...options,
    },
  });

  const clients: WebSocket[] = [];
  t.after(async () => {
    for (const c of clients) c.terminate();
    await application.close();
  });

  const address = await application.listen({ host: "127.0.0.1", port: 0 });
  const wsUrl = `ws://127.0.0.1:${address.port}/ws`;

  async function connectClient() {
    const ws = new WebSocket(wsUrl);
    clients.push(ws);
    await once(ws, "open");
    return ws;
  }

  return { application, connectClient };
}

function waitForMessage(ws: WebSocket, predicate: (msg: any) => boolean, timeoutMs = 2000): Promise<any> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off("message", onMessage);
      reject(new Error(`Timed out waiting for message after ${timeoutMs}ms`));
    }, timeoutMs);

    function onMessage(data: WebSocket.RawData) {
      try {
        const text = typeof data === "string" ? data : data.toString("utf8");
        const parsed = JSON.parse(text);
        if (predicate(parsed)) {
          clearTimeout(timer);
          ws.off("message", onMessage);
          resolve(parsed);
        }
      } catch {
        // ignore non-json
      }
    }

    ws.on("message", onMessage);
  });
}

test("orchestrator: player joins, receives accepted result and room:update", async (t) => {
  const { connectClient } = await createServerFixture(t);
  const client1 = await connectClient();

  const joinReq = {
    protocolVersion: 1,
    type: "player:join",
    requestId: "req_join_1",
    payload: { nickname: "Bader", mode: "quick_play" },
  };

  const resultPromise = waitForMessage(
    client1,
    (m) => m.type === "request:result" && m.requestId === "req_join_1",
  );
  const roomUpdatePromise = waitForMessage(client1, (m) => m.type === "room:update");

  client1.send(JSON.stringify(joinReq));

  const result = await resultPromise;
  assert.equal(result.payload.status, "accepted");
  assert.equal(result.payload.data.nickname, "Bader");
  assert.ok(result.payload.data.playerId);
  assert.ok(result.payload.data.roomId);
  assert.ok(result.payload.data.roomCode);

  const roomUpdate = await roomUpdatePromise;
  assert.equal(roomUpdate.payload.playerCount, 1);
  assert.equal(roomUpdate.payload.phase, "waiting");
});

test("orchestrator: chat:send delivers chat:message to room members and private result to sender", async (t) => {
  const { connectClient } = await createServerFixture(t, { countdownDurationMs: 10000 });
  const client1 = await connectClient();
  const client2 = await connectClient();

  // Join client 1
  client1.send(
    JSON.stringify({
      protocolVersion: 1,
      type: "player:join",
      requestId: "req_1",
      payload: { nickname: "Bader", mode: "quick_play" },
    }),
  );
  await waitForMessage(client1, (m) => m.type === "request:result" && m.requestId === "req_1");

  // Join client 2
  client2.send(
    JSON.stringify({
      protocolVersion: 1,
      type: "player:join",
      requestId: "req_2",
      payload: { nickname: "Jesse", mode: "quick_play" },
    }),
  );
  await waitForMessage(client2, (m) => m.type === "request:result" && m.requestId === "req_2");

  // Client 1 sends chat
  const chatReq = {
    protocolVersion: 1,
    type: "chat:send",
    requestId: "req_chat_1",
    payload: { text: "Let's cook!" },
  };

  const c1ChatMsgPromise = waitForMessage(client1, (m) => m.type === "chat:message");
  const c2ChatMsgPromise = waitForMessage(client2, (m) => m.type === "chat:message");
  const c1ResultPromise = waitForMessage(
    client1,
    (m) => m.type === "request:result" && m.requestId === "req_chat_1",
  );

  client1.send(JSON.stringify(chatReq));

  const c1Chat = await c1ChatMsgPromise;
  const c2Chat = await c2ChatMsgPromise;
  const c1Result = await c1ResultPromise;

  assert.equal(c1Chat.payload.text, "Let's cook!");
  assert.equal(c1Chat.payload.nickname, "Bader");
  assert.equal(c2Chat.payload.text, "Let's cook!");
  assert.equal(c1Result.payload.status, "accepted");
});

test("orchestrator: two players trigger countdown, game:start, movement, bombs, and game:end", async (t) => {
  const { connectClient } = await createServerFixture(t, { countdownDurationMs: 80 });
  const client1 = await connectClient();
  const client2 = await connectClient();

  // 1. Join both players
  client1.send(
    JSON.stringify({
      protocolVersion: 1,
      type: "player:join",
      requestId: "req_j1",
      payload: { nickname: "Walter", mode: "quick_play" },
    }),
  );
  const j1 = await waitForMessage(client1, (m) => m.type === "request:result" && m.requestId === "req_j1");

  client2.send(
    JSON.stringify({
      protocolVersion: 1,
      type: "player:join",
      requestId: "req_j2",
      payload: { nickname: "Jesse", mode: "quick_play" },
    }),
  );
  const j2 = await waitForMessage(client2, (m) => m.type === "request:result" && m.requestId === "req_j2");

  assert.equal(j1.payload.data.roomId, j2.payload.data.roomId);

  // 2. Wait for game:start on both clients
  const c1StartPromise = waitForMessage(client1, (m) => m.type === "game:start");
  const c2StartPromise = waitForMessage(client2, (m) => m.type === "game:start");

  const start1 = await c1StartPromise;
  const start2 = await c2StartPromise;

  assert.ok(start1.matchId);
  assert.equal(start1.matchId, start2.matchId);
  assert.equal(start1.payload.map.columns, 13);
  assert.equal(start1.payload.map.rows, 11);
  assert.ok(start1.payload.state.players[j1.payload.data.playerId]);
  assert.ok(start1.payload.state.players[j2.payload.data.playerId]);

  // 3. Movement
  client1.send(
    JSON.stringify({
      protocolVersion: 1,
      type: "player:move",
      matchId: start1.matchId,
      payload: { direction: "right", inputSeq: 1 },
    }),
  );

  const updatePromise = waitForMessage(client1, (m) => m.type === "game:update");
  const update = await updatePromise;
  assert.ok(update.seq >= 2);
  assert.ok(update.payload.state.players[j1.payload.data.playerId]);

  // 4. Place bomb
  const bombResultPromise = waitForMessage(
    client1,
    (m) => m.type === "request:result" && m.requestId === "req_bomb_1",
  );
  client1.send(
    JSON.stringify({
      protocolVersion: 1,
      type: "player:bomb",
      matchId: start1.matchId,
      requestId: "req_bomb_1",
      payload: {},
    }),
  );

  const bombResult = await bombResultPromise;
  assert.equal(bombResult.payload.status, "accepted");
  assert.ok(bombResult.payload.data.bombId);

  // 5. Client 2 disconnects -> triggers departure -> forfeiture -> Walter wins
  const endPromise = waitForMessage(client1, (m) => m.type === "game:end");
  client2.close();

  const gameEnd = await endPromise;
  assert.ok(gameEnd.payload.state.outcome);
  assert.equal(gameEnd.payload.state.outcome.kind, "winner");
  assert.equal(gameEnd.payload.state.outcome.winnerPlayerId, j1.payload.data.playerId);
  assert.equal(gameEnd.payload.state.outcome.reason, "last_player_standing");
});

test("orchestrator: player:leave releases membership and returns accepted result", async (t) => {
  const { connectClient } = await createServerFixture(t);
  const client1 = await connectClient();

  // Join
  client1.send(
    JSON.stringify({
      protocolVersion: 1,
      type: "player:join",
      requestId: "req_j1",
      payload: { nickname: "Gus", mode: "quick_play" },
    }),
  );
  const j1 = await waitForMessage(client1, (m) => m.type === "request:result" && m.requestId === "req_j1");
  assert.equal(j1.payload.status, "accepted");

  // Leave
  const leavePromise = waitForMessage(
    client1,
    (m) => m.type === "request:result" && m.requestId === "req_leave_1",
  );
  client1.send(
    JSON.stringify({
      protocolVersion: 1,
      type: "player:leave",
      requestId: "req_leave_1",
      roomId: j1.payload.data.roomId,
      payload: {},
    }),
  );

  const leaveResult = await leavePromise;
  assert.equal(leaveResult.payload.status, "accepted");
});

test("orchestrator: finished room expires after deadline and cleans up server state", async (t) => {
  const { connectClient, application } = await createServerFixture(t, {
    countdownDurationMs: 40,
    finishedRoomExpiryMs: 60,
  });
  const client1 = await connectClient();
  const client2 = await connectClient();

  // Join both
  client1.send(
    JSON.stringify({
      protocolVersion: 1,
      type: "player:join",
      requestId: "req_1",
      payload: { nickname: "Walter", mode: "quick_play" },
    }),
  );
  await waitForMessage(client1, (m) => m.type === "request:result" && m.requestId === "req_1");

  client2.send(
    JSON.stringify({
      protocolVersion: 1,
      type: "player:join",
      requestId: "req_2",
      payload: { nickname: "Jesse", mode: "quick_play" },
    }),
  );
  await waitForMessage(client2, (m) => m.type === "request:result" && m.requestId === "req_2");

  // Wait for game start
  await waitForMessage(client1, (m) => m.type === "game:start");

  // End match immediately by closing client 2
  client2.close();
  await waitForMessage(client1, (m) => m.type === "game:end");

  // Room is in "results" phase
  const orchestrator = application.orchestrator!;
  assert.equal(orchestrator.getRooms().size, 1);

  // Wait for finishedRoomExpiryMs (60ms + margin)
  await new Promise((resolve) => setTimeout(resolve, 100));

  // Room should be expired and deleted
  assert.equal(orchestrator.getRooms().size, 0);

  // Chat attempt on expired room fails with NOT_IN_ROOM
  const chatFailPromise = waitForMessage(
    client1,
    (m) => m.type === "request:result" && m.requestId === "req_chat_after_expiry",
  );
  client1.send(
    JSON.stringify({
      protocolVersion: 1,
      type: "chat:send",
      requestId: "req_chat_after_expiry",
      payload: { text: "Still here?" },
    }),
  );

  const chatFail = await chatFailPromise;
  assert.equal(chatFail.payload.status, "rejected");
  assert.equal(chatFail.payload.code, "NOT_IN_ROOM");
});

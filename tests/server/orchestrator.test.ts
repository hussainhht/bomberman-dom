import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import WebSocket from "ws";
import { createApplication } from "../../src/server/application.js";

async function createServerFixture(t: TestContext, options = {}) {
  const application = await createApplication({
    enableOrchestrator: true,
    orchestratorOptions: {
      lobbyWaitMs: 0, countdownDurationMs: 60, // Short countdown for fast test execution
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

/** Ends a two-player match on its next step. */
function knockOut(application: Awaited<ReturnType<typeof createApplication>>, roomId: string, playerId: string) {
  Object.assign(application.orchestrator!.getRooms().get(roomId)!.match!.players[playerId]!, { lives: 0, eliminated: true });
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

test("host map size and destination reach the authoritative arena; invalid and late changes are rejected", async (t) => {
  const { connectClient } = await createServerFixture(t, { countdownDurationMs: 500 });
  const host = await connectClient();
  const joinedHost = waitForMessage(host, m => m.type === "request:result" && m.requestId === "req_1");
  host.send(JSON.stringify({ protocolVersion: 1, type: "player:join", requestId: "req_1", payload: { nickname: "Bader", mode: "create_lobby" } }));
  const hostResult = await joinedHost;
  const roomId = hostResult.payload.data.roomId;
  const code = hostResult.payload.data.roomCode;

  for (const [type, payload, requestId] of [
    ["room:set-map-size", { mapSize: 11 }, "req_2"],
    ["room:set-map", { mapId: "desert_rv" }, "req_3"],
  ] as const) {
    const settled = waitForMessage(host, m => m.type === "request:result" && m.requestId === requestId);
    host.send(JSON.stringify({ protocolVersion: 1, type, requestId, roomId, payload }));
    assert.equal((await settled).payload.status, "accepted");
  }
  const invalid = waitForMessage(host, m => m.type === "request:result" && m.requestId === "req_4");
  host.send(JSON.stringify({ protocolVersion: 1, type: "room:set-map-size", requestId: "req_4", roomId, payload: { mapSize: 17 } }));
  assert.equal((await invalid).payload.code, "INVALID_REQUEST");

  const guest = await connectClient();
  const joinedGuest = waitForMessage(guest, m => m.type === "request:result" && m.requestId === "req_1");
  const voting = waitForMessage(host, m => m.type === "room:update" && m.payload.mapVote);
  guest.send(JSON.stringify({ protocolVersion: 1, type: "player:join", requestId: "req_1", payload: { nickname: "Qasim", mode: "code", code } }));
  await joinedGuest;
  // The cards are drawn at random. This one would not win without the vote:
  // with none, the host's desert or the first card is played.
  const voted = (await voting).payload.mapVote.candidates.findLast((id: string) => id !== "desert_rv");
  host.send(JSON.stringify({ protocolVersion: 1, type: "room:vote-map", requestId: "req_5", roomId, payload: { mapId: voted } }));
  const refused = waitForMessage(guest, m => m.type === "request:result" && m.requestId === "req_2");
  guest.send(JSON.stringify({ protocolVersion: 1, type: "room:set-map-size", requestId: "req_2", roomId, payload: { mapSize: 13 } }));
  assert.equal((await refused).payload.code, "FORBIDDEN_AUTHORITY");
  const late = waitForMessage(host, m => m.type === "request:result" && m.requestId === "req_6");
  host.send(JSON.stringify({ protocolVersion: 1, type: "room:set-map-size", requestId: "req_6", roomId, payload: { mapSize: 13 } }));
  assert.equal((await late).payload.code, "INVALID_REQUEST");

  const start = await waitForMessage(host, m => m.type === "game:start");
  assert.equal(start.payload.map.columns, 11);
  assert.equal(start.payload.map.rows, 11);
  assert.equal(start.payload.map.settingId, voted);
  assert.equal(start.payload.state.players[hostResult.payload.data.playerId].x, 1.5);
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
  const { connectClient, application } = await createServerFixture(t, { countdownDurationMs: 80 });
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
  assert.deepEqual(start1, start2);
  assert.equal(start1.payload.map.columns, 15);
  assert.equal(start1.payload.map.rows, 15);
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

  const [update, peerUpdate] = await Promise.all([
    waitForMessage(client1, (m) => m.type === "game:update"),
    waitForMessage(client2, (m) => m.type === "game:update"),
  ]);
  assert.deepEqual(update, peerUpdate);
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

  // 5. Client 2 disconnects: nobody wins because of that, a bot plays on.
  const endPromise = waitForMessage(client1, (m) => m.type === "game:end");
  const before = await waitForMessage(client1, (m) => m.type === "game:update");
  client2.close();
  const later = await waitForMessage(client1, (m) => m.type === "game:update" && m.tick > before.tick + 10);
  assert.equal(later.payload.state.outcome, null);
  assert.equal(later.payload.state.players[j2.payload.data.playerId].eliminated, false);
  knockOut(application, start1.roomId, j2.payload.data.playerId);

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

test("orchestrator: a finished room stays open for the people in it and closes behind the last one", async (t) => {
  const { connectClient, application } = await createServerFixture(t, {
    countdownDurationMs: 40,
    rematchReservationMs: 20,
    seatHoldMs: 40,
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
  const start = await waitForMessage(client1, (m) => m.type === "game:start");

  knockOut(application, start.roomId, Object.keys(start.payload.state.players)[1]!);
  await waitForMessage(client1, (m) => m.type === "game:end");

  // Room is in "results" phase
  const orchestrator = application.orchestrator!;
  assert.equal(orchestrator.getRooms().size, 1);
  assert.equal(orchestrator.getMatchTiming().activeRooms, 0);
  assert.equal(orchestrator.getRooms().get(start.roomId)?.match, undefined);

  client2.close();
  await waitForMessage(client1, (m) => m.type === "room:update" && m.payload.playerCount === 1);
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(orchestrator.getRooms().size, 1, "reading the results for a long time closes nothing");
  client1.send(JSON.stringify({ protocolVersion: 1, type: "player:leave", requestId: "req_leave", payload: {} }));
  await waitForMessage(client1, (m) => m.type === "request:result" && m.requestId === "req_leave");
  assert.equal(orchestrator.getRooms().size, 0);
  assert.equal(client1.readyState, WebSocket.OPEN);

  // Chat after leaving fails with NOT_IN_ROOM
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

test("orchestrator: rematch transfers eligible participants to a shared rematch room with fresh code and preserved player UUID", async (t) => {
  const { connectClient, application } = await createServerFixture(t, {
    countdownDurationMs: 50,
    rematchReservationMs: 5000,
  });
  const client1 = await connectClient();
  const client2 = await connectClient();

  // 1. Initial join
  client1.send(JSON.stringify({
    protocolVersion: 1,
    type: "player:join",
    requestId: "req_p1",
    payload: { nickname: "Walter", mode: "quick_play" },
  }));
  const p1Join = await waitForMessage(client1, (m) => m.type === "request:result" && m.requestId === "req_p1");
  const origP1Id = p1Join.payload.data.playerId;
  const origRoomId = p1Join.payload.data.roomId;

  client2.send(JSON.stringify({
    protocolVersion: 1,
    type: "player:join",
    requestId: "req_p2",
    payload: { nickname: "Jesse", mode: "quick_play" },
  }));
  const p2Join = await waitForMessage(client2, (m) => m.type === "request:result" && m.requestId === "req_p2");
  const origP2Id = p2Join.payload.data.playerId;

  // Wait for match to start
  await waitForMessage(client1, (m) => m.type === "game:start");
  await waitForMessage(client2, (m) => m.type === "game:start");

  knockOut(application, origRoomId, origP2Id);

  // Wait for game:end
  const gameEnd = await waitForMessage(client1, (m) => m.type === "game:end");
  assert.ok(gameEnd.payload.state.outcome);

  // 2. Walter (client 1) requests rematch
  const rematch1Promise = waitForMessage(client1, (m) => m.type === "request:result" && m.requestId === "req_rematch_1");
  client1.send(JSON.stringify({
    protocolVersion: 1,
    type: "player:join",
    requestId: "req_rematch_1",
    payload: { nickname: "Walter", mode: "rematch" },
  }));

  const rematch1 = await rematch1Promise;
  assert.equal(rematch1.payload.status, "accepted");
  assert.equal(rematch1.payload.data.playerId, origP1Id, "Player UUID must be preserved on same connection");
  assert.notEqual(rematch1.payload.data.roomId, origRoomId, "Must create fresh rematch room");
  const rematchRoomId = rematch1.payload.data.roomId;
  const rematchCode = rematch1.payload.data.roomCode;
  assert.ok(rematchCode);

  // 3. Jesse (client 2) also requests rematch (joining the same shared rematch room)
  // Jesse re-joins the finished room or requests code join using the code
  const rematch2Promise = waitForMessage(client2, (m) => m.type === "request:result" && m.requestId === "req_rematch_2");
  client2.send(JSON.stringify({
    protocolVersion: 1,
    type: "player:join",
    requestId: "req_rematch_2",
    payload: { nickname: "Jesse", mode: "code", code: rematchCode },
  }));

  const rematch2 = await rematch2Promise;
  assert.equal(rematch2.payload.status, "accepted");
  assert.equal(rematch2.payload.data.roomId, rematchRoomId, "Jesse must be admitted to the same shared rematch room");

  // 4. Verify that rematch countdown starts and both clients receive room:update with 2/4
  const rematchCountdown = await waitForMessage(client1, (m) => m.type === "room:update" && m.payload.phase === "countdown");
  assert.equal(rematchCountdown.payload.playerCount, 2);
});

test("orchestrator: rematch rejection when rematch match has already started", async (t) => {
  const { connectClient, application } = await createServerFixture(t, {
    countdownDurationMs: 40,
    rematchReservationMs: 5000,
  });
  const client1 = await connectClient();
  const client2 = await connectClient();
  const client3 = await connectClient();

  // Client 1 & 2 join and start match
  client1.send(JSON.stringify({ protocolVersion: 1, type: "player:join", requestId: "p1", payload: { nickname: "Walt", mode: "quick_play" } }));
  await waitForMessage(client1, (m) => m.type === "request:result" && m.requestId === "p1");
  client2.send(JSON.stringify({ protocolVersion: 1, type: "player:join", requestId: "p2", payload: { nickname: "Jesse", mode: "quick_play" } }));
  const { roomId, playerId } = (await waitForMessage(client2, (m) => m.type === "request:result" && m.requestId === "p2")).payload.data;

  await waitForMessage(client1, (m) => m.type === "game:start");
  await waitForMessage(client2, (m) => m.type === "game:start");

  knockOut(application, roomId, playerId);
  await waitForMessage(client1, (m) => m.type === "game:end");
  client2.send(JSON.stringify({ protocolVersion: 1, type: "player:leave", requestId: "p2_leave", payload: {} }));
  await waitForMessage(client2, (m) => m.type === "request:result" && m.requestId === "p2_leave");

  // Client 1 initiates rematch
  client1.send(JSON.stringify({ protocolVersion: 1, type: "player:join", requestId: "rematch_p1", payload: { nickname: "Walt", mode: "rematch" } }));
  const rem1 = await waitForMessage(client1, (m) => m.type === "request:result" && m.requestId === "rematch_p1");
  const rematchCode = rem1.payload.data.roomCode;

  // External client 3 joins rematch to trigger countdown
  client3.send(JSON.stringify({ protocolVersion: 1, type: "player:join", requestId: "p3", payload: { nickname: "Hank", mode: "code", code: rematchCode } }));
  await waitForMessage(client3, (m) => m.type === "request:result" && m.requestId === "p3");

  // Wait for rematch match to start
  await waitForMessage(client1, (m) => m.type === "game:start");

  // Late client 2 attempts to join the rematch that already started
  client2.send(JSON.stringify({ protocolVersion: 1, type: "player:join", requestId: "late_join", payload: { nickname: "Jesse", mode: "code", code: rematchCode } }));
  const reject = await waitForMessage(client2, (m) => m.type === "request:result" && m.requestId === "late_join");
  assert.equal(reject.payload.status, "rejected");
  assert.equal(reject.payload.code, "MATCH_ALREADY_STARTED");
});

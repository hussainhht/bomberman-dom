import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { LOBBY_EXIT } from "../../src/shared/lobby-world.js";
import { createApplication } from "../../src/server/application.js";
import { createConnection } from "../../src/client/network/connection.js";
import { ClientSessionController, type ClientSessionState } from "../../src/client/session/lifecycle.js";

async function fixture(t: TestContext, countdownDurationMs = 60_000) {
  const app = await createApplication({ enableOrchestrator: true, orchestratorOptions: { lobbyWaitMs: 0, countdownDurationMs } });
  const address = await app.listen({ host: "127.0.0.1", port: 0 });
  const clients: ClientSessionController[] = [];
  t.after(async () => {
    for (const client of clients) { client.dispose(); client.getConnection().dispose(); }
    await app.close();
  });
  async function connect() {
    const connection = createConnection({ url: `ws://127.0.0.1:${address.port}/ws` });
    const listeners = new Set<() => void>();
    const controller = new ClientSessionController({ connection, onStateChange: () => { for (const listener of listeners) listener(); } });
    clients.push(controller);
    function until(predicate: (state: Readonly<ClientSessionState>) => boolean, timeoutMs = 2000): Promise<Readonly<ClientSessionState>> {
      if (predicate(controller.getState())) return Promise.resolve(controller.getState());
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { listeners.delete(check); reject(new Error(`Timed out: ${JSON.stringify(controller.getState())}`)); }, timeoutMs);
        const check = () => {
          const state = controller.getState();
          if (predicate(state)) { clearTimeout(timer); listeners.delete(check); resolve(state); }
        };
        listeners.add(check);
      });
    }
    connection.connect();
    await until(state => state.connectionStatus === "open");
    return { controller, until };
  }
  return { connect, app };
}

test("default /ws shares four lobby avatars, accepts intentions only, stops stale input and removes departures", { timeout: 10000 }, async t => {
  const { connect, app } = await fixture(t);
  const host = await connect(); host.controller.createLobby("Host");
  const first = await host.until(state => state.lobby !== null);
  const id = first.playerId!, roomId = first.roomId!, code = first.roomCode!;
  const guests = [];
  for (let i = 0; i < 3; i++) {
    const guest = await connect(); guest.controller.joinByCode(`Guest ${i}`, code); guests.push(guest);
    await guest.until(state => state.players.length === i + 2);
  }
  await host.until(state => state.players.length === 4);
  host.controller.sendLobbyMovement("right", 1);
  assert.equal(first.lobby!.columns, 20); assert.equal(first.lobby!.rows, 10);
  const moved = await host.until(state => state.lobby!.positions[id]!.x > first.lobby!.positions[id]!.x);
  const shared = await guests[0]!.until(state => state.lobby!.positions[id]!.settledInputSeq === 1);
  assert.deepEqual(shared.lobby, moved.lobby);
  host.controller.sendLobbyMovement("none", 2);
  const stopped = await host.until(state => state.lobby!.positions[id]!.settledInputSeq === 2);
  const stopX = stopped.lobby!.positions[id]!.x;
  const connection = host.controller.getConnection();
  connection.send({ protocolVersion: 1, type: "lobby:move", roomId, requestId: "req_9991", payload: { direction: "right", inputSeq: 2 } });
  connection.send({ protocolVersion: 1, type: "lobby:move", roomId, requestId: "req_9992", payload: { direction: "right", inputSeq: 999, x: 10, y: 2 } });
  connection.send({ protocolVersion: 1, type: "lobby:move", roomId, requestId: "req_9993", payload: { direction: "diagonal", inputSeq: 999 } });
  connection.send({ protocolVersion: 1, type: "lobby:move", roomId: "room_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", requestId: "req_9994", payload: { direction: "right", inputSeq: 999 } });
  await new Promise(resolve => setTimeout(resolve, 150));
  assert.equal(app.orchestrator!.getRooms().get(roomId)!.lobby!.positions[id]!.x, stopX);
  assert.equal(app.orchestrator!.getRooms().get(roomId)!.lobby!.positions[id]!.settledInputSeq, 2);
  host.controller.sendLobbyMovement("right", 3);
  const timedOut = await host.until(state => state.lobby!.positions[id]!.settledInputSeq === 3 && state.lobby!.positions[id]!.direction === "none");
  assert.ok(timedOut.lobby!.positions[id]!.x > stopX);
  for (const guest of guests) guest.controller.leaveRoom();
  const cancelled = await host.until(state => state.screen === "waiting" && state.players.length === 1);
  assert.equal(Object.keys(cancelled.lobby!.positions).length, 1);
  assert.equal(cancelled.lobby!.positions[id]!.direction, "none");
  host.controller.leaveRoom();
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.equal(app.orchestrator!.getRooms().size, 0);
});

test("boarding and departing accept late joins, reject walking and start the real four-player match on the original deadline", { timeout: 7000 }, async t => {
  const { connect, app } = await fixture(t, 3600);
  const host = await connect(); host.controller.createLobby("Host");
  const first = await host.until(state => state.lobby !== null);
  const friend = await connect(); friend.controller.joinByCode("Friend", first.roomCode!);
  const countdown = await host.until(state => state.screen === "countdown");
  const deadline = countdown.countdownEndsAtMs!;
  await host.until(state => state.countdownRemainingMs !== null && state.countdownRemainingMs < 2950);
  const boardingJoin = await connect(); boardingJoin.controller.joinByCode("Boarding", first.roomCode!);
  await boardingJoin.until(state => state.players.length === 3);
  const position = host.controller.getState().lobby!.positions[first.playerId!]!;
  host.controller.getConnection().send({ protocolVersion: 1, type: "lobby:move", roomId: first.roomId, requestId: "req_999", payload: { direction: "right", inputSeq: 999 } });
  await host.until(state => state.countdownRemainingMs !== null && state.countdownRemainingMs < 900, 4000);
  const departureJoin = await connect(); departureJoin.controller.joinByCode("Departing", first.roomCode!);
  const late = await departureJoin.until(state => state.players.length === 4);
  assert.equal(late.countdownEndsAtMs, deadline);
  assert.deepEqual(host.controller.getState().lobby!.positions[first.playerId!]!, position);
  for (const client of [host, friend, boardingJoin, departureJoin]) await client.until(state => state.screen === "arena");
  const room = app.orchestrator!.getRooms().get(first.roomId!)!;
  assert.equal(room.lobby, undefined);
  assert.equal(Object.keys(room.match!.players).length, 4);
  assert.ok(performance.now() >= deadline && performance.now() - deadline < 1000);
});

test("real clients share restaurant collisions and stop at the closed RV boarding gate", { timeout: 10000 }, async t => {
  const { connect } = await fixture(t);
  const host = await connect(); host.controller.createLobby("Host");
  const first = await host.until(state => state.lobby !== null);
  const guest = await connect(); guest.controller.joinByCode("Guest", first.roomCode!);
  await guest.until(state => state.players.length === 2);
  const id = first.playerId!;
  let sequence = 0;
  async function walk(direction: "down" | "right", reached: (state: Readonly<ClientSessionState>) => boolean) {
    host.controller.sendLobbyMovement(direction, ++sequence);
    const refresh = setInterval(() => host.controller.sendLobbyMovement(direction, ++sequence), 100);
    try { await host.until(reached, 4000); }
    finally { clearInterval(refresh); host.controller.sendLobbyMovement("none", ++sequence); }
    await host.until(state => state.lobby!.positions[id]!.settledInputSeq === sequence);
  }
  await walk("down", state => state.lobby!.positions[id]!.y >= LOBBY_EXIT.y);
  await walk("right", state => state.lobby!.positions[id]!.x >= 14.68 - 1e-6);
  const stopped = host.controller.getState().lobby!.positions[id]!;
  const shared = await guest.until(state => state.lobby!.positions[id]!.settledInputSeq === sequence);
  assert.deepEqual(shared.lobby!.positions[id], stopped);
  assert.ok(Math.abs(stopped.x - 14.68) < 1e-6, "the feet stop on the doorstep, before the decorative exterior");
});

test("Quick play applies the real server roster and keeps confirmed room membership", { timeout: 5000 }, async t => {
  const { connect } = await fixture(t);
  const host = await connect();
  assert.equal(host.controller.joinQuickPlay("Bader"), true);
  const room = await host.until(state => state.players.length === 1);
  assert.equal(room.screen, "waiting");
  assert.equal(room.players[0]?.id, room.playerId);
  assert.equal(room.players[0]?.nickname, "Bader");
  assert.ok(room.roomId);
  assert.ok(room.roomCode);
  assert.equal(room.isHost, true);

  const guest = await connect();
  assert.equal(guest.controller.joinQuickPlay("Qasim"), true);
  await host.until(state => state.players.length === 2);
  const joined = await guest.until(state => state.players.length === 2 && state.screen === "countdown");
  assert.equal(joined.roomId, room.roomId);
  assert.equal(joined.screen, "countdown");
  assert.ok(joined.countdownRemainingMs! > 0);

  assert.equal(host.controller.sendChatMessage("Hello from Bader"), true);
  await host.until(state => state.chatMessages.length === 1);
  const received = await guest.until(state => state.chatMessages.length === 1);
  assert.equal(received.chatMessages[0]?.senderNickname, "Bader");
  assert.equal(received.chatMessages[0]?.senderPlayerId, room.playerId);
  assert.equal(host.controller.getState().isHost, true, "chat acknowledgement cannot replace admission metadata");

  host.controller.leaveRoom();
  const remaining = await guest.until(state => state.players.length === 1 && state.screen === "waiting");
  assert.equal(remaining.isHost, true);
  assert.equal(remaining.screen, "waiting");
});

test("Create Lobby stays private; code admission targets it and chat stays in that room", { timeout: 5000 }, async t => {
  const { connect } = await fixture(t);
  const host = await connect();
  assert.equal(host.controller.createLobby("Bader"), true);
  const privateRoom = await host.until(state => state.players.length === 1);
  assert.match(privateRoom.roomCode!, /^[ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);

  const quick = await connect();
  assert.equal(quick.controller.joinQuickPlay("Hussain"), true);
  const publicRoom = await quick.until(state => state.players.length === 1);
  assert.notEqual(publicRoom.roomId, privateRoom.roomId);

  const friend = await connect();
  assert.equal(friend.controller.joinByCode("Qasim", ` ${privateRoom.roomCode!.toLowerCase()} `), true);
  const joined = await friend.until(state => state.players.length === 2);
  assert.equal(joined.roomId, privateRoom.roomId);
  assert.equal(joined.roomCode, privateRoom.roomCode);
  assert.equal(joined.isHost, false);
  assert.equal(friend.controller.sendChatMessage("Private hello"), true);
  const heard = await host.until(state => state.chatMessages.length === 1);
  assert.equal(heard.chatMessages[0]?.senderNickname, "Qasim");
  assert.equal(quick.controller.getState().chatMessages.length, 0);

  const duplicate = await connect();
  assert.equal(duplicate.controller.joinByCode("Bader", privateRoom.roomCode!), true);
  const rejected = await duplicate.until(state => state.error !== null);
  assert.equal(rejected.screen, "entry");
  assert.equal(rejected.roomId, null);
  assert.equal(rejected.nickname, "Bader");
  assert.equal(rejected.error, "Nickname already taken in this room.");
});

test("live lobby settings enforce host/phase authority and chat reports canonical acceptance and rate rejection", { timeout: 5000 }, async t => {
  const { connect, app } = await fixture(t);
  const host = await connect(); host.controller.createLobby("Host");
  const room = await host.until(state => state.players.length === 1);
  host.controller.getConnection().send({ protocolVersion: 1, type: "room:set-map", requestId: "req_8001", roomId: room.roomId,
    payload: { mapId: "desert_rv" } });
  await host.until(state => state.mapId === "desert_rv");
  host.controller.setVisibility("public");
  await host.until(state => state.visibility === "public");
  host.controller.setVisibility("private");
  await host.until(state => state.visibility === "private");
  const guest = await connect(); guest.controller.joinByCode("Guest", room.roomCode!);
  await guest.until(state => state.players.length === 2);
  const target = app.orchestrator!.getRooms().get(room.roomId!)!;
  guest.controller.getConnection().send({ protocolVersion: 1, type: "room:set-visibility", requestId: "req_8001", roomId: room.roomId,
    payload: { visibility: "public" } });
  await guest.until(state => state.error?.includes("host can change") === true);
  assert.equal(target.visibility, "private");
  host.controller.getConnection().send({ protocolVersion: 1, type: "room:set-map", requestId: "req_8002", roomId: room.roomId,
    payload: { mapId: "super_meth_lab" } });
  await host.until(state => state.error?.includes("locked") === true);
  assert.equal(target.mapId, "desert_rv");
  for (let i = 0; i < 3; i++) {
    const accepted = await new Promise(resolve => {
      assert.equal(host.controller.sendChatMessage(`  Canonical   ${i}  `, resolve), true);
      assert.equal(host.controller.sendChatMessage("Duplicate while pending"), false);
    });
    assert.deepEqual(accepted, { ok: true });
  }
  const rejected = await new Promise(resolve => host.controller.sendChatMessage("Rate-limited draft", resolve));
  assert.deepEqual(rejected, { ok: false, message: "Chat is too fast. Wait a moment before sending again." });
  const history = await guest.until(state => state.chatMessages.length === 3);
  assert.deepEqual(history.chatMessages.map(message => message.text), ["Canonical 0", "Canonical 1", "Canonical 2"]);
  assert.equal(history.chatMessages.every(message => message.senderPlayerId === room.playerId), true);
});

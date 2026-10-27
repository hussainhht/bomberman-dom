import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createApplication } from "../../src/server/application.js";
import { createConnection } from "../../src/client/network/connection.js";
import { ClientSessionController, type ClientSessionState } from "../../src/client/session/lifecycle.js";

async function fixture(t: TestContext) {
  const app = await createApplication({ enableOrchestrator: true, orchestratorOptions: { countdownDurationMs: 60_000 } });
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
    function until(predicate: (state: Readonly<ClientSessionState>) => boolean): Promise<Readonly<ClientSessionState>> {
      if (predicate(controller.getState())) return Promise.resolve(controller.getState());
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { listeners.delete(check); reject(new Error(`Timed out: ${JSON.stringify(controller.getState())}`)); }, 2000);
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
  return { connect };
}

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

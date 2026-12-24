import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { invitedRoomCode } from "../../src/client/invite.js";
import { createLocalConnection, SOLO_SEAT, type LocalOptions } from "../../src/client/local/connection.js";
import { createConnection } from "../../src/client/network/connection.js";
import { AuthoritativeMatchConsumer } from "../../src/client/arena/match-consumer.js";
import { ClientSessionController, type ClientSessionState } from "../../src/client/session/lifecycle.js";
import { createSeatStore, screenPath } from "../../src/client/session/seat.js";
import { createApplication } from "../../src/server/application.js";
import type { OrchestratorOptions } from "../../src/server/orchestrator.js";

/** One browser tab. Its storage outlives the page, like sessionStorage. */
function tabStorage() {
  const kept = new Map<string, string>();
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => { kept.set(key, value); },
    removeItem: (key: string) => { kept.delete(key); },
  };
}

test("a tab remembers its seat, and blocked storage never stops play", () => {
  const seats = createSeatStore(tabStorage());
  assert.equal(seats.load(), null);
  seats.save({ token: "secret", roomCode: "KQMPTR" });
  assert.deepEqual(seats.load(), { token: "secret", roomCode: "KQMPTR" });
  seats.clear();
  assert.equal(seats.load(), null);
  for (const broken of ["{", "7", "{}", '{"token":4}']) {
    assert.equal(createSeatStore({ ...tabStorage(), getItem: () => broken }).load(), null, broken);
  }
  const fail = () => { throw new Error("blocked"); };
  const blocked = createSeatStore({ getItem: fail, setItem: fail, removeItem: fail });
  assert.equal(blocked.load(), null);
  assert.doesNotThrow(() => { blocked.save({ token: "secret", roomCode: null }); blocked.clear(); });
});

test("the address names the screen, and the same address works as an invite", () => {
  const at = (screen: ClientSessionState["screen"], roomCode: string | null = "KQMPTR", solo = false) => screenPath({ screen, roomCode, solo });
  assert.equal(at("entry"), "/");
  assert.equal(at("waiting"), "/lobby/KQMPTR");
  assert.equal(at("countdown"), "/lobby/KQMPTR");
  assert.equal(at("arena"), "/match/KQMPTR");
  assert.equal(at("results"), "/results/KQMPTR");
  assert.equal(at("arena", null, true), "/solo");
  assert.equal(at("entry", null, true), "/");
  for (const path of ["/lobby/KQMPTR", "/match/kqmptr", "/results/KQMPTR/"]) assert.equal(invitedRoomCode("", path), "KQMPTR", path);
  for (const path of ["/", "/solo", "/lobby/", "/lobby/ABC", "/lobby/KQMPTR/x", "/other/KQMPTR"]) assert.equal(invitedRoomCode("", path), "", path);
  assert.equal(invitedRoomCode("?room=ABCDEF", "/lobby/KQMPTR"), "ABCDEF");
});

async function fixture(t: TestContext, options: OrchestratorOptions = {}) {
  const app = await createApplication({ enableOrchestrator: true, orchestratorOptions: { countdownDurationMs: 60, ...options } });
  const address = await app.listen({ host: "127.0.0.1", port: 0 });
  const pages: Array<{ close(): void }> = [];
  t.after(async () => {
    for (const page of pages) page.close();
    await app.close();
  });
  /** Loading the page again with the same storage is a refresh. */
  function open(storage = tabStorage()) {
    const sockets: WebSocket[] = [];
    const connection = createConnection({
      url: `ws://127.0.0.1:${address.port}/ws`,
      WebSocketImpl: class extends WebSocket { constructor(url: string) { super(url); sockets.push(this); } } as typeof WebSocket,
    });
    const listeners = new Set<() => void>();
    const consumer = new AuthoritativeMatchConsumer({ localPlayerId: "" });
    const screens: string[] = [];
    const controller = new ClientSessionController({
      connection, seats: createSeatStore(storage), matchConsumer: consumer,
      onStateChange: state => {
        const shown = state.screen === "entry" && state.resuming ? "returning" : state.screen;
        if (screens.at(-1) !== shown) screens.push(shown);
        for (const listener of [...listeners]) listener();
      },
    });
    let open = true;
    const page = {
      controller, consumer, storage, screens,
      get state() { return controller.getState(); },
      until(predicate: (state: Readonly<ClientSessionState>) => boolean, timeoutMs = 3000) {
        return new Promise<Readonly<ClientSessionState>>((resolve, reject) => {
          const timer = setTimeout(() => { listeners.delete(check); reject(new Error(`Timed out: ${predicate} ${JSON.stringify(controller.getState())}`)); }, timeoutMs);
          const check = () => {
            if (!predicate(controller.getState())) return;
            clearTimeout(timer); listeners.delete(check); resolve(controller.getState());
          };
          listeners.add(check);
          check();
        });
      },
      /** The network drops, the page stays. */
      drop() { sockets.at(-1)!.close(); },
      close() { if (open) { open = false; controller.dispose(); connection.dispose(); } },
    };
    pages.push(page);
    connection.connect();
    return page;
  }
  return { app, open };
}

test("a refresh in the lobby, in the match and at the results returns to the same place", { timeout: 15_000 }, async t => {
  const { app, open } = await fixture(t);
  const host = open(); await host.until(state => state.connectionStatus === "open");
  host.controller.createLobby("Bader");
  const lobby = await host.until(state => state.players.length === 1 && state.roomCode !== null);
  let guest = open(); await guest.until(state => state.connectionStatus === "open");
  guest.controller.joinByCode("Qasim", lobby.roomCode!);
  const before = await guest.until(state => state.players.length === 2);

  const refresh = async () => {
    guest.close();
    guest = open(guest.storage);
    assert.equal(guest.state.resuming, true, "the page knows at once that it is coming back");
    assert.equal(guest.state.screen, "entry");
  };
  await refresh();
  const back = await guest.until(state => state.players.length === 2);
  assert.equal(back.screen, "waiting");
  assert.deepEqual(guest.screens, ["returning", "waiting"], "the start screen never flashes in between");
  assert.equal(back.resuming, false);
  assert.equal(back.playerId, before.playerId);
  assert.equal(back.nickname, "Qasim");
  assert.equal(back.roomCode, lobby.roomCode);

  host.controller.setGameMode("classic");
  await guest.until(state => state.gameMode === "classic");
  host.controller.setReady(true);
  guest.controller.setReady(true);
  await Promise.all([host, guest].map(page => page.until(state => state.screen === "arena")));
  const matchId = guest.state.matchId;
  await refresh();
  const playing = await guest.until(state => state.screen === "arena");
  assert.equal(playing.matchId, matchId);
  assert.deepEqual(guest.screens, ["returning", "arena"]);
  await guest.until(state => !state.resuming);
  assert.ok(guest.consumer.getPlayer(before.playerId!), "the running match is on the page again");
  assert.equal(host.state.screen, "arena", "nobody else noticed");

  // End it on the server; the next refresh finds the results.
  const room = app.orchestrator!.getRooms().get(lobby.roomId!)!;
  const rival = room.match!.players[lobby.playerId!]!;
  room.match = { ...room.match!, players: { ...room.match!.players, [rival.id]: { ...rival, lives: 0, eliminated: true } } };
  await guest.until(state => state.screen === "results");
  await refresh();
  await guest.until(state => state.screen === "results" && !state.resuming);
  assert.equal(guest.consumer.getOutcome()?.winnerPlayerId, before.playerId);
  assert.equal(guest.controller.joinRematch("Qasim"), true);
  const again = await guest.until(state => state.screen === "waiting" && state.players.length > 0);
  assert.equal(again.players.some(player => player.nickname === "Qasim"), true);
});

test("a lost connection reconnects by itself and leaving stops that", { timeout: 15_000 }, async t => {
  const { app, open } = await fixture(t);
  const page = open(); await page.until(state => state.connectionStatus === "open");
  page.controller.createLobby("Bader");
  const lobby = await page.until(state => state.players.length === 1);
  page.drop();
  const lost = await page.until(state => state.connectionStatus === "closed");
  assert.equal(lost.screen, "waiting", "the lobby stays on screen");
  assert.equal(lost.resuming, true);
  const back = await page.until(state => state.connectionStatus === "open" && !state.resuming);
  assert.equal(back.playerId, lobby.playerId);
  assert.equal(back.roomId, lobby.roomId);
  assert.equal(app.orchestrator!.getRooms().size, 1);

  page.drop();
  await page.until(state => state.connectionStatus === "closed");
  page.controller.leaveRoom();
  assert.equal(page.state.screen, "entry");
  await page.until(state => state.connectionStatus === "open");
  assert.equal(page.state.resuming, false);
  assert.equal(page.storage.kept.size, 0, "Leave forgets the seat");
  assert.equal(page.state.screen, "entry");
});

test("a seat that is gone ends on the start screen with the reason", { timeout: 5_000 }, async t => {
  const { open } = await fixture(t);
  const storage = tabStorage();
  createSeatStore(storage).save({ token: "11111111-1111-4111-8111-111111111111", roomCode: "KQMPTR" });
  const page = open(storage);
  const state = await page.until(state => state.error !== null);
  assert.equal(state.screen, "entry");
  assert.equal(state.resuming, false);
  assert.equal(storage.kept.size, 0);
});

test("a second tab takes the seat over and the first one says so", { timeout: 5_000 }, async t => {
  const { open } = await fixture(t);
  const first = open(); await first.until(state => state.connectionStatus === "open");
  first.controller.createLobby("Bader");
  const lobby = await first.until(state => state.players.length === 1);
  // Duplicating a tab copies its storage.
  const copy = tabStorage();
  for (const [key, value] of first.storage.kept) copy.setItem(key, value);
  const second = open(copy);
  assert.equal((await second.until(state => state.screen === "waiting")).playerId, lobby.playerId);
  const moved = await first.until(state => state.screen === "entry" && state.error !== null);
  assert.match(moved.error ?? "", /another tab/);
  assert.equal(first.storage.kept.size, 0);
});

test("the start screen lists rooms, joins a public one and asks a private host", { timeout: 10_000 }, async t => {
  const { open } = await fixture(t);
  const host = open(); await host.until(state => state.connectionStatus === "open");
  host.controller.createLobby("Bader");
  const lobby = await host.until(state => state.players.length === 1);
  host.controller.setGameMode("bad_blood");
  const guest = open();
  const [listing] = (await guest.until(state => state.rooms.some(room => room.gameMode === "bad_blood"))).rooms;
  assert.equal(listing!.visibility, "private");
  assert.equal(listing!.hostNickname, "Bader");

  const ask = () => guest.controller.joinRoom("Qasim", lobby.roomId!, "jesse_s1");
  assert.equal(ask(), true);
  assert.equal(guest.state.askingRoomId, lobby.roomId);
  assert.equal(ask(), false, "one request at a time");
  assert.equal((await host.until(state => state.joinRequests.length === 1)).joinRequests[0]!.nickname, "Qasim");
  guest.controller.cancelJoin();
  const cancelled = await guest.until(state => state.askingRoomId === null);
  assert.equal(cancelled.error, null, "taking a request back is not an error");
  await host.until(state => state.joinRequests.length === 0);

  assert.equal(ask(), true);
  const [request] = (await host.until(state => state.joinRequests.length === 1)).joinRequests;
  assert.equal(host.controller.answerJoin(request!.id, true), true);
  const joined = await guest.until(state => state.screen === "waiting");
  assert.equal(joined.roomId, lobby.roomId);
  assert.equal(joined.askingRoomId, null);

  const other = open(); await other.until(state => state.rooms.length === 1);
  host.controller.setVisibility("public");
  await other.until(state => state.rooms[0]?.visibility === "public");
  assert.equal(other.controller.joinRoom("Hussain", lobby.roomId!), true);
  assert.equal(other.state.askingRoomId, null, "a public room needs no answer");
  await other.until(state => state.screen === "waiting" && state.players.length === 3);
  assert.equal(host.controller.setBotDifficulty("easy"), true);
  await other.until(state => state.botDifficulty === "easy");
  assert.equal(other.controller.setBotDifficulty("hard"), false, "only the host");
});

test("a solo game goes on after a refresh", async t => {
  const frames: Array<(now: number) => void> = [];
  const hide = new Set<() => void>();
  const saved = { raf: globalThis.requestAnimationFrame, caf: globalThis.cancelAnimationFrame, window: globalThis.window };
  globalThis.requestAnimationFrame = callback => frames.push(callback);
  globalThis.cancelAnimationFrame = () => { frames.length = 0; };
  globalThis.window = { addEventListener: (_: string, save: () => void) => hide.add(save), removeEventListener: (_: string, save: () => void) => hide.delete(save) } as never;
  t.after(() => { globalThis.requestAnimationFrame = saved.raf; globalThis.cancelAnimationFrame = saved.caf; globalThis.window = saved.window; });
  const storage = tabStorage();
  function open() {
    const options: LocalOptions = { mapId: "super_meth_lab", mapSize: 15 as never };
    const connection = createLocalConnection(options, storage);
    const seen: Array<{ type: string; requestId?: string; roomId?: string; matchId?: string; payload: any }> = [];
    connection.subscribe(event => { if (event.kind === "message") seen.push(event.message as never); });
    connection.connect();
    let request = 0;
    return {
      options, connection, last: (type: string) => seen.filter(message => message.type === type).at(-1)!,
      async send(type: string, payload: object, fields: object = {}) {
        connection.send({ protocolVersion: 1, type, requestId: `req_${++request}`, payload, ...fields } as never);
        await Promise.resolve(); await Promise.resolve();
      },
      run(ms: number) { const now = performance.now(); for (const frame of frames.splice(0)) frame(now + ms); },
      refresh() { for (const save of [...hide]) save(); connection.dispose(); frames.length = 0; return open(); },
    };
  }

  let game = open();
  await game.send("player:resume", { seatToken: SOLO_SEAT });
  assert.equal(game.last("request:result").payload.code, "SEAT_GONE", "nothing to go back to yet");
  await game.send("player:join", { nickname: "Ann", mode: "create_lobby", characterId: "mike" });
  const { roomId, payload: { hostPlayerId } } = game.last("room:update");
  await game.send("room:set-mode", { gameMode: "bad_blood" }, { roomId });
  await game.send("room:set-bot-difficulty", { botDifficulty: "easy" }, { roomId });

  game = game.refresh();
  await game.send("player:resume", { seatToken: SOLO_SEAT });
  const lobby = game.last("room:update");
  assert.equal(lobby.roomId, roomId);
  assert.deepEqual([lobby.payload.gameMode, lobby.payload.botDifficulty, lobby.payload.hostPlayerId], ["bad_blood", "easy", hostPlayerId]);
  assert.equal(game.options.botDifficulty, "easy");

  await game.send("local:start", {}, { roomId });
  assert.equal(game.last("room:update").payload.phase, "countdown");
  game = game.refresh();
  await game.send("player:resume", { seatToken: SOLO_SEAT });
  assert.equal(game.last("request:result").payload.data.phase, "countdown");
  game.run(60_000);
  const start = game.last("game:start");
  await game.send("player:move", { direction: "right", inputSeq: 9 }, { matchId: start.matchId });
  game.run(60_100);
  const before = game.last("game:update").payload.state.players[hostPlayerId];

  game = game.refresh();
  await game.send("player:resume", { seatToken: SOLO_SEAT });
  const resumed = game.last("game:start");
  assert.equal(resumed.matchId, start.matchId);
  assert.equal(resumed.payload.state.players[hostPlayerId].x, before.x);
  assert.equal(resumed.payload.state.players[hostPlayerId].ackSeq, 0, "the new page counts its inputs from one");
  await game.send("player:leave", {}, { roomId });
  game = game.refresh();
  await game.send("player:resume", { seatToken: SOLO_SEAT });
  assert.equal(game.last("request:result").payload.code, "SEAT_GONE", "leaving forgets the game");
  game.connection.dispose();
});

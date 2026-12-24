import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { createLocalConnection, type LocalOptions } from "../../src/client/local/connection.js";

// The local game talks the same protocol as a server, so it is tested the same way.
let frames: Array<(now: number) => void> = [];
const saved = { raf: globalThis.requestAnimationFrame, caf: globalThis.cancelAnimationFrame };
before(() => {
  globalThis.requestAnimationFrame = callback => frames.push(callback);
  globalThis.cancelAnimationFrame = () => { frames = []; };
});
after(() => { globalThis.requestAnimationFrame = saved.raf; globalThis.cancelAnimationFrame = saved.caf; });

interface Seen { type: string; roomId?: string; payload: Record<string, any> }

function start(options: LocalOptions) {
  const seen: Seen[] = [];
  const connection = createLocalConnection(options);
  connection.subscribe(event => { if (event.kind === "message") seen.push(event.message as unknown as Seen); });
  connection.connect();
  let request = 0;
  const send = async (type: string, payload: object, roomId?: string) => {
    connection.send({ protocolVersion: 1, type, requestId: `req_${++request}`, payload, ...(roomId ? { roomId } : {}) } as never);
    await Promise.resolve(); await Promise.resolve();
  };
  const lobby = () => seen.filter(message => message.type === "room:update").at(-1)!;
  return { connection, seen, send, lobby };
}

test("the local lobby asks for the mode once, and a rematch keeps the answer", async () => {
  const options: LocalOptions = { mapId: "super_meth_lab", mapSize: { columns: 15, rows: 15 } as never, characterId: "mike" };
  const game = start(options);
  await game.send("player:join", { nickname: "Ann", mode: "create_lobby", characterId: "mike" });
  assert.equal(game.lobby().payload.gameMode, null);
  await game.send("room:set-mode", { gameMode: "bad_blood" }, game.lobby().roomId);
  assert.equal(game.lobby().payload.gameMode, "bad_blood");
  assert.equal(game.lobby().payload.phase, "waiting", "choosing in a waiting lobby does not start the match");

  options.stayInLobby = true;
  await game.send("player:join", { nickname: "Ann", mode: "rematch" });
  assert.equal(game.lobby().payload.gameMode, "bad_blood");
  assert.equal(game.lobby().payload.phase, "waiting", "Return to Lobby waits");
  assert.equal(options.stayInLobby, false, "only once");

  await game.send("player:join", { nickname: "Ann", mode: "rematch" });
  assert.equal(game.lobby().payload.gameMode, "bad_blood");
  assert.equal(game.lobby().payload.phase, "countdown", "Play Again goes straight on");
  await game.send("room:set-mode", { gameMode: "classic" }, game.lobby().roomId);
  assert.equal(game.lobby().payload.gameMode, "bad_blood", "the countdown locks the mode");
  game.connection.dispose();
});

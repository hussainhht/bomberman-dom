// One scripted evening on the live server: private joins, votes, seats, pause, a whole
// match, results and a rematch. Every server send is logged in one global order, so a
// change of order between two different players is visible as well.
// Session timers run on a mock clock. Only loopback sockets use real time.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mock } from "node:test";
import WebSocket from "ws";

export async function playScenario(createApplication) {
  let now = 1_000;
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const app = await createApplication({ enableOrchestrator: true, orchestratorOptions: {
    nowMs: () => now, workMs: () => 0, autoScheduleMatches: false, createSeed: () => 42,
  } });
  const server = app.orchestrator;
  const log = [];
  const seen = new Set();
  const live = new Set();
  let accepting;
  // ws answers through this method, so an own property sees each application message once.
  app.transport.on("connection", socket => {
    const { name } = accepting;
    accepting.serverSide = socket;
    const send = socket.send;
    socket.send = function (data, ...rest) {
      log.push(`${name} < ${data}`);
      seen.add(JSON.parse(data).type);
      return send.call(this, data, ...rest);
    };
    socket.on("close", () => log.push(`${name} closed`));
  });
  const mark = label => log.push(`-- ${label} @${now}`);

  try {
    const { port } = await app.listen({ host: "127.0.0.1", port: 0 });

    async function connect(name) {
      const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
      const peer = { name, socket, frames: [], seq: 0, serverSide: undefined };
      accepting = peer;
      let counter = 0;
      socket.on("message", data => peer.frames.push(JSON.parse(data)));
      await once(socket, "open");
      live.add(peer);
      peer.raw = text => socket.send(text);
      peer.send = (type, payload = {}, extra = {}) => {
        const requestId = `req_${++counter}`;
        socket.send(JSON.stringify({ protocolVersion: 1, type, payload, requestId, ...extra }));
        return requestId;
      };
      // Everything sent before this has been handled once the pong is back.
      peer.flush = async () => {
        const id = peer.send("clock:ping");
        while (!peer.frames.some(frame => frame.type === "clock:pong" && frame.requestId === id)) {
          await once(socket, "message", { signal: AbortSignal.timeout(10_000) });
        }
      };
      peer.ask = async (type, payload, extra) => {
        const id = peer.send(type, payload, extra);
        await peer.flush();
        return peer.frames.find(frame => frame.type === "request:result" && frame.requestId === id)?.payload;
      };
      peer.last = type => peer.frames.filter(frame => frame.type === type).at(-1);
      return peer;
    }
    async function drop(peer) {
      live.delete(peer);
      const closed = once(peer.serverSide, "close");
      peer.socket.terminate();
      await closed;
    }
    // Twice, so that answers to heartbeat pings have arrived before time moves on.
    async function settle() {
      for (let round = 0; round < 2; round++) for (const peer of live) await peer.flush();
    }
    async function advance(ms, stepMs = 50) {
      for (let passed = 0; passed < ms; passed += stepMs) {
        now += stepMs;
        mock.timers.tick(stepMs);
        server.runMatchTimingPass();
        if ((passed / stepMs) % 40 === 39) await settle();
      }
      await settle();
    }

    mark("lobby options and the list of rooms");
    const watcher = await connect("Watcher");
    watcher.send("rooms:watch");
    await watcher.flush();
    const a = await connect("Alpha");
    const host = (await a.ask("player:join", { mode: "create_lobby", nickname: "Alpha", characterId: "mike" })).data;
    const inRoom = { roomId: host.roomId };
    await advance(250);
    for (const [type, payload] of [
      ["room:set-mode", { gameMode: "bad_blood" }], ["room:set-map", { mapId: "car_wash" }], ["room:set-map-size", { mapSize: 11 }],
      ["room:set-bot-difficulty", { botDifficulty: "easy" }], ["room:set-bot-difficulty", { botDifficulty: "nonsense" }],
      ["room:set-bots", { botCount: 2 }], ["room:set-bots", { botCount: 1 }], ["room:set-foo", {}], ["constructor", {}],
      ["room:answer-join", { joinRequestId: "join_9", accept: true }], ["room:vote-map", { mapId: "car_wash" }],
      ["room:select-character", { characterId: "hank" }], ["room:ready", { ready: "yes" }], ["game:pause-request", {}],
    ]) await a.ask(type, payload, inRoom);
    a.raw("{");
    a.raw(JSON.stringify({ protocolVersion: 1, type: "room:ready", payload: { ready: true }, ...inRoom }));
    a.raw(JSON.stringify({ protocolVersion: 1, type: "room:set-map", payload: {}, ...inRoom }));
    for (let line = 0; line < 4; line++) await a.ask("chat:send", { text: `line ${line}` }, inRoom);
    await a.ask("chat:send", { text: "" }, inRoom);

    mark("private join requests: declined, cooling down, cancelled, accepted, opened");
    const b = await connect("Beta");
    const knock = nickname => ({ mode: "room", roomId: host.roomId, nickname });
    b.send("player:join", knock("Beta"));
    await b.flush();
    const waitingId = () => a.last("room:update").payload.joinRequests.at(-1).id;
    await a.flush();
    await a.ask("room:answer-join", { joinRequestId: waitingId(), accept: false }, inRoom);
    await b.ask("player:join", knock("Beta"));
    await advance(15_000);
    b.send("player:join", knock("Beta"));
    await b.ask("player:join", knock("Beta"));
    b.send("room:cancel-join");
    await b.ask("player:join", knock("alpha"));
    b.send("player:join", knock("Beta"));
    await b.flush();
    await a.flush();
    await a.ask("room:answer-join", { joinRequestId: waitingId(), accept: true }, inRoom);
    await b.flush();
    const seatOf = peer => peer.frames.find(frame => frame.payload?.data?.seatToken)?.payload.data;
    assert.ok(seatOf(b), "Beta was let in");
    await b.ask("room:set-map", { mapId: "junkyard" }, inRoom);
    b.send("lobby:move", { direction: "right", inputSeq: 1 }, inRoom);
    await b.flush();
    await advance(300);
    const c = await connect("Gamma");
    c.send("player:join", knock("Gamma"));
    await c.flush();

    mark("opening the room admits Gamma, fills it and starts the countdown");
    await a.ask("room:set-visibility", { visibility: "public" }, inRoom);
    await settle();
    assert.equal(a.last("room:update").payload.phase, "countdown");
    await a.ask("room:set-map", { mapId: "junkyard" }, inRoom);
    const { candidates } = a.last("room:update").payload.mapVote;
    await b.ask("room:vote-map", { mapId: candidates[2] }, inRoom);
    await c.ask("room:vote-map", { mapId: candidates[2] }, inRoom);
    await a.ask("room:vote-map", { mapId: candidates[0] }, inRoom);
    await c.ask("room:select-character", { characterId: "hank" }, inRoom);
    await c.ask("room:select-character", { characterId: "tuco" }, inRoom);
    const late = await connect("Late");
    await late.ask("player:join", { mode: "code", nickname: "Late", code: host.roomCode });
    await late.ask("player:join", { mode: "code", nickname: "Late", code: "ZZZZZZ" });
    await late.ask("player:leave"); // Took the bot's place; now the bot returns.

    mark("seats: a lost connection returns, a second page takes over a connected one");
    await drop(b);
    await advance(1_000);
    const b2 = await connect("Beta2");
    await b2.ask("player:resume", { seatToken: seatOf(b).seatToken });
    const c2 = await connect("Gamma2");
    await c2.ask("player:resume", { seatToken: seatOf(c).seatToken });
    await c.ask("chat:send", { text: "from the old page" }, inRoom);
    await c.ask("player:resume", { seatToken: "00000000-0000-4000-8000-999999999999" });
    await settle();

    mark("match start, then a pause that rejects what was still waiting");
    await advance(9_500);
    const { matchId } = a.last("game:start");
    const inMatch = { ...inRoom, matchId };
    const move = (peer, direction) => peer.send("player:move", { inputSeq: ++peer.seq, direction }, inMatch);
    move(a, "right");
    move(b2, "left");
    await a.flush(); await b2.flush();
    await advance(400);
    await a.ask("player:ability", {}, inMatch);
    await late.ask("player:join", { mode: "code", nickname: "Late", code: host.roomCode });
    const pauseId = a.send("game:pause-request", {}, inMatch);
    await a.flush();
    const vote = peer => peer.last("game:pause-state").payload.pause.voteId;
    await b2.flush();
    await b2.ask("game:pause-vote", { voteId: vote(a), accept: true }, inMatch);
    await b2.ask("game:pause-vote", { voteId: vote(a), accept: true }, inMatch);
    c2.send("player:bomb", {}, inMatch);
    move(c2, "left");
    await c2.ask("game:pause-vote", { voteId: vote(a), accept: true }, inMatch);
    await settle();
    assert.equal(a.last("game:pause-state").payload.pause.phase, "paused");
    await c2.ask("player:bomb", {}, inMatch);
    await a.ask("game:pause-request", {}, { ...inMatch, requestId: pauseId });
    await a.ask("game:pause-vote", { voteId: 1, accept: true }, { ...inMatch, requestId: pauseId });

    mark("a seat changes hands while paused");
    await drop(c2);
    await a.flush();
    const c3 = await connect("Gamma3");
    await c3.ask("player:resume", { seatToken: seatOf(c).seatToken });
    await a.ask("game:resume-request", { voteId: 1 }, inMatch);
    await advance(3_100);
    assert.equal(a.last("game:pause-state").payload.pause.phase, "running");
    await a.ask("game:pause-request", {}, inMatch);
    move(c3, "left"); // This page numbers its inputs from one again.
    await c3.flush();
    await advance(200);
    assert.equal(a.last("game:update").payload.state.players[seatOf(c).playerId].ackSeq, 1);

    mark("votes that are declined, expire and lose a voter");
    await b2.ask("game:pause-request", {}, inMatch);
    await a.flush();
    await a.ask("game:pause-vote", { voteId: vote(b2), accept: false }, inMatch);
    await c3.ask("game:pause-request", {}, inMatch);
    await advance(15_100);
    await advance(15_000);
    await b2.ask("game:pause-request", {}, inMatch);
    await b2.ask("chat:send", { text: "leaving" }, inRoom);
    await c3.ask("player:leave");
    await advance(300);

    mark("bombs until the match has a winner");
    for (let round = 0; round < 140 && !a.last("game:end"); round++) {
      b2.send("player:bomb", {}, inMatch);
      if (round % 3 === 0) b2.send("player:ability", {}, inMatch);
      if (round === 0) for (let extra = 0; extra < 40; extra++) b2.send("player:bomb", {}, inMatch);
      move(a, ["up", "left", "down", "right"][round % 4]);
      await b2.flush(); await a.flush();
      await advance(2_000);
    }
    assert.ok(a.last("game:end"), "the match ended");

    mark("results, a return to them, and a rematch with a kept place");
    await b2.ask("player:bomb", {}, inMatch);
    await b2.ask("chat:send", { text: "good game" }, inRoom);
    await drop(b2);
    const b3 = await connect("Beta3");
    await b3.ask("player:resume", { seatToken: seatOf(b).seatToken });
    const again = (await a.ask("player:join", { mode: "rematch", nickname: "Alpha" })).data;
    await advance(250);
    await a.ask("room:set-bots", { botCount: 2 }, { roomId: again.roomId });
    const byCode = (peer, nickname, code) => peer.ask("player:join", { mode: "code", nickname, code });
    await byCode(late, "Late", again.roomCode);
    await byCode(watcher, "Watcher", again.roomCode);
    const extra = await connect("Extra");
    assert.equal((await byCode(extra, "Extra", again.roomCode)).code, "ROOM_RESERVED");
    await b3.ask("player:join", { mode: "rematch", nickname: "Beta" });
    await extra.ask("player:join", { mode: "quick_play", nickname: "Extra" });
    await settle();

    mark("two of four walk away during the countdown and bots replace them");
    await a.ask("room:ready", { ready: true }, { roomId: again.roomId });
    await late.ask("player:join", { mode: "create_lobby", nickname: "Late" });
    await watcher.ask("player:leave");
    await advance(10_500);
    const second = a.last("game:start");
    assert.notEqual(second.matchId, matchId);

    mark("the match clock runs out while a bomb is still waiting for its step");
    // Skip to the last step of the five minutes. Match time follows from the tick.
    const room = server.getRooms().get(again.roomId);
    room.match = { ...room.match, tick: 17_999, matchTimeMs: 17_999 * 1000 / 60 };
    await advance(7, 7); // Between two steps, so this input belongs to the one after the last.
    const lastBomb = b3.send("player:bomb", {}, { roomId: again.roomId, matchId: second.matchId });
    await b3.flush();
    await advance(50);
    assert.equal(b3.frames.find(frame => frame.type === "request:result" && frame.requestId === lastBomb).payload.code, "MATCH_NOT_ACTIVE");
    assert.equal(b3.last("game:end").payload.state.outcome.reason, "time_limit");

    mark("ready starts, a departure stops, and bots filling the room start again");
    const third = (await a.ask("player:join", { mode: "rematch", nickname: "Alpha" })).data;
    const inThird = { roomId: third.roomId };
    await a.ask("room:set-bots", { botCount: 0 }, inThird); // The rematch kept both bots.
    await b3.ask("player:join", { mode: "rematch", nickname: "Beta" });
    const phase = () => a.last("room:update").payload.phase;
    await b3.ask("room:ready", { ready: true }, inThird);
    await b3.ask("room:ready", { ready: false }, inThird);
    await b3.ask("room:ready", { ready: true }, inThird);
    await a.ask("room:ready", { ready: true }, inThird);
    assert.equal(phase(), "countdown");
    await b3.ask("player:leave");
    await a.flush();
    assert.equal(phase(), "waiting");
    await byCode(b3, "Beta", third.roomCode);
    await a.ask("room:set-bots", { botCount: 2 }, inThird);
    assert.equal(phase(), "countdown");

    mark("a held seat that nobody comes back for, in a lobby and in a match");
    await drop(late);
    await advance(11_000);
    await drop(b3);
    await advance(31_000);
    await extra.ask("player:leave");
    await a.ask("player:leave");
    await advance(250);
    await settle();
    assert.equal(server.getRooms().size, 0);
    return { log, timing: server.getMatchTiming(), types: [...seen].sort() };
  } finally {
    for (const peer of live) peer.socket.terminate();
    mock.timers.reset();
    await app.close();
    assert.equal(app.transport.clients.size, 0);
  }
}

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { WebSocket, WebSocketServer } from "ws";
import {
  CHARACTER_IDS,
  MAP_DESCRIPTIONS,
  MAP_IDS,
  MAP_LABELS,
  type MapId,
} from "../../src/shared/constants.js";
import {
  createMapVote,
  MAP_VOTE_CANDIDATE_COUNT,
  MAP_VOTE_DURATION_MS,
  pickVoteCandidates,
  readMapVote,
  resolveMapVoteWinner,
  tallyMapVotes,
} from "../../src/shared/map-vote.js";
import { createMapVoteMessage, isMapVoteMessage } from "../../src/shared/protocol/map-vote.js";
import { createCharacterSelectMessage, isCharacterSelectMessage } from "../../src/shared/protocol/character.js";
import { decodePng, checkPiece } from "../../scripts/check-map-pieces.js";
import { createGameOrchestrator } from "../../src/server/orchestrator.js";

const roomId = "room_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const playerA = "11111111-1111-4111-8111-111111111111";
const playerB = "22222222-2222-4222-8222-222222222222";
const playerC = "33333333-3333-4333-8333-333333333333";

test("every map is registered with valid pieces, a preview and square frames where it has them", () => {
  assert.deepEqual([...MAP_IDS], ["super_meth_lab", "desert_rv", "car_wash", "junkyard", "night_freight", "cash_storage", "laundry"]);
  for (const map of MAP_IDS) {
    assert.ok(MAP_LABELS[map].length > 0);
    assert.ok(MAP_DESCRIPTIONS[map].length > 0);
    assert.ok(existsSync(`public/assets/arena/${map}/preview.png`), `${map} preview exists`);
    assert.ok(existsSync(`public/assets/arena/${map}/sprite.json`), `${map} manifest exists`);
    for (const piece of ["floor", "wall", "block", "border"] as const) {
      const findings = checkPiece(piece, decodePng(readFileSync(`public/assets/arena/${map}/${piece}.png`)));
      assert.ok(!findings.some(f => f.level === "fail"), `${map}/${piece}.png has no failures`);
    }
  }
  for (const map of ["night_freight", "cash_storage", "laundry"] as const) {
    for (const piece of ["wall-2", "wall-3", "block-2", "block-3"] as const) {
      const findings = checkPiece(piece.startsWith("wall") ? "wall" : "block", decodePng(readFileSync(`public/assets/arena/${map}/${piece}.png`)));
      assert.ok(!findings.some(f => f.level === "fail"), `${map}/${piece}.png has no failures`);
    }
  }
  for (const map of ["desert_rv", "night_freight", "cash_storage", "laundry"] as const) for (const size of [11, 13, 15] as const) {
    const frame = decodePng(readFileSync(`public/assets/arena/${map}/border-frame-${size}.png`));
    assert.equal(frame.width, size * 88);
    assert.equal(frame.height, size * 88);
  }
});

test("deterministic map voting picks 3 unique random maps and resolves winners cleanly", () => {
  assert.equal(MAP_VOTE_CANDIDATE_COUNT, 3);
  assert.equal(MAP_VOTE_DURATION_MS, 10_000);
  const seen = new Set<string>();
  for (let seed = 1; seed <= 40; seed++) {
    const picks = pickVoteCandidates(seed);
    assert.equal(picks.length, 3);
    assert.equal(new Set(picks).size, 3);
    seen.add(picks.join(","));
  }
  assert.ok(seen.size > 4, "different seeds produce varied 3-map combinations");
  const offered = new Set(Array.from({ length: 200 }, (_, seed) => pickVoteCandidates(seed)).flat());
  assert.deepEqual([...offered].sort(), [...MAP_IDS].sort(), "old and new maps all come up in the vote");
  assert.deepEqual(pickVoteCandidates(42), pickVoteCandidates(42));

  const vote = createMapVote(7, 10_000);
  const [first, second, third] = vote.candidates as [MapId, MapId, MapId];
  assert.equal(resolveMapVoteWinner(vote, second), second, "zero votes keep the room's map if it is one of the cards");
  const hidden = MAP_IDS.find(id => !vote.candidates.includes(id))!;
  assert.equal(resolveMapVoteWinner(vote, hidden), first, "players never get a map they were not shown");

  vote.votes[playerA] = second;
  vote.votes[playerB] = third;
  vote.votes[playerC] = second;
  const counts = tallyMapVotes(vote.candidates, vote.votes);
  assert.equal(counts.get(first), 0);
  assert.equal(counts.get(second), 2);
  assert.equal(counts.get(third), 1);
  assert.equal(resolveMapVoteWinner(vote, first), second);

  // Tie between first and second breaks deterministically by seeded candidate order.
  const tied = createMapVote(7, 10_000);
  tied.votes[playerA] = first;
  tied.votes[playerB] = second;
  assert.equal(resolveMapVoteWinner(tied, third), first);

  assert.ok(readMapVote(vote, [playerA, playerB, playerC]));
  assert.equal(readMapVote({ ...vote, candidates: [first, first, second] }), undefined);
});

test("map vote and character selection protocol messages reject authority claims and invalid payloads", () => {
  const vote = createMapVoteMessage(roomId, "car_wash", "req_1");
  assert.equal(isMapVoteMessage(vote), true);
  assert.equal(isMapVoteMessage({ ...vote, payload: { mapId: "unknown" } }), false);
  for (const key of ["playerId", "hostPlayerId", "nickname", "host", "isHost"]) {
    assert.equal(isMapVoteMessage({ ...vote, payload: { ...vote.payload, [key]: playerA } }), false);
  }

  const pick = createCharacterSelectMessage(roomId, "saul_goodman", "req_2");
  assert.equal(isCharacterSelectMessage(pick), true);
  assert.equal(isCharacterSelectMessage(createCharacterSelectMessage(roomId, "tuco", "req_3")), true);
  assert.equal(isCharacterSelectMessage(createCharacterSelectMessage(roomId, "skyler_white", "req_4")), true);
  assert.equal(isCharacterSelectMessage({ ...pick, payload: { characterId: "unknown_character" } }), false);
  for (const key of ["playerId", "hostPlayerId", "nickname", "host", "isHost"]) {
    assert.equal(isCharacterSelectMessage({ ...pick, payload: { ...pick.payload, [key]: playerA } }), false);
  }
  assert.equal(CHARACTER_IDS.length, 8);
});

test("orchestrator supports character selection/switching and 3-map voting into game:start", { timeout: 5000 }, async (t) => {
  const wss = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await new Promise<void>(resolve => wss.once("listening", resolve));
  const address = wss.address();
  assert.ok(address && typeof address === "object");
  const orchestrator = createGameOrchestrator(wss, { lobbyWaitMs: 0, countdownDurationMs: 250 });
  t.after(async () => {
    orchestrator.dispose();
    for (const socket of wss.clients) socket.terminate();
    await new Promise<void>(resolve => wss.close(() => resolve()));
  });

  const connect = async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${address.port}`);
    const queue: any[] = [];
    const waiters: Array<(msg: any) => void> = [];
    ws.on("message", raw => {
      const msg = JSON.parse(raw.toString());
      const waiter = waiters.shift();
      if (waiter) waiter(msg);
      else queue.push(msg);
    });
    await new Promise<void>(resolve => ws.once("open", resolve));
    t.after(() => { if (ws.readyState === WebSocket.OPEN) ws.close(); });
    let req = 0;
    const nextOf = async (pred: (m: any) => boolean) => {
      while (true) {
        const idx = queue.findIndex(pred);
        if (idx >= 0) return queue.splice(idx, 1)[0];
        const msg = await new Promise<any>(resolve => waiters.push(resolve));
        if (pred(msg)) return msg;
        queue.push(msg);
      }
    };
    return {
      send: (msg: object) => ws.send(JSON.stringify(msg)),
      id: () => `req_${++req}`,
      nextOf,
    };
  };

  const c1 = await connect();
  const c2 = await connect();

  // Player 1 creates lobby with preferred character "mike"
  const join1Id = c1.id();
  c1.send({ protocolVersion: 1, type: "player:join", requestId: join1Id, payload: { nickname: "Alice", mode: "create_lobby", characterId: "mike" } });
  const join1Res = await c1.nextOf(m => m.type === "request:result" && m.requestId === join1Id);
  assert.equal(join1Res.payload.status, "accepted");
  assert.equal(join1Res.payload.data.characterId, "mike");
  const code = join1Res.payload.data.roomCode as string;
  const createdRoomId = join1Res.payload.data.roomId as string;

  // Player 1 switches to "saul_goodman" while waiting
  const switchId = c1.id();
  c1.send(createCharacterSelectMessage(createdRoomId, "saul_goodman", switchId));
  const switchRes = await c1.nextOf(m => m.type === "request:result" && m.requestId === switchId);
  assert.equal(switchRes.payload.status, "accepted");

  // Player 2 joins by code requesting "saul_goodman" (taken) -> gets first free character ("walter_white")
  const join2Id = c2.id();
  c2.send({ protocolVersion: 1, type: "player:join", requestId: join2Id, payload: { nickname: "Bob", mode: "code", code, characterId: "saul_goodman" } });
  const join2Res = await c2.nextOf(m => m.type === "request:result" && m.requestId === join2Id);
  assert.equal(join2Res.payload.status, "accepted");
  assert.equal(join2Res.payload.data.characterId, "walter_white");

  // Countdown begins immediately (lobbyWaitMs=0) with 3 random map candidates
  const countdownUpdate = await c1.nextOf(m => m.type === "room:update" && m.payload?.phase === "countdown" && m.payload?.mapVote);
  const candidates = countdownUpdate.payload.mapVote.candidates as MapId[];
  assert.equal(candidates.length, 3);
  assert.equal(new Set(candidates).size, 3);

  // Player 2 tries to take Player 1's "saul_goodman" -> rejected
  const takenId = c2.id();
  c2.send(createCharacterSelectMessage(createdRoomId, "saul_goodman", takenId));
  const takenRes = await c2.nextOf(m => m.type === "request:result" && m.requestId === takenId);
  assert.equal(takenRes.payload.status, "rejected");
  assert.equal(takenRes.payload.code, "CHARACTER_TAKEN");

  // Both players vote for candidate[2] so it wins decisively
  const targetMap = candidates[2]!;
  const v1 = c1.id(), v2 = c2.id();
  c1.send(createMapVoteMessage(createdRoomId, targetMap, v1));
  c2.send(createMapVoteMessage(createdRoomId, targetMap, v2));
  assert.equal((await c1.nextOf(m => m.type === "request:result" && m.requestId === v1)).payload.status, "accepted");
  assert.equal((await c2.nextOf(m => m.type === "request:result" && m.requestId === v2)).payload.status, "accepted");

  // Match starts on the winning voted map with both players' chosen characters locked in
  const startMsg = await c1.nextOf(m => m.type === "game:start");
  assert.equal(startMsg.payload.map.settingId, targetMap);
  const startedPlayers = Object.values(startMsg.payload.state.players) as Array<{ nickname: string; characterId: string }>;
  assert.equal(startedPlayers.find(p => p.nickname === "Alice")?.characterId, "saul_goodman");
  assert.equal(startedPlayers.find(p => p.nickname === "Bob")?.characterId, "walter_white");
});

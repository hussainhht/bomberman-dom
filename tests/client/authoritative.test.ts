import assert from "node:assert/strict";
import test from "node:test";
import { createAuthoritativeReceiver } from "../../src/client/network/authoritative.js";
import type { AuthorityFrame } from "../../src/shared/protocol/authority.js";
import { authorityState, fixtureCodec, type FixtureState, type FixtureTransition } from "../fixtures/authority.js";

const roomId = "room_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const me = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const matchId = "match_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
test("full authority receiver validates context, recovers a gap, labels incomplete history, freezes final data and resets per room", () => {
  const delivered: { frame: AuthorityFrame<FixtureState, FixtureTransition>; complete: boolean }[] = [];
  const receiver = createAuthoritativeReceiver(fixtureCodec, (frame, complete) => delivered.push({ frame, complete }));
  const state = authorityState([{ id: me, nickname: "Hussain" }, { id: other, nickname: "Bader" }]);
  const start = { protocolVersion: 1, type: "game:start", roomId, matchId, seq: 0, tick: 0, matchTimeMs: 0,
    payload: { state, transitions: [], outcome: null, rulesVersion: "fixture-only", ...fixtureCodec.initial(state) } };
  const context = { roomId, playerId: me };
  receiver.receive(start, { roomId: "foreign", playerId: me }); assert.equal(delivered.length, 0);
  receiver.receive(start, context); receiver.receive(start, context); assert.equal(delivered.length, 1);
  const update = { ...start, type: "game:update", seq: 2, tick: 6, matchTimeMs: 100 };
  receiver.receive(update, context); assert.equal(delivered.at(-1)?.complete, false);
  state.players[me]!.lives = 1;
  assert.equal(delivered.at(-1)!.frame.payload.state.players[me]!.lives, 3);
  receiver.receive({ ...update, seq: 3, tick: 2, matchTimeMs: 20 }, context); assert.equal(delivered.length, 2);
  receiver.receive({ ...update, seq: 3, payload: { ...update.payload, state: { ...state, bombs: "invalid" } } }, context); assert.equal(delivered.length, 2);
  const end = { ...update, type: "game:end", seq: 3, tick: 18000, matchTimeMs: 300_000,
    payload: { state, transitions: [], outcome: { kind: "draw", winnerPlayerId: null, reason: "time_expired" } } };
  receiver.receive(end, context); assert.equal(delivered.length, 3);
  receiver.receive({ ...update, seq: 4, tick: 18001, matchTimeMs: 18001 * 1000 / 60 }, context); assert.equal(delivered.length, 3);
  receiver.reset(); receiver.receive(start, context); assert.equal(delivered.at(-1)!.complete, true);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { hostedRoom as fixture } from "../fixtures/hosted-room.js";

test("a new room has no mode until its host picks one, and everyone sees the choice", async t => {
  const f = await fixture(t);
  assert.equal(await f.host.mode(), null);
  const guest = await f.join("Guest");
  assert.equal(await guest.mode(), null);
  assert.equal((await f.setMode(f.host, "bad_blood")).status, "accepted");
  assert.equal(await f.host.mode(), "bad_blood");
  assert.equal(await guest.mode(), "bad_blood");
  assert.equal(await (await f.join("Late")).mode(), "bad_blood", "a late joiner gets the current mode");
});

test("guests, outsiders and unknown modes are refused and change nothing", async t => {
  const f = await fixture(t);
  const guest = await f.join("Guest");
  assert.equal((await f.setMode(guest, "bad_blood")).status, "rejected");
  assert.equal((await f.setMode(await f.connect(), "bad_blood")).status, "rejected");
  assert.equal((await f.setMode(f.host, "sudden_death")).status, "rejected");
  assert.equal(await f.host.mode(), null);
});

test("rooms do not share a mode", async t => {
  const f = await fixture(t);
  const other = await f.connect();
  await other.request("player:join", { mode: "create_lobby", nickname: "Other" });
  await f.setMode(f.host, "bad_blood");
  assert.equal(await other.mode(), null);
});

test("the next host takes over the choice when the host leaves first", async t => {
  const f = await fixture(t);
  const guest = await f.join("Guest");
  await f.host.request("player:leave", {});
  assert.equal((await f.setMode(guest, "classic")).status, "accepted");
  assert.equal(await guest.mode(), "classic");
});

test("an unanswered choice becomes Classic at the countdown, where the mode locks", async t => {
  // No lobby wait: the second player starts the countdown at once.
  const f = await fixture(t, { lobbyWaitMs: 0 });
  const guest = await f.join("Guest");
  assert.equal(await guest.mode(), "classic");
  assert.equal(f.server.getRooms().get(f.roomId)!.phase, "countdown");
  assert.equal((await f.setMode(f.host, "bad_blood")).status, "rejected");
  assert.equal(await guest.mode(), "classic");
});

for (const gameMode of ["classic", "bad_blood"] as const) {
  test(`${gameMode} reaches the match, survives the rematch, and stays locked while playing`, async t => {
    const f = await fixture(t, { lobbyWaitMs: 0, countdownDurationMs: 200 });
    await f.setMode(f.host, gameMode);
    const guest = await f.join("Guest");
    const start = await guest.find(frame => frame.type === "game:start");
    assert.equal(start.payload.gameMode ?? "classic", gameMode);
    const context = { roomId: f.roomId, matchId: start.matchId };
    assert.equal((await f.setMode(f.host, "classic")).status, "rejected");

    const ability = f.host.request("player:ability", {}, context);
    await f.host.flush();
    f.advance(17);
    assert.equal((await ability).code, gameMode === "classic" ? "ABILITIES_DISABLED" : "ABILITY_NOT_READY");

    const loser = f.server.getRooms().get(f.roomId)!.match!.players;
    Object.assign(Object.values(loser)[1]!, { lives: 0, eliminated: true });
    f.advance(34);
    const end = await f.host.find(frame => frame.type === "game:end");
    assert.equal(end.payload.state.outcome.standings.length, 2);
    assert.equal(f.host.frames.filter(frame => frame.type === "game:end").length, 1, "the result is published once");
    const again = await f.host.request("player:join", { mode: "rematch", nickname: "Host" });
    assert.equal(again.status, "accepted", JSON.stringify(again));
    assert.equal(await f.host.mode(), gameMode, "no second choice after a match");
  });
}

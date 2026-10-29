import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "Rel3c";
import { createChatState, createNicknameScreen } from "../../src/client/screens/nickname.js";

test("nickname actions retain drafts/feedback as plain state and perform no sends", t => {
  const sends: string[] = [];
  const app = createApp(createNicknameScreen(nickname => {
    sends.push(nickname);
    return { ok: true };
  }));
  t.after(() => app.dispose());
  app.actions.editNickname("   \t   ");
  app.actions.showFeedback("Enter a nickname before joining.");
  assert.deepEqual(app.state, {
    nicknameDraft: "   \t   ", codeDraft: "", room: null, localPlayerId: null, feedback: "Enter a nickname before joining.",
    countdownSeconds: null, sceneTimeMs: null, roomAvailable: false, copyStatus: "idle", chat: createChatState(), match: null,
  });
  app.actions.editNickname("بدر");
  assert.deepEqual(JSON.parse(JSON.stringify(app.state)), {
    nicknameDraft: "بدر", codeDraft: "", room: null, localPlayerId: null, feedback: "", countdownSeconds: null, sceneTimeMs: null, roomAvailable: false, copyStatus: "idle", chat: createChatState(), match: null,
  });
  assert.equal(sends.length, 0);
});

test("nickname actions reject native event payloads without changing state", t => {
  const app = createApp(createNicknameScreen(() => ({ ok: true })));
  t.after(() => app.dispose());
  assert.throws(() => app.actions.editNickname(new Event("input") as unknown as string));
  assert.deepEqual(app.state, {
    nicknameDraft: "", codeDraft: "", room: null, localPlayerId: null, feedback: "", countdownSeconds: null, sceneTimeMs: null, roomAvailable: false, copyStatus: "idle", chat: createChatState(), match: null,
  });
});

test("entry drafts survive server rejection and lobby/connection transitions without side effects", t => {
  let sends = 0;
  const app = createApp(createNicknameScreen(() => { sends++; return { ok: true }; }));
  t.after(() => app.dispose());
  app.actions.editNickname("Bader"); app.actions.editCode(" kqmptr ");
  app.actions.showFeedback("Room is full");
  assert.equal(app.state.nicknameDraft, "Bader"); assert.equal(app.state.codeDraft, " kqmptr ");
  app.actions.showRoom({ id: "room_22222222-2222-4222-8222-222222222222", code: "KQMPTR", mapId: "super_meth_lab" as const, mapSize: 15, visibility: "private",
    phase: "waiting", hostPlayerId: "11111111-1111-4111-8111-111111111111", deadlineMs: null,
    players: [{ id: "11111111-1111-4111-8111-111111111111", nickname: "Bader" }] });
  assert.equal(app.state.room?.code, "KQMPTR"); assert.equal(app.state.room?.visibility, "private");
  app.actions.exitRoom("Connection closed");
  assert.equal(app.state.room, null); assert.equal(app.state.nicknameDraft, "Bader");
  assert.equal(app.state.codeDraft, " kqmptr "); assert.equal(sends, 0);
});

// Each player keeps one server-assigned ID for the whole stay; nicknames are display text.
const roomId = "room_22222222-2222-4222-8222-222222222222";
const ids: Record<string, string> = {
  Bader: "11111111-1111-4111-8111-111111111111", Hussain: "33333333-3333-4333-8333-333333333333",
  Qasim: "44444444-4444-4444-8444-444444444444", Walter: "55555555-5555-4555-8555-555555555555",
  Jesse: "66666666-6666-4666-8666-666666666666",
};
const publish = (names: string[], host: string | null) => ({
  id: roomId, code: "KQMPTR", mapId: "super_meth_lab" as const, mapSize: 15 as const, visibility: "public" as const, phase: "waiting" as const,
  hostPlayerId: host === null ? null : ids[host]!, deadlineMs: null,
  players: names.map(nickname => ({ id: ids[nickname]!, nickname })),
});

test("waiting roster follows each authoritative room update, including departures and Host transfer", t => {
  const app = createApp(createNicknameScreen(() => ({ ok: true })));
  t.after(() => app.dispose());
  app.actions.showRoom(publish(["Bader"], "Bader"));
  assert.deepEqual(app.state.room?.players, [{ id: ids.Bader, nickname: "Bader" }]);
  assert.equal(app.state.room?.hostPlayerId, ids.Bader);
  app.actions.showRoom(publish(["Bader", "Hussain", "Qasim"], "Bader"));
  assert.deepEqual(app.state.room?.players.map(player => player.nickname), ["Bader", "Hussain", "Qasim"]);
  assert.equal(app.state.room?.hostPlayerId, ids.Bader);
  // The Host leaves: the next update replaces the roster and moves the Host role.
  app.actions.showRoom(publish(["Hussain", "Qasim"], "Hussain"));
  assert.deepEqual(app.state.room?.players, [
    { id: ids.Hussain, nickname: "Hussain" }, { id: ids.Qasim, nickname: "Qasim" },
  ]);
  assert.equal(app.state.room?.hostPlayerId, ids.Hussain);
  assert.deepEqual(JSON.parse(JSON.stringify(app.state.room)), app.state.room);
});

test("a fifth waiting member is never accepted into state and keeps the last valid roster", t => {
  const app = createApp(createNicknameScreen(() => ({ ok: true })));
  t.after(() => app.dispose());
  app.actions.showRoom(publish(["Bader", "Hussain", "Qasim", "Walter"], "Bader"));
  assert.equal(app.state.room?.players.length, 4);
  assert.throws(() => app.actions.showRoom(publish(["Bader", "Hussain", "Qasim", "Walter", "Jesse"], "Bader")));
  assert.deepEqual(app.state.room?.players.map(player => player.nickname), ["Bader", "Hussain", "Qasim", "Walter"]);
});

test("Host identity and settings change only through validated authoritative updates, with session identity cleared on exit", t => {
  const app = createApp(createNicknameScreen(() => ({ ok: true })));
  t.after(() => app.dispose());
  app.actions.identifyPlayer(ids.Hussain!);
  app.actions.showRoom(publish(["Bader", "Hussain", "Qasim"], "Bader"));
  assert.equal(app.state.localPlayerId, ids.Hussain);
  assert.equal(app.state.room?.hostPlayerId === app.state.localPlayerId, false);
  app.actions.showRoom({ ...publish(["Hussain", "Qasim"], "Hussain"), mapId: "desert_rv", visibility: "private" });
  assert.equal(app.state.room?.hostPlayerId, app.state.localPlayerId);
  assert.equal(app.state.room?.mapId, "desert_rv"); assert.equal(app.state.room?.visibility, "private");
  assert.equal(app.state.room?.mapSize, 15);
  app.actions.showRoom({ ...publish(["Hussain", "Qasim"], "Hussain"), mapSize: 11 });
  assert.equal(app.state.room?.mapSize, 11);
  assert.throws(() => app.actions.showRoom({ ...publish(["Hussain", "Qasim"], "Hussain"), mapSize: 12 as unknown as 11 }));
  const before = JSON.parse(JSON.stringify(app.state));
  assert.throws(() => app.actions.showRoom({ ...publish(["Hussain", "Qasim"], "Hussain"), mapId: "random" as "desert_rv" }));
  assert.deepEqual(app.state, before);
  app.actions.exitRoom("Left"); assert.equal(app.state.localPlayerId, null); assert.equal(app.state.room, null);
});

import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "Rel3c";
import { createNicknameScreen } from "../../src/client/screens/nickname.js";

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
    nicknameDraft: "   \t   ", codeDraft: "", room: null, feedback: "Enter a nickname before joining.",
  });
  app.actions.editNickname("بدر");
  assert.deepEqual(JSON.parse(JSON.stringify(app.state)), { nicknameDraft: "بدر", codeDraft: "", room: null, feedback: "" });
  assert.equal(sends.length, 0);
});

test("nickname actions reject native event payloads without changing state", t => {
  const app = createApp(createNicknameScreen(() => ({ ok: true })));
  t.after(() => app.dispose());
  assert.throws(() => app.actions.editNickname(new Event("input") as unknown as string));
  assert.deepEqual(app.state, { nicknameDraft: "", codeDraft: "", room: null, feedback: "" });
});

test("entry drafts survive server rejection and lobby/connection transitions without side effects", t => {
  let sends = 0;
  const app = createApp(createNicknameScreen(() => { sends++; return { ok: true }; }));
  t.after(() => app.dispose());
  app.actions.editNickname("Bader"); app.actions.editCode(" kqmptr ");
  app.actions.showFeedback("Room is full");
  assert.equal(app.state.nicknameDraft, "Bader"); assert.equal(app.state.codeDraft, " kqmptr ");
  app.actions.showRoom({ id: "room_22222222-2222-4222-8222-222222222222", code: "KQMPTR", visibility: "private",
    phase: "waiting", hostPlayerId: "11111111-1111-4111-8111-111111111111", deadlineMs: null,
    players: [{ id: "11111111-1111-4111-8111-111111111111", nickname: "Bader" }] });
  assert.equal(app.state.room?.code, "KQMPTR"); assert.equal(app.state.room?.visibility, "private");
  app.actions.exitRoom("Connection closed");
  assert.equal(app.state.room, null); assert.equal(app.state.nicknameDraft, "Bader");
  assert.equal(app.state.codeDraft, " kqmptr "); assert.equal(sends, 0);
});

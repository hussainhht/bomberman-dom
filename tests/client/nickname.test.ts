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
    nicknameDraft: "   \t   ", feedback: "Enter a nickname before joining.",
  });
  app.actions.editNickname("بدر");
  assert.deepEqual(JSON.parse(JSON.stringify(app.state)), { nicknameDraft: "بدر", feedback: "" });
  assert.equal(sends.length, 0);
});

test("nickname actions reject native event payloads without changing state", t => {
  const app = createApp(createNicknameScreen(() => ({ ok: true })));
  t.after(() => app.dispose());
  assert.throws(() => app.actions.editNickname(new Event("input") as unknown as string));
  assert.deepEqual(app.state, { nicknameDraft: "", feedback: "" });
});

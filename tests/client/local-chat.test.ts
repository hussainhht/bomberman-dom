import assert from "node:assert/strict";
import test from "node:test";
import { crewReply } from "../../src/client/local/chat.js";
import { createLocalLobby } from "../../src/client/local/lobby.js";
import { createMatch } from "../../src/game/match.js";
import { validateChatText } from "../../src/shared/chat.js";

const bots = [
  { id: "a", nickname: "Jesse", characterId: "jesse_s1" },
  { id: "b", nickname: "Hank", characterId: "hank" },
  { id: "c", nickname: "Gus", characterId: "gus_fring" },
];
const roster = [{ id: "me", nickname: "Bader", characterId: "walter_white" }, ...bots];

test("crew replies respect Arabic names, language and the selected map", () => {
  const scene = { lobby: createLocalLobby(roster, 0).positions };
  const reply = crewReply("السّلام عليكم يا هانك", bots, 0, scene, "desert_rv");
  assert.equal(reply?.speaker.id, "b");
  assert.match(reply!.text, /وعليكم/);
  assert.match(crewReply("Gus, which map?", bots, 1, scene, "desert_rv")!.text, /Desert/);
  assert.equal(crewReply("جيسي وينك؟", bots, 2, scene, "desert_rv")?.speaker.id, "a");
});

test("answers use live match state and rotate speakers for unaddressed messages", () => {
  const match = createMatch({ matchId: "local", roster });
  const ask = (text: string, turn = 0) => crewReply(text, bots, turn, { match }, "super_meth_lab")!;
  match.players.c!.lives = 2;
  assert.equal(ask("Gus, lives?").text, "2 lives left!");
  match.players.c!.eliminated = true;
  assert.match(ask("Gus where are you?").text, /Spectating/);
  assert.deepEqual([0, 1, 2].map(turn => ask("hello", turn).speaker.id), ["a", "b", "c"]);
  assert.ok(validateChatText(ask("كم قلب عندك يا هانك؟").text).ok);
});

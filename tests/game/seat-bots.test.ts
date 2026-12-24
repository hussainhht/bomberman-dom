import assert from "node:assert/strict";
import test from "node:test";
import { isBotCount, seatBots, type Seat } from "../../src/shared/bots.js";

const person = (id: string, characterId: string, nickname = id): Seat => ({ id, characterId, nickname });
let made = 0;
const newId = () => `bot-${++made}`;

test("bots fill only the seats people leave empty", () => {
  const people = [person("a", "walter_white"), person("b", "jesse_s1")];
  assert.equal(seatBots(people, [], 2, newId).length, 2);
  assert.equal(seatBots(people, [], 3, newId).length, 2, "two seats are left");
  assert.equal(seatBots([...people, person("c", "hank"), person("d", "mike")], [], 3, newId).length, 0);
  assert.deepEqual(seatBots(people, seatBots(people, [], 2, newId), 0, newId), []);
});

test("every seat has its own character and name, whatever people choose", () => {
  const ids = ["walter_white", "jesse_s1", "mike", "hank", "gus_fring", "saul_goodman", "tuco", "skyler_white"];
  for (const first of ids) for (const second of ids.filter(id => id !== first)) {
    let bots: Seat[] = [];
    for (const people of [[person("a", "saul_goodman")], [person("a", first)], [person("a", first), person("b", second)], [person("b", second)]]) {
      bots = seatBots(people, bots, 3, newId);
      const seats = [...people, ...bots];
      assert.equal(seats.length, Math.min(4, people.length + 3));
      for (const field of ["id", "characterId", "nickname"] as const) {
        assert.equal(new Set(seats.map(seat => seat[field])).size, seats.length, `${field}: ${JSON.stringify(seats)}`);
      }
    }
  }
});

test("bots keep their identity, and give way on names and characters", () => {
  const before = seatBots([person("a", "walter_white")], [], 2, newId);
  assert.deepEqual(before.map(bot => bot.nickname), ["Saul CPU", "Jesse CPU"]);
  assert.deepEqual(seatBots([person("a", "walter_white"), person("b", "hank")], before, 2, newId), before);
  const after = seatBots([person("a", "saul_goodman"), person("b", "hank", "jesse cpu")], before, 2, newId);
  assert.equal(after[0]!.id, before[0]!.id);
  assert.notEqual(after[0]!.characterId, "saul_goodman");
  assert.deepEqual(after[1], { ...before[1]!, nickname: "Jesse CPU 2" });
});

test("bot counts from the network are 0 to 3 whole numbers", () => {
  for (const good of [0, 1, 2, 3]) assert.equal(isBotCount(good), true);
  for (const bad of [-1, 4, 1.5, "2", null, undefined, NaN, [2]]) assert.equal(isBotCount(bad), false);
});

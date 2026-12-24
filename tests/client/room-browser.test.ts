import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import type { RoomListing } from "../../src/shared/protocol/rooms.js";

// Vite loads CSS; Node tests stub stylesheets out.
registerHooks({
  load: (url, context, next) =>
    url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context),
});

const { roomRowAction, visibleRooms } = await import("../../src/client/screens/room-browser.js");

const room = (overrides: Partial<RoomListing> & { roomId: string }): RoomListing => ({
  hostNickname: "Host",
  visibility: "public",
  gameMode: "classic",
  people: 1,
  bots: 0,
  maxPlayers: 4,
  phase: "waiting",
  ...overrides,
});

test("visibleRooms orders joinable public, joinable private, then in-match or full stably", () => {
  const input: RoomListing[] = [
    room({ roomId: "room_full_pub", hostNickname: "FullPub", visibility: "public", people: 4, maxPlayers: 4 }),
    room({ roomId: "room_playing", hostNickname: "InMatch", visibility: "public", phase: "playing", people: 2 }),
    room({ roomId: "room_priv_1", hostNickname: "PrivOne", visibility: "private", people: 1 }),
    room({ roomId: "room_pub_1", hostNickname: "PubOne", visibility: "public", phase: "countdown", people: 2, bots: 2 }),
    room({ roomId: "room_priv_full", hostNickname: "PrivFull", visibility: "private", people: 4, maxPlayers: 4 }),
    room({ roomId: "room_priv_2", hostNickname: "PrivTwo", visibility: "private", phase: "countdown", people: 3 }),
    room({ roomId: "room_pub_2", hostNickname: "PubTwo", visibility: "public", people: 1, bots: 3 }),
  ];

  const snapshot = input.map(item => item.roomId);
  const result = visibleRooms(input, "");

  assert.deepEqual(
    result.map(item => item.roomId),
    [
      "room_pub_1",
      "room_pub_2",
      "room_priv_1",
      "room_priv_2",
      "room_full_pub",
      "room_playing",
      "room_priv_full",
    ],
  );
  // Original array order stays untouched.
  assert.deepEqual(input.map(item => item.roomId), snapshot);
});

test("visibleRooms filters by host name case-insensitively with trimming and Arabic names", () => {
  const rooms: RoomListing[] = [
    room({ roomId: "room_1", hostNickname: "Heisenberg", gameMode: "bad_blood" }),
    room({ roomId: "room_2", hostNickname: "بدر القائد", gameMode: "classic" }),
    room({ roomId: "room_3", hostNickname: "Pinkman", gameMode: null }),
  ];

  assert.deepEqual(visibleRooms(rooms, "  HEISEN  ").map(r => r.roomId), ["room_1"]);
  assert.deepEqual(visibleRooms(rooms, "  بدر ").map(r => r.roomId), ["room_2"]);
  assert.deepEqual(visibleRooms(rooms, "nobody"), []);
});

test("visibleRooms filters by mode name and keeps abilities searches distinct from Classic", () => {
  const rooms: RoomListing[] = [
    room({ roomId: "room_classic", hostNickname: "Alpha", gameMode: "classic" }),
    room({ roomId: "room_bad_blood", hostNickname: "Beta", gameMode: "bad_blood" }),
    room({ roomId: "room_pending", hostNickname: "Gamma", gameMode: null }),
  ];

  assert.deepEqual(visibleRooms(rooms, "classic").map(r => r.roomId), ["room_classic"]);
  assert.deepEqual(visibleRooms(rooms, "BAD BLOOD").map(r => r.roomId), ["room_bad_blood"]);
  assert.deepEqual(visibleRooms(rooms, "abilities").map(r => r.roomId), ["room_bad_blood"]);
  assert.deepEqual(visibleRooms(rooms, "no abilities").map(r => r.roomId), ["room_classic"]);
  assert.deepEqual(visibleRooms(rooms, "choosing").map(r => r.roomId), ["room_pending"]);
});

test("roomRowAction treats bots as replaceable seats and handles asking, playing, and full states", () => {
  const withBots = room({ roomId: "room_bots", visibility: "public", people: 2, bots: 2, maxPlayers: 4 });
  const fullPeople = room({ roomId: "room_full", visibility: "public", people: 4, bots: 0, maxPlayers: 4 });
  const priv = room({ roomId: "room_priv", visibility: "private", people: 1, bots: 3, maxPlayers: 4 });
  const playing = room({ roomId: "room_live", visibility: "public", people: 2, bots: 0, phase: "playing" });

  assert.equal(roomRowAction(withBots, null), "join");
  assert.equal(roomRowAction(fullPeople, null), "full");
  assert.equal(roomRowAction(priv, null), "ask");
  assert.equal(roomRowAction(priv, "room_priv"), "asking");
  assert.equal(roomRowAction(playing, null), "playing");
});

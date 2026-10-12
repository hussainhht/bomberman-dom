import assert from "node:assert/strict";
import test from "node:test";
import { createRequestSender } from "../../src/client/network/requests.js";
import { createPlayerJoinMessage } from "../../src/shared/protocol/join.js";

function fixture(readyState: number = WebSocket.OPEN) {
  const messages: string[] = [];
  const transport = { readyState, send: (message: string) => { messages.push(message); } };
  return { messages, transport, sender: createRequestSender(transport) };
}

test("valid joins send once per call on the supplied transport with connection-scoped IDs", () => {
  const { messages, sender } = fixture();
  assert.deepEqual(sender.join("Bader"), { ok: true });
  assert.equal(messages.length, 1);
  assert.deepEqual(JSON.parse(messages[0] ?? ""), {
    protocolVersion: 1, type: "player:join", requestId: "req_1", payload: { nickname: "Bader" },
  });
  sender.join("  Hussain  ");
  sender.join("بدر");
  assert.deepEqual(messages.map(message => JSON.parse(message)), [
    createPlayerJoinMessage("Bader", "req_1"),
    createPlayerJoinMessage("  Hussain  ", "req_2"),
    createPlayerJoinMessage("بدر", "req_3"),
  ]);
  const fresh = fixture();
  fresh.sender.join("Qasim");
  assert.equal(JSON.parse(fresh.messages[0] ?? "").requestId, "req_1");
});

test("blank drafts never send or consume a request ID", () => {
  const { messages, sender } = fixture();
  for (const nickname of ["", " ", "     ", "\t", "   \t   "]) {
    assert.deepEqual(sender.join(nickname), { ok: false, reason: "empty_nickname" });
  }
  assert.equal(messages.length, 0);
  sender.join("Bader");
  assert.equal(JSON.parse(messages[0] ?? "").requestId, "req_1");
});

test("connecting, closing, and closed transports do not send or queue requests", () => {
  for (const state of [WebSocket.CONNECTING, WebSocket.CLOSING, WebSocket.CLOSED]) {
    const { messages, transport, sender } = fixture(state);
    assert.deepEqual(sender.join("Hussain"), { ok: false, reason: "not_connected" });
    transport.readyState = WebSocket.OPEN;
    assert.equal(messages.length, 0);
    sender.join("Hussain");
    assert.equal(JSON.parse(messages[0] ?? "").requestId, "req_1");
  }
});

test("a throwing send is reported without retrying or reusing its ID", () => {
  const { messages, transport, sender } = fixture();
  let attempts = 0;
  transport.send = () => { attempts++; throw new Error("closed during send"); };
  assert.deepEqual(sender.join("Hussain"), { ok: false, reason: "send_failed" });
  assert.equal(attempts, 1);
  transport.send = message => { messages.push(message); };
  sender.join("Hussain");
  assert.equal(JSON.parse(messages[0] ?? "").requestId, "req_2");
});

for (const bytes of [8191, 8192, 8193]) {
  test(`join send guard measures the complete UTF-8 message at ${bytes} bytes`, () => {
    const { messages, sender } = fixture();
    const overhead = Buffer.byteLength(JSON.stringify(createPlayerJoinMessage("", "req_1")));
    const remaining = bytes - overhead;
    const nickname = "ب".repeat(Math.floor(remaining / 2)) + "x".repeat(remaining % 2);
    assert.equal(Buffer.byteLength(JSON.stringify(createPlayerJoinMessage(nickname, "req_1"))), bytes);
    assert.deepEqual(sender.join(nickname), bytes <= 8192 ? { ok: true } : { ok: false, reason: "too_large" });
    assert.equal(messages.length, bytes <= 8192 ? 1 : 0);
    if (bytes > 8192) {
      sender.join("Bader");
      assert.equal(JSON.parse(messages[0] ?? "").requestId, "req_1");
    }
  });
}

test("JSON escaping counts toward the send cap without truncating the draft", () => {
  const { messages, sender } = fixture();
  const nickname = '"'.repeat(5000);
  assert.deepEqual(sender.join(nickname), { ok: false, reason: "too_large" });
  assert.equal(messages.length, 0);
  assert.equal(nickname.length, 5000);
});

test("all lobby entry paths share one socket request counter and normalize codes only", () => {
  const { sender, messages } = fixture();
  sender.join("  Bader  "); sender.createLobby("Qasim"); sender.joinByCode("Hussain", " kqmptr ");
  assert.deepEqual(messages.map(message => JSON.parse(message)), [
    createPlayerJoinMessage("  Bader  ", "req_1"),
    { protocolVersion: 1, type: "room:create", requestId: "req_2", payload: { nickname: "Qasim" } },
    { protocolVersion: 1, type: "room:join", requestId: "req_3", payload: { nickname: "Hussain", code: "KQMPTR" } },
  ]);
  for (const code of ["", "KQMITR", "KQMOTR", "ABC123", "KQM TR", "ABCDEFZ", "KQMPTR"]) {
    assert.deepEqual(sender.joinByCode("Bader", code), { ok: false, reason: "invalid_code" });
  }
  assert.equal(messages.length, 3);
  sender.createLobby("New"); assert.equal(JSON.parse(messages[3]!).requestId, "req_4");
});

test("new entry paths reuse nickname/connection/UTF-8 guards and never queue or retry", () => {
  const { sender, transport, messages } = fixture();
  assert.deepEqual(sender.createLobby("  "), { ok: false, reason: "empty_nickname" });
  assert.deepEqual(sender.joinByCode("  ", "KQMPTR"), { ok: false, reason: "empty_nickname" });
  transport.readyState = WebSocket.CLOSED;
  assert.deepEqual(sender.createLobby("Bader"), { ok: false, reason: "not_connected" });
  assert.deepEqual(sender.joinByCode("Bader", "KQMPTR"), { ok: false, reason: "not_connected" });
  transport.readyState = WebSocket.OPEN;
  assert.deepEqual(sender.createLobby("ب".repeat(5000)), { ok: false, reason: "too_large" });
  assert.deepEqual(sender.joinByCode("ب".repeat(5000), "KQMPTR"), { ok: false, reason: "too_large" });
  assert.equal(messages.length, 0);
  sender.joinByCode("Bader", "KQMPTR"); assert.equal(JSON.parse(messages[0]!).requestId, "req_1");
});

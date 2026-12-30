import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test, { type TestContext } from "node:test";
import WebSocket, { type RawData } from "ws";
import { createGameWebSocketServer } from "../../src/server/realtime/transport.js";

type Session = { offered: string; extensions: string; messages: number };

// This echo fixture checks transport only; it does not authorize game events.
async function fixture(t: TestContext) {
  const server = createServer((request, response) => {
    response.writeHead(404);
    response.end();
  });
  const transport = createGameWebSocketServer(server);
  const sessions: Session[] = [];
  const clients: WebSocket[] = [];
  transport.on("connection", (socket, request) => {
    const session: Session = {
      offered: request.headers["sec-websocket-extensions"] ?? "",
      extensions: socket.extensions,
      messages: 0,
    };
    sessions.push(session);
    socket.on("error", () => {}); // Oversize reception emits an error before close.
    socket.on("message", (data, binary) => {
      session.messages += 1;
      socket.send(data, { binary });
    });
  });
  t.after(async () => {
    for (const client of clients) client.terminate();
    for (const socket of transport.clients) socket.terminate();
    await new Promise<void>(resolve => transport.close(() => resolve()));
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const url = `ws://127.0.0.1:${address.port}`;
  return {
    async connect(compression = true, path = "/ws") {
      const client = new WebSocket(url + path, { perMessageDeflate: compression });
      clients.push(client);
      await once(client, "open");
      const session = sessions.at(-1);
      assert.ok(session);
      return { client, session };
    },
  };
}

function messageWithBytes(bytes: number) {
  const packet = { protocolVersion: 1, type: "test:probe", payload: { text: "مرحبا 🔬" } };
  packet.payload.text += "x".repeat(bytes - Buffer.byteLength(JSON.stringify(packet)));
  const message = JSON.stringify(packet);
  assert.equal(Buffer.byteLength(message), bytes);
  return message;
}

function send(client: WebSocket, message: string, fragmented: boolean) {
  if (!fragmented) {
    client.send(message);
    return;
  }
  const bytes = Buffer.from(message);
  client.send(bytes.subarray(0, 4096), { binary: false, fin: false });
  client.send(bytes.subarray(4096), { binary: false, fin: true });
}

async function roundTrip(client: WebSocket, message: string, fragmented = false) {
  const received = once(client, "message");
  send(client, message, fragmented);
  const [data, binary] = (await received) as [RawData, boolean];
  assert.equal(binary, false);
  assert.equal(data.toString(), message);
}

for (const offered of [false, true]) {
  test(`uncompressed text works when the client offers compression: ${offered}`, { timeout: 3000 }, async t => {
    const { connect } = await fixture(t);
    const { client, session } = await connect(offered);
    assert.equal(client.extensions, "");
    assert.equal(session.extensions, "");
    if (offered) assert.match(session.offered, /permessage-deflate/);
    await roundTrip(client, messageWithBytes(128));
  });
}

for (const bytes of [8191, 8192]) {
  for (const fragmented of [false, true]) {
    test(`accepts ${bytes} UTF-8 bytes, fragmented: ${fragmented}`, { timeout: 3000 }, async t => {
      const { connect } = await fixture(t);
      const { client, session } = await connect();
      await roundTrip(client, messageWithBytes(bytes), fragmented);
      assert.equal(session.messages, 1);
    });
  }
}

for (const fragmented of [false, true]) {
  test(`8193 bytes close only the oversized connection before delivery, fragmented: ${fragmented}`, { timeout: 3000 }, async t => {
    const { connect } = await fixture(t);
    const peer = await connect();
    const oversized = await connect();
    const closed = once(oversized.client, "close");
    send(oversized.client, messageWithBytes(8193), fragmented);
    const [code] = await closed;
    assert.equal(code, 1009);
    assert.equal(oversized.session.messages, 0);
    await roundTrip(peer.client, messageWithBytes(128));
    assert.equal(peer.session.messages, 1);
  });
}

test("rejects WebSocket upgrades outside /ws", { timeout: 3000 }, async t => {
  const { connect } = await fixture(t);
  await assert.rejects(connect(true, "/other"), /Unexpected server response: 400/);
});

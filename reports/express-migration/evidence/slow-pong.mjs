// Answers heartbeat pings late, to show that one test depends on their timing. From a checkout:
//   PONG_DELAY=150 node --import tsx --import file:///<full path of this file> \
//     --test-name-pattern="two people and two bots play a whole" tests/server/hybrid-room.test.ts
import { createRequire } from "node:module";
const WebSocket = createRequire(process.cwd() + "/package.json")("ws");
const delay = Number(process.env.PONG_DELAY);
const pong = WebSocket.prototype.pong, terminate = WebSocket.prototype.terminate;
if (delay) WebSocket.prototype.pong = function (...a) { setTimeout(() => { if (this.readyState === 1) pong.apply(this, a); }, delay); };
WebSocket.prototype.terminate = function () {
  if (/heartbeat/.test(new Error().stack)) console.error("HEARTBEAT EXPIRED");
  return terminate.call(this);
};

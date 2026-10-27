import crypto from "node:crypto";
import { ROOM_CODE_ALPHABET } from "../shared/room-code.js";

// Session orchestration randomness; never used by deterministic match rules.
export function generateRoomCode(): string {
  return Array.from(
    { length: 6 },
    () => ROOM_CODE_ALPHABET[crypto.randomInt(ROOM_CODE_ALPHABET.length)],
  ).join("");
}

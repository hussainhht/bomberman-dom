import { isCharacterId, type CharacterId } from "../constants.js";
import {
  isCounterId,
  isRoomId,
  PROTOCOL_VERSION,
  type CommonMessage,
} from "./common.js";

export type CharacterSelectMessage = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "room:select-character";
  requestId: string;
  roomId: string;
  payload: { characterId: CharacterId };
};

export function isCharacterSelectMessage(
  message: CommonMessage,
): message is CharacterSelectMessage {
  // Identity always comes from the authenticated socket, never client payload.
  const forbidden = ["playerId", "hostPlayerId", "nickname", "host", "isHost"];
  return (
    message.type === "room:select-character" &&
    isCounterId(message.requestId, "req") &&
    isRoomId(message.roomId) &&
    !forbidden.some(
      (key) => Object.hasOwn(message, key) || Object.hasOwn(message.payload, key),
    ) &&
    isCharacterId(message.payload.characterId)
  );
}

export function createCharacterSelectMessage(
  roomId: string,
  characterId: CharacterId,
  requestId: string,
): CharacterSelectMessage {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "room:select-character",
    requestId,
    roomId,
    payload: { characterId },
  };
}

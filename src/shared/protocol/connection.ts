import { isPlayerId, PROTOCOL_VERSION, type CommonMessage } from "./common.js";

// Server -> this accepted connection only; this does not admit a room player.
export type PlayerConnectedMessage = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "player:connected";
  payload: { playerId: string };
};

export function createPlayerConnectedMessage(
  playerId: string,
): PlayerConnectedMessage {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "player:connected",
    payload: { playerId },
  };
}

// Call only after common-envelope preflight. Additive fields grant no authority.
export function isPlayerConnectedMessage(
  message: CommonMessage,
): message is PlayerConnectedMessage {
  return (
    message.type === "player:connected" && isPlayerId(message.payload.playerId)
  );
}

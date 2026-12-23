import { isMapId, type MapId } from "../constants.js";
import {
  isCounterId,
  isRoomId,
  PROTOCOL_VERSION,
  type CommonMessage,
} from "./common.js";

export type MapVoteMessage = {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: "room:vote-map";
  requestId: string;
  roomId: string;
  payload: { mapId: MapId };
};

export function isMapVoteMessage(message: CommonMessage): message is MapVoteMessage {
  // Identity always comes from the authenticated socket, never client payload.
  const forbidden = ["playerId", "hostPlayerId", "nickname", "host", "isHost"];
  return (
    message.type === "room:vote-map" &&
    isCounterId(message.requestId, "req") &&
    isRoomId(message.roomId) &&
    !forbidden.some(
      (key) => Object.hasOwn(message, key) || Object.hasOwn(message.payload, key),
    ) &&
    isMapId(message.payload.mapId)
  );
}

export function createMapVoteMessage(
  roomId: string,
  mapId: MapId,
  requestId: string,
): MapVoteMessage {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "room:vote-map",
    requestId,
    roomId,
    payload: { mapId },
  };
}

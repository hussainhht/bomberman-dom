import { createApp } from "Rel3c";
import {
  connect,
  disconnect,
  getServerTimeMs,
  sendJoin,
  sendCreateLobby,
  sendJoinByCode,
  subscribeConnectionClose,
  subscribeRoomMessages,
} from "./network/connection.js";
import { createNicknameScreen } from "./screens/nickname.js";
import { isLobbyRoomUpdateMessage } from "../shared/protocol/room.js";
import "./styles.css";

export const app = createApp(createNicknameScreen(sendJoin, {
  createLobby: sendCreateLobby, joinByCode: sendJoinByCode, leave: disconnect, connect,
  serverTimeMs: getServerTimeMs,
}));
app.mount();
const unsubscribe = subscribeRoomMessages((message) => {
  if (message.type === "system:error")
    app.actions.showFeedback(message.payload.message);
  if (message.type === "player:joined")
    app.actions.showFeedback("Joined room successfully.");
  if (message.type === "room:update" && isLobbyRoomUpdateMessage(message))
    app.actions.showRoom({ id: message.roomId, ...message.payload });
});
const unsubscribeClose = subscribeConnectionClose(() => {
  app.actions.exitRoom("Connection closed. Your inputs have been kept. Use Connect to join again.");
});
connect();

if (import.meta.hot) {
  import.meta.hot.accept();
  import.meta.hot.dispose(() => {
    unsubscribe();
    unsubscribeClose();
    app.dispose();
    disconnect();
  });
}

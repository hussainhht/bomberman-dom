import { createApp } from "Rel3c";
import {
  connect,
  disconnect,
  getServerTimeMs,
  sendJoin,
  sendCreateLobby,
  sendJoinByCode,
  sendMapChoice,
  sendVisibility,
  sendChat,
  subscribeConnectionClose,
  subscribeRoomMessages,
} from "./network/connection.js";
import { createNicknameScreen } from "./screens/nickname.js";
import { isLobbyRoomUpdateMessage } from "../shared/protocol/room.js";
import { isChatResult } from "../shared/protocol/chat.js";
import "./styles.css";

export const app = createApp(createNicknameScreen(sendJoin, {
  createLobby: sendCreateLobby, joinByCode: sendJoinByCode, leave: disconnect, connect,
  serverTimeMs: getServerTimeMs,
  setMap: sendMapChoice, setVisibility: sendVisibility,
  sendChat,
}));
app.mount();
const unsubscribe = subscribeRoomMessages((message) => {
  if (message.type === "system:error") {
    app.actions.showFeedback(message.payload.message);
    if (message.requestId) app.actions.rejectChatProtocol({ requestId: message.requestId, message: message.payload.message });
  }
  if (message.type === "request:result") {
    if (app.state.chat.pending?.requestId === message.requestId && isChatResult(message)) app.actions.settleChat(message);
    else app.actions.showFeedback(message.payload.status === "rejected" ? message.payload.message : "Lobby option accepted.");
  }
  if (message.type === "chat:message") app.actions.receiveChat(message);
  if (message.type === "player:joined") {
    app.actions.identifyPlayer(message.payload.playerId);
    app.actions.loadChatHistory({ roomId: message.roomId, messages: message.payload.chatHistory ?? [] });
    app.actions.showFeedback("Joined room successfully.");
  }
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

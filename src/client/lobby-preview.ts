import { createApp } from "Rel3c";
import {
  connect,
  disconnect,
  getServerTimeMs,
  sendJoin,
  sendCreateLobby,
  sendJoinByCode,
  sendMapChoice,
  sendMapSize,
  sendVisibility,
  sendChat,
  sendMovement,
  sendLobbyMovement,
  subscribeConnectionClose,
  subscribeRoomMessages,
} from "./network/connection.js";
import { clearGameplayInput, registerGameplayInput } from "./gameplay/movement-input.js";
import { createNicknameScreen } from "./screens/nickname.js";
import { isLobbyRoomUpdateMessage } from "../shared/protocol/room.js";
import { isChatResult } from "../shared/protocol/chat.js";


export function createLobbyPreviewApp() {
  const app = createApp(createNicknameScreen(sendJoin, {
    development: import.meta.env.DEV,
    createLobby: sendCreateLobby, joinByCode: sendJoinByCode, leave: disconnect, connect,
    serverTimeMs: getServerTimeMs,
    setMap: sendMapChoice, setMapSize: sendMapSize, setVisibility: sendVisibility,
    sendChat,
    // Movement is owned by the match panel's scope; the socket stays in the session
    // module and these callbacks carry only a direction (or a reset request).
    sendMovement, registerGameplayInput, clearGameplayInput,
    sendLobbyMovement,
  }));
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
    if (message.type === "room:expired") { clearGameplayInput(); app.actions.expireRoom(message.roomId); }
    if (message.type === "game:start") app.actions.startMatch(message);
    if (message.type === "game:update") app.actions.updateMatch(message);
    if (message.type === "player:joined") {
      app.actions.identifyPlayer(message.payload.playerId);
      app.actions.loadChatHistory({ roomId: message.roomId, messages: message.payload.chatHistory ?? [] });
      app.actions.showFeedback("Joined room successfully.");
    }
    if (message.type === "room:update" && isLobbyRoomUpdateMessage(message))
      app.actions.showRoom({ id: message.roomId, ...message.payload });
  });
  const unsubscribeClose = subscribeConnectionClose(() => {
    clearGameplayInput();
    app.actions.loseConnection(app.state.room
      ? "Connection lost. Your inputs have been kept. Use Back to join, then Connect to join again."
      : "Connection failed. Your inputs have been kept. Use Connect to try again.");
  });
  connect();

  let disposed = false;
  return {
    mount: (host: HTMLElement) => app.mount(host),
    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe();
      unsubscribeClose();
      clearGameplayInput();
      disconnect();
      app.dispose();
    },
  };
}

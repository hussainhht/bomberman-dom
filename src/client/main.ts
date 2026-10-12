import { createApp } from "Rel3c";
import {
  connect,
  disconnect,
  sendJoin,
  subscribeRoomMessages,
} from "./network/connection.js";
import { createNicknameScreen } from "./screens/nickname.js";
import "./styles.css";

export const app = createApp(createNicknameScreen(sendJoin));
app.mount();
const unsubscribe = subscribeRoomMessages((message) => {
  if (message.type === "system:error")
    app.actions.showFeedback(message.payload.message);
  if (message.type === "player:joined")
    app.actions.showFeedback("Joined room successfully.");
});
connect();

if (import.meta.hot) {
  import.meta.hot.accept();
  import.meta.hot.dispose(() => {
    unsubscribe();
    app.dispose();
    disconnect();
  });
}

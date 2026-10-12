import { createApp } from "Rel3c";
import { connect, disconnect, sendJoin } from "./network/connection.js";
import { createNicknameScreen } from "./screens/nickname.js";
import "./styles.css";

export const app = createApp(createNicknameScreen(sendJoin));
app.mount();
connect();

if (import.meta.hot) {
  import.meta.hot.accept();
  import.meta.hot.dispose(() => {
    app.dispose();
    disconnect();
  });
}

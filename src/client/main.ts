import { createArenaFixtureApp } from "./arena/app.js";
import "./arena/arena.css";

const host = document.getElementById("app");
if (!host) throw new Error("Missing application host");

export const app = createArenaFixtureApp(host);
app.mount(host);

if (import.meta.hot) {
  import.meta.hot.accept();
  import.meta.hot.dispose(() => app.dispose());
}

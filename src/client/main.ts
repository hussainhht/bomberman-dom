import { createArenaFixtureApp } from "./arena/app.js";
import "./arena/arena.css";
import { readArtReview } from "./arena/art-review.js";

const host = document.getElementById("app");
if (!host) throw new Error("Missing application host");

export const app = createArenaFixtureApp(host, {
  artReview: readArtReview(window.location.search),
  typographySample: new URLSearchParams(window.location.search).get("typography") === "sample",
});
app.mount(host);

if (import.meta.hot) {
  import.meta.hot.accept();
  import.meta.hot.dispose(() => app.dispose());
}

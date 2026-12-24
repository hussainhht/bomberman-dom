import { createClientApp } from "./app.js";
import { createArenaFixtureApp } from "./arena/app.js";
import "./arena/arena.css";
import "./arena/map-pieces.css";
import "./arena/original-maps.css";
import "./arena/effects.css";
import "./screens/screens.css";
import "./screens/arena-stage.css";
import "./screens/arena-events.css";
import { readArtReview } from "./arena/art-review.js";

const host = document.getElementById("app");
if (!host) throw new Error("Missing application host");

const url = new URL(window.location.href);
const params = url.searchParams;
if (params.has("client")) {
  params.delete("client");
  window.history.replaceState(window.history.state, "", url);
}

const artReview = readArtReview(url.search);
const isFixtureMode = params.get("fixture") === "arena"
  || artReview !== null
  || params.get("typography") === "sample";

export const app = isFixtureMode
  ? createArenaFixtureApp(host, {
      artReview,
      typographySample: params.get("typography") === "sample",
    })
  : createClientApp(host);

app.mount(host);

if (import.meta.hot) {
  import.meta.hot.accept();
  import.meta.hot.dispose(() => app.dispose());
}

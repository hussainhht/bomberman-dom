import { createClientApp } from "./app.js";
import { createArenaFixtureApp } from "./arena/app.js";
import "./arena/arena.css";
import "./screens/screens.css";
import { readArtReview } from "./arena/art-review.js";

const host = document.getElementById("app");
if (!host) throw new Error("Missing application host");

const search = typeof window !== "undefined" ? window.location.search : "";
const params = new URLSearchParams(search);
const isFixtureMode = params.get("fixture") === "arena"
  || readArtReview(search) !== null
  || params.get("typography") === "sample";

export const app = isFixtureMode
  ? createArenaFixtureApp(host, {
      artReview: readArtReview(search),
      typographySample: params.get("typography") === "sample",
    })
  : createClientApp(host);

app.mount(host);

if (import.meta.hot) {
  import.meta.hot.accept();
  import.meta.hot.dispose(() => app.dispose());
}

import { createApp, element, p } from "Rel3c";

export const app = createApp({
  view: () => element("main",
    element("h1", "Bombing Bad"),
    p("Game development in progress."),
  ),
});
app.mount(document.getElementById("app"));

if (import.meta.hot) {
  import.meta.hot.accept();
  import.meta.hot.dispose(() => app.dispose());
}

import { createApp } from "Rel3c";
import { fixtureSchema, initialFixtureState } from "./state.js";
import { createScreen } from "./screen.js";

export function createArenaFixtureApp(host: HTMLElement) {
  return createApp({
    initialState: initialFixtureState(),
    schema: fixtureSchema,
    view: context => {
      // Measure the actual unscaled host once per resize, never individual entities.
      // The observer and DOM reference stay outside serializable state/actions.
      const observer = new ResizeObserver(entries => {
        const entry = entries[0];
        if (entry) context.actions.resize({ width: entry.contentRect.width, height: entry.contentRect.height });
      });
      context.onDispose(() => observer.disconnect());
      context.schedule("frame", () => observer.observe(host));
      return createScreen({ context, commands: { toggleSample: () => context.actions.toggleSample() } });
    },
  });
}

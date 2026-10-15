import { createApp } from "Rel3c";
import { fixtureSchema, initialFixtureState } from "./state.js";
import { createScreen } from "./screen.js";
import { createInputFixture, type MockInputOptions } from "./input-fixture.js";

export function createArenaFixtureApp(host: HTMLElement, options: MockInputOptions = {}) {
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
      const input = createInputFixture(context, options);
      return createScreen({
        context, input,
        commands: {
          toggleSample: () => context.actions.toggleSample(),
          togglePlayers: () => context.actions.togglePlayers(),
        },
      });
    },
  });
}

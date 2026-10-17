import { createApp } from "Rel3c";
import { fixtureSchema, initialFixtureState } from "./state.js";
import { createScreen } from "./screen.js";
import { artFrame, type ArtReview } from "./art-review.js";
import { createInputFixture, type MockInputOptions } from "./input-fixture.js";
import type { AuthoritativeMatchConsumer } from "./match-consumer.js";

export function createArenaFixtureApp(
  host: HTMLElement,
  options: MockInputOptions & {
    artReview?: ArtReview | null;
    typographySample?: boolean;
    matchConsumer?: AuthoritativeMatchConsumer | undefined;
  } = {},
) {
  return createApp({
    initialState: initialFixtureState(options.artReview ?? null),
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

      // Synchronize authoritative entities if matchConsumer is active
      if (options.matchConsumer) {
        const consumer = options.matchConsumer;
        let live = true;
        let scheduled = 0;
        const syncTick = (now: number) => {
          if (!live) return;
          const entities = consumer.getSceneEntities(now);
          if (entities.length > 0) {
            context.actions.syncSceneEntities(entities);
          }
          scheduled = requestAnimationFrame(syncTick);
        };
        context.onDispose(() => {
          live = false;
          cancelAnimationFrame(scheduled);
        });
        scheduled = requestAnimationFrame(syncTick);
      }
      // One view-owned presentation clock, only for the opt-in walk review.
      // Rel3c frame-lane callbacks cannot dispatch. Native rAF supplies elapsed
      // display time outside transactions; synchronous actions store a frame only.
      if (context.state.artReview?.pose === "walk") {
        const start = performance.now();
        let live = true;
        let scheduled = 0;
        const tick = (now: number) => {
          if (!live) return;
          const frame = artFrame(now - start, context.state.artReview!.version);
          if (context.state.artReview?.frame !== frame) context.actions.artFrame(frame);
          scheduled = requestAnimationFrame(tick);
        };
        context.onDispose(() => { live = false; cancelAnimationFrame(scheduled); });
        scheduled = requestAnimationFrame(tick);
      }
      const input = createInputFixture(context, options);
      return createScreen({
        context, input, typographySample: options.typographySample ?? false,
        commands: {
          toggleSample: () => context.actions.toggleSample(),
          togglePlayers: () => context.actions.togglePlayers(),
        },
      });
    },
  });
}

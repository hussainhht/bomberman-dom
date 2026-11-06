import { GusIdleController } from "./gus-parade-idle.js";
import { WalterIdleController } from "./walter-purity-idle.js";
import { createApp } from "Rel3c";
import { fixtureSchema, initialFixtureState } from "./state.js";
import { createScreen } from "./screen.js";
import { artFrame, type ArtFrame, type ArtReview } from "./art-review.js";
import { JesseIdleController } from "./jesse-idle.js";
import { walterIdleOffsetY } from "./player-animation.js";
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

      // One view-owned display clock for entities and art, no timer per sprite.
      // Native rAF stays outside transactions; actions receive frame numbers only.
      const start = performance.now();
      const jesseIdle = new JesseIdleController();
      const walterIdle = new WalterIdleController();
      const gusIdle = new GusIdleController();
      let live = true;
      let scheduled = 0;
      const tick = (now: number) => {
        if (!live) return;
        if (options.matchConsumer) {
          const entities = options.matchConsumer.getSceneEntities(now);
          if (entities.length) context.actions.syncSceneEntities(entities);
        } else {
          const walters = context.state.scene.entities.filter(e => e.kind === "player" && e.appearance === "walter");
          walterIdle.retain(walters.map(p => p.id));
          for (const player of walters) {
            if (player.kind !== "player") continue;
            const pose = walterIdle.sample(player.id, now - start,
              player.moving || Boolean(context.state.artReview), player.eliminated, player.facing);
            const offsetY = pose.variant === "base" ? walterIdleOffsetY(now - start) : 0;
            if (!player.moving && !player.eliminated && (player.frame !== pose.frame
              || player.idleAnimation !== pose.variant || player.idleOffsetY !== offsetY)) {
              context.actions.walterIdlePresentation({ id: player.id, ...pose, offsetY });
            }
          }
          const guses = context.state.scene.entities.filter(e => e.kind === "player" && e.appearance === "gus");
          gusIdle.retain(guses.map(p => p.id));
          for (const player of guses) {
            if (player.kind !== "player") continue;
            const pose = gusIdle.sample(player.id, now - start, player.moving, player.eliminated, player.facing);
            if (!player.moving && !player.eliminated && (player.frame !== pose.frame || player.idleAnimation !== pose.variant)) {
              context.actions.gusIdlePresentation({ id: player.id, ...pose });
            }
          }
          const jesses = context.state.scene.entities.filter(e => e.kind === "player" && e.appearance === "jesse");
          jesseIdle.retain(jesses.map(p => p.id));
          for (const player of jesses) {
            if (player.kind !== "player") continue;
            const pose = jesseIdle.sample(player.id, now - start, player.moving, player.eliminated, player.facing);
            if (!player.moving && !player.eliminated
              && (player.frame !== pose.frame || player.idleAnimation !== pose.variant)) {
              context.actions.jesseIdlePresentation({ id: player.id, ...pose });
            }
          }
        }
        const review = context.state.artReview;
        if (review) {
          const frame = artFrame(now - start, review.version, review.pose);
          if (review.frame !== frame) context.actions.artFrame(frame);
        }
        scheduled = requestAnimationFrame(tick);
      };
      context.onDispose(() => { live = false; cancelAnimationFrame(scheduled); jesseIdle.reset(); walterIdle.reset(); gusIdle.reset(); });
      scheduled = requestAnimationFrame(tick);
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

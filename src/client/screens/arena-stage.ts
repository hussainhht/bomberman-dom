import { div, element, p, span, type Binding, type DeepReadonly, type Definitions, type ViewContext } from "Rel3c";
import { DEFAULT_FIXTURE_UPGRADES, type FixturePlayer } from "../arena/fixture.js";
import type { ArenaViewportFit } from "../arena/geometry.js";

export { arenaBoardStyle, fitArenaViewport } from "../arena/geometry.js";

const replayIdleVariants: Partial<Record<FixturePlayer["appearance"], readonly string[]>> = {
  walter: ["purity"],
  jesse: ["beanie", "yo", "phone"],
  gus: ["tie", "wipe", "smile"],
};
const replayPickupClasses = ["bomb_capacity", "bomb_capacity skin-meth", "flame_range", "speed", "poison"];

interface ArenaHudOptions<S> {
  players: Binding<readonly FixturePlayer[]> | ((state: DeepReadonly<S>) => readonly DeepReadonly<FixturePlayer>[]);
  fit: () => ArenaViewportFit;
  time: (state: DeepReadonly<S>) => string;
  localPlayerId?: (state: DeepReadonly<S>) => string | null;
  connectedPlayer?: (state: DeepReadonly<S>, id: string) => boolean;
  ariaHidden?: (state: DeepReadonly<S>) => boolean;
  replay?: boolean;
}

const stats = [
  { id: "bomb", badge: "B", label: "Placed bombs / capacity", value: (u: FixturePlayer["upgrades"]) => {
    const { placedBombs, bombCapacity } = u ?? DEFAULT_FIXTURE_UPGRADES;
    return `${placedBombs}/${bombCapacity}`;
  } },
  { id: "range", badge: "R", label: "Explosion range", value: (u: FixturePlayer["upgrades"]) =>
    String((u ?? DEFAULT_FIXTURE_UPGRADES).flameRange) },
  { id: "speed", badge: "S", label: "Speed upgrade", value: (u: FixturePlayer["upgrades"]) =>
    `+${(u ?? DEFAULT_FIXTURE_UPGRADES).speedLevel * 15}%` },
] as const;

export function createArenaHud<S extends object, D extends Definitions<S>>(
  context: ViewContext<S, D>,
  options: ArenaHudOptions<S>,
) {
  const players = typeof options.players === "function" ? context.derive(options.players) : options.players;
  const { derive, keyed } = context;
  return element("header", {
    class: "arena-hud",
    "aria-hidden": derive(state => options.ariaHidden?.(state) ? "true" : null),
  },
    options.replay ? null : element("h1", { class: "arena-wordmark" }, "Bombing Bad"),
    div({ class: derive(state => `arena-clock${options.time(state) <= "00:30" ? " is-ending" : ""}`), role: "timer", "aria-label": options.replay
      ? "Replay remaining match time" : "Authoritative match time remaining" },
      span({ class: "arena-clock-label" }, options.replay ? "REPLAY TIME" : "MATCH TIME"),
      span({ class: options.replay ? "match-time-digits clock-digits" : "match-time-digits", dir: "ltr" }, derive(options.time)),
    ),
    div({
      class: "arena-roster",
      role: "group",
      "aria-label": options.replay ? "Recorded players" : "Match players",
      style: {
        "--arena-card-inset": derive(() => `${Math.max(8, options.fit().left - 184)}px`),
        "--arena-card-top": derive(() => `${options.fit().top}px`),
        "--arena-card-span": derive(() => `${options.fit().boardHeight * options.fit().scale}px`),
      },
    },
      keyed(players, player => player.id, player => {
        const local = player.computed(state => options.localPlayerId?.(state) === player.value.id);
        const status = player.computed(state => {
          if (options.connectedPlayer?.(state, player.value.id) === false) return "DISCONNECTED";
          if (player.value.eliminated) return "ELIMINATED";
          return player.value.protected ? "PROTECTED" : "ACTIVE";
        });
        return div({
          class: player.derive(() => `arena-player-card player-card${local.value ? " arena-player-local" : ""} ${status.value.toLowerCase()}`),
          "data-player-card": player.item.id,
        },
          span({ class: player.derive(() => `identity ${player.value.appearance}`), "aria-hidden": "true" }),
          options.replay ? null : span({ class: `replay-art ${player.value.appearance}`, "aria-hidden": "true" },
            span({ class: "player-sprite idle" }),
            span({ class: "player-sprite walk" }),
            (replayIdleVariants[player.value.appearance] ?? []).map(variant =>
              span({ class: `player-sprite idle idle-${variant}` })),
          ),
          div({ class: "card-text" },
            div({ class: "arena-card-title" },
              span({ class: "card-name", dir: "auto", title: player.item.name }, player.item.name),
              player.when(player.derive(() => local.value), () => span({ class: "arena-local-label" }, "YOU")),
            ),
            p({ class: "card-details" },
              span({ class: "card-character" }, player.item.character),
              span({ class: "lives", role: "img", "aria-label": player.derive(() => `${player.value.lives} lives remaining`) },
                [0, 1, 2].map(slot => span({
                  class: player.derive(() => `life-slot ${slot < player.value.lives ? "full" : "empty"}`),
                  "aria-hidden": "true",
                }, player.derive(() => slot < player.value.lives ? "♥" : "♡"))),
              ),
            ),
            div({ class: "card-upgrades" }, stats.map(stat =>
              span({
                class: `upgrade-stat ${stat.id}-stat`, role: "img", title: stat.label,
                "aria-label": player.derive(() => `${stat.label} ${stat.value(player.value.upgrades)}`),
              },
                span({ class: `upgrade-badge ${stat.id}-badge`, "aria-hidden": "true" }, stat.badge),
                span({ class: "upgrade-value" }, player.derive(() => stat.value(player.value.upgrades))),
              ),
            )),
            p({ class: "combat-player-status" }, player.derive(() => status.value)),
          ),
        );
      }),
    ),
    options.replay ? null : div({ class: "replay-art", "aria-hidden": "true" },
      replayPickupClasses.map(pickup => span({ class: `pickup ${pickup}` }))),
  );
}

import { div, element, p, span, type Binding, type DeepReadonly, type Definitions, type ViewContext } from "Rel3c";
import { ABILITY_TUNING, abilityForCharacter, type AbilityDefinition } from "../../shared/abilities.js";
import type { CharacterId } from "../../shared/constants.js";
import { DEFAULT_FIXTURE_UPGRADES, type FixturePlayer, type FixtureUpgrades } from "../arena/fixture.js";
import type { ArenaViewportFit } from "../arena/geometry.js";
import { assetRoot } from "../local/mode.js";

export { arenaBoardStyle, fitArenaViewport } from "../arena/geometry.js";

const replayIdleVariants: Partial<Record<FixturePlayer["appearance"], readonly string[]>> = {
  walter: ["purity"],
  jesse: ["beanie", "yo", "phone"],
  gus: ["tie", "wipe", "smile"],
};
const replayPickupClasses = ["bomb_capacity", "bomb_capacity skin-meth", "flame_range", "speed", "poison"];
const BOMB_SLOT_INDICES = [0, 1, 2, 3] as const;

const APPEARANCE_TO_CHARACTER: Record<FixturePlayer["appearance"], CharacterId> = {
  walter: "walter_white",
  jesse: "jesse_s1",
  mike: "mike",
  hank: "hank",
  gus: "gus_fring",
  saul: "saul_goodman",
  tuco: "tuco",
  skyler: "skyler_white",
};

export function abilityForAppearance(appearance: FixturePlayer["appearance"]): AbilityDefinition {
  return abilityForCharacter(APPEARANCE_TO_CHARACTER[appearance]);
}

export function bombReadout(upgrades?: Readonly<FixtureUpgrades>): { ready: number; capacity: number; text: string } {
  const { placedBombs, bombCapacity } = upgrades ?? DEFAULT_FIXTURE_UPGRADES;
  const capacity = Math.max(1, bombCapacity);
  const ready = Math.max(0, capacity - Math.max(0, placedBombs));
  return { ready, capacity, text: `${ready}/${capacity}` };
}

export function rangeReadout(
  upgrades?: Readonly<FixtureUpgrades>,
  surging?: boolean,
): { range: number; text: string; boosted: boolean } {
  const base = (upgrades ?? DEFAULT_FIXTURE_UPGRADES).flameRange;
  if (surging) {
    return { range: base + ABILITY_TUNING.blowoutRangeBonus, text: `${base}+${ABILITY_TUNING.blowoutRangeBonus}`, boosted: true };
  }
  return { range: base, text: String(base), boosted: false };
}

export type SpeedTone = "base" | "upgraded" | "boosted" | "slowed";

export function effectiveSpeedPercent(player: Pick<FixturePlayer, "upgrades" | "poisoned" | "hasted" | "slowed">): {
  percent: number;
  text: string;
  tone: SpeedTone;
} {
  const speedLevel = (player.upgrades ?? DEFAULT_FIXTURE_UPGRADES).speedLevel;
  let value = 100 + speedLevel * 15;
  if (player.poisoned) value = Math.round(value * 0.8);
  if (player.hasted) value = Math.round(value * ABILITY_TUNING.hasteFactor);
  if (player.slowed) value = Math.round(value * ABILITY_TUNING.slowFactor);
  const tone: SpeedTone = player.hasted ? "boosted"
    : player.slowed || player.poisoned ? "slowed"
    : speedLevel > 0 ? "upgraded" : "base";
  return { percent: value, text: `${value}%`, tone };
}

export function playerStatusBadge(
  player: Pick<FixturePlayer, "eliminated" | "protected" | "hasted" | "surging" | "slowed" | "poisoned">,
  connected = true,
): { code: string; label: string } {
  if (!connected) return { code: "disconnected", label: "DISCONNECTED" };
  if (player.eliminated) return { code: "eliminated", label: "ELIMINATED" };
  if (player.protected) return { code: "protected", label: "PROTECTED" };
  if (player.hasted) return { code: "hasted", label: "SPRINT · +40% SPD" };
  if (player.surging) return { code: "surging", label: "BLOWOUT · +2 RANGE" };
  if (player.slowed) return { code: "slowed", label: "FROZEN · -40% SPD" };
  if (player.poisoned) return { code: "poisoned", label: "POISON · -20% SPD" };
  return { code: "active", label: "ACTIVE" };
}

interface ArenaHudOptions<S> {
  players: Binding<readonly FixturePlayer[]> | ((state: DeepReadonly<S>) => readonly DeepReadonly<FixturePlayer>[]);
  fit: () => ArenaViewportFit;
  time: (state: DeepReadonly<S>) => string;
  localPlayerId?: (state: DeepReadonly<S>) => string | null;
  connectedPlayer?: (state: DeepReadonly<S>, id: string) => boolean;
  showAbilities?: (state: DeepReadonly<S>) => boolean;
  ariaHidden?: (state: DeepReadonly<S>) => boolean;
  replay?: boolean;
}

const hudIcon = (name: "bomb" | "flame" | "speed") => `${assetRoot}hud/${name}.svg`;

export function createArenaHud<S extends object, D extends Definitions<S>>(
  context: ViewContext<S, D>,
  options: ArenaHudOptions<S>,
) {
  const players = typeof options.players === "function" ? context.derive(options.players) : options.players;
  const { derive, keyed } = context;
  const abilitiesVisible = context.computed(state => options.showAbilities?.(state) === true);

  return element("header", {
    class: "arena-hud",
    "data-abilities": derive(() => abilitiesVisible.value ? "true" : null),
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
        "--arena-card-width": derive(() => `${Math.max(172, Math.min(212, Math.floor(options.fit().left - 16)))}px`),
        "--arena-card-inset": derive(() => {
          const width = Math.max(172, Math.min(212, Math.floor(options.fit().left - 16)));
          return `${Math.max(8, Math.floor(options.fit().left - width - 12))}px`;
        }),
        "--arena-card-top": derive(() => `${options.fit().top}px`),
        "--arena-card-span": derive(() => `${options.fit().boardHeight * options.fit().scale}px`),
      },
    },
      keyed(players, player => player.id, player => {
        const local = player.computed(state => options.localPlayerId?.(state) === player.value.id);
        const status = player.computed(state =>
          playerStatusBadge(player.value, options.connectedPlayer?.(state, player.value.id) !== false));
        const ability = abilityForAppearance(player.value.appearance);
        return div({
          class: player.derive(() => `arena-player-card player-card${local.value ? " arena-player-local" : ""} ${status.value.code}`),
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
            div({ class: "card-upgrades" },
              span({
                class: player.derive(() => `upgrade-stat bomb-stat${bombReadout(player.value.upgrades).ready === 0 ? " is-empty" : ""}`),
                role: "img",
                title: player.derive(() => {
                  const b = bombReadout(player.value.upgrades);
                  return `Bombs ready: ${b.ready} of ${b.capacity}`;
                }),
                "aria-label": player.derive(() => {
                  const b = bombReadout(player.value.upgrades);
                  return `Bombs ready ${b.ready} of ${b.capacity}`;
                }),
              },
                element("img", { class: "upgrade-icon", src: hudIcon("bomb"), alt: "", width: 14, height: 14, draggable: false }),
                span({ class: "bomb-pips", "aria-hidden": "true" }, BOMB_SLOT_INDICES.map(slot =>
                  span({
                    class: player.derive(() => {
                      const b = bombReadout(player.value.upgrades);
                      if (slot >= b.capacity) return "bomb-pip is-hidden";
                      return slot < b.ready ? "bomb-pip is-ready" : "bomb-pip is-placed";
                    }),
                  }))),
                span({ class: "upgrade-value" }, player.derive(() => bombReadout(player.value.upgrades).text)),
              ),
              span({
                class: player.derive(() => `upgrade-stat range-stat${player.value.surging ? " is-boosted" : ""}`),
                role: "img",
                title: player.derive(() => `Blast range: ${rangeReadout(player.value.upgrades, player.value.surging).range} tiles`),
                "aria-label": player.derive(() => `Explosion range ${rangeReadout(player.value.upgrades, player.value.surging).range} tiles`),
              },
                element("img", { class: "upgrade-icon", src: hudIcon("flame"), alt: "", width: 14, height: 14, draggable: false }),
                span({ class: "upgrade-value" }, player.derive(() => rangeReadout(player.value.upgrades, player.value.surging).text)),
              ),
              span({
                class: player.derive(() => `upgrade-stat speed-stat is-${effectiveSpeedPercent(player.value).tone}`),
                role: "img",
                title: player.derive(() => `Move speed: ${effectiveSpeedPercent(player.value).text}`),
                "aria-label": player.derive(() => `Move speed ${effectiveSpeedPercent(player.value).text}`),
              },
                element("img", { class: "upgrade-icon", src: hudIcon("speed"), alt: "", width: 14, height: 14, draggable: false }),
                span({ class: "upgrade-value" }, player.derive(() => effectiveSpeedPercent(player.value).text)),
              ),
            ),
            player.when(player.derive(() => abilitiesVisible.value), () =>
              div({ class: "card-ability", title: `${ability.name}: ${ability.summary}` },
                element("img", { class: "card-ability-icon", src: `${assetRoot}${ability.icon}`, alt: "", width: 14, height: 14, draggable: false }),
                span({ class: "card-ability-name" }, ability.name),
              ),
            ),
            p({ class: "combat-player-status" }, player.derive(() => status.value.label)),
          ),
        );
      }),
    ),
    options.replay ? null : div({ class: "replay-art", "aria-hidden": "true" },
      replayPickupClasses.map(pickup => span({ class: `pickup ${pickup}` }))),
  );
}

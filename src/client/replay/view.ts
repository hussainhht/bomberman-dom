import { div, element, p, span, type Child, type ViewContext } from "Rel3c";
import { cellCenter, compareDepth, entityFrame, frameTransform, namePlacement, getPlayerSpritePosition } from "../arena/geometry.js";
import { PICKUP_GLYPHS, type FixturePickupType } from "../arena/combat-fixture.js";
import { formatRemainingMatchTime } from "../hud/match-timer.js";
import { MATCH_TIME_LIMIT_MS } from "../arena/match-consumer.js";
import type {
  AuthoritativeMatchState,
} from "./match-schema.js";
import type { FixtureEntity, FixturePlayer } from "../arena/fixture.js";

const CHARACTER_DISPLAY: Record<string, "Walter White" | "Jesse" | "Hank" | "Gus Fring" | "Mike"> = {
  walter: "Walter White",
  jesse: "Jesse",
  hank: "Hank",
  gus: "Gus Fring",
  mike: "Mike",
};

/**
 * Transforms AuthoritativeMatchState into renderable scene entities
 * matching the Approved isometric DOM presentation contract.
 */
export function matchStateToEntities(state: AuthoritativeMatchState): FixtureEntity[] {
  const entities: FixtureEntity[] = [];

  // Walls
  for (const coord of state.map.walls) {
    const [c, r] = coord.split(",").map(Number);
    if (c !== undefined && r !== undefined) {
      entities.push({
        id: `wall-${c}-${r}`,
        kind: "wall",
        ...cellCenter(c, r),
      });
    }
  }

  // Blocks
  for (const [id, block] of Object.entries(state.map?.blocks ?? {})) {
    entities.push({
      id,
      kind: "block",
      ...cellCenter(block.x, block.y),
    });
  }

  // Bombs
  for (const [id, bomb] of Object.entries(state.bombs ?? {})) {
    entities.push({
      id,
      kind: "bomb",
      ...cellCenter(bomb.x, bomb.y),
    });
  }

  // Flames
  for (const [flameId, flame] of Object.entries(state.flames ?? {})) {
    for (const cell of flame.cells ?? []) {
      entities.push({
        id: `${flameId}-${cell.x}-${cell.y}`,
        kind: "flame",
        ...cellCenter(cell.x, cell.y),
      });
    }
  }

  // Pickups
  const pickups = state.powerups ?? (state as any).pickups ?? {};
  for (const [id, pickup] of Object.entries(pickups) as [string, any][]) {
    entities.push({
      id,
      kind: "pickup",
      ...cellCenter(pickup.x, pickup.y),
      pickup: pickup.kind as FixturePickupType,
    });
  }

  // Players
  for (const player of Object.values(state.players ?? {})) {
    const isMoving = !player.eliminated && Boolean(player.path && player.path.length > 0);
    const frame = isMoving ? Math.floor((state.matchTimeMs / 120) % 6) : 0;
    entities.push({
      id: player.id,
      kind: "player",
      name: player.nickname,
      character: CHARACTER_DISPLAY[player.appearance] ?? "Walter White",
      appearance: player.appearance,
      x: player.x,
      y: player.y,
      lives: player.lives,
      eliminated: player.eliminated,
      protected: player.protectedUntilMs > state.matchTimeMs,
      upgrades: {
        bombCapacity: player.bombCapacity,
        placedBombs: player.placedBombs,
        flameRange: player.flameRange,
        speedLevel: player.speedLevel,
      },
      facing: player.facing,
      moving: isMoving,
      frame,
    });
  }

  return entities;
}

/**
 * Creates the isolated, offline replay arena view using Rel3c.
 * Suppresses external event handlers; purely data-driven from recorded match state.
 */
export function createReplayArenaView(
  context: ViewContext<AuthoritativeMatchState, any>,
): Child {
  const { derive, keyed } = context;

  const entities = derive(state => [...matchStateToEntities(state as AuthoritativeMatchState)].sort(compareDepth));
  const players = derive(state => Object.values(state.players));

  return element("div", { class: "replay-stage design-stage" },
    element("header", { class: "hud" },
      div({ class: "brand" },
        element("h1", "Bombing Bad"),
        p({ class: "eyebrow" }, "OFFLINE MATCH REPLAY"),
        div({ class: "replay-match-clock", "aria-label": "Replay remaining match time" },
          span({ class: "clock-digits", dir: "ltr" },
            derive(state => formatRemainingMatchTime(state.matchTimeMs, MATCH_TIME_LIMIT_MS))),
        ),
      ),
      div({ class: "roster", "aria-label": "Recorded players" },
        keyed(players, player => player.id, player => div({
          class: player.derive(() => `player-card${player.value.eliminated ? " eliminated" : ""}${player.value.protectedUntilMs > context.state.matchTimeMs ? " protected" : ""}`),
          "data-player-card": player.item.id,
        },
          span({ class: player.derive(() => `identity ${player.value.appearance}`), "aria-hidden": "true" }),
          div({ class: "card-text" },
            span({ class: "card-name", dir: "auto" }, player.item.nickname),
            p({ class: "card-details" },
              span({ class: "card-character" }, player.item.characterId), " · ",
              span({ class: "lives", role: "img", "aria-label": player.derive(() => `${player.value.lives} lives`) },
                [0, 1, 2].map(slot => span({
                  class: player.derive(() => `life-slot ${slot < player.value.lives ? "full" : "empty"}`),
                  "aria-hidden": "true",
                }, player.derive(() => slot < player.value.lives ? "♥" : "♡"))),
              ),
            ),
            div({ class: "card-upgrades" },
              span({ class: "upgrade-stat bomb-stat" },
                span({ class: "upgrade-badge bomb-badge" }, "B"),
                span({ class: "upgrade-value" }, player.derive(() => `${player.value.placedBombs}/${player.value.bombCapacity}`)),
              ),
              span({ class: "upgrade-stat range-stat" },
                span({ class: "upgrade-badge range-badge" }, "R"),
                span({ class: "upgrade-value" }, player.derive(() => `${player.value.flameRange}`)),
              ),
              span({ class: "upgrade-stat speed-stat" },
                span({ class: "upgrade-badge speed-badge" }, "S"),
                span({ class: "upgrade-value" }, player.derive(() => `+${player.value.speedLevel * 15}%`)),
              ),
            ),
            p({ class: "combat-player-status" },
              player.derive(() => player.value.eliminated ? "ELIMINATED" : player.value.protectedUntilMs > context.state.matchTimeMs ? "PROTECTED" : "ACTIVE")),
          ),
        )),
      ),
    ),
    element("section", { class: "arena", "aria-label": "Replay arena" },
      div({ class: "entity-layer" },
        keyed(entities, entity => entity.id, entity => {
          const isPlayer = entity.value.kind === "player";
          return div({
            class: entity.derive(() => entity.value.kind === "player"
              ? `entity player ${entity.value.appearance}${entity.value.protected ? " protected" : ""}${entity.value.eliminated ? " eliminated" : ""}`
              : entity.value.kind === "wall" || entity.value.kind === "block"
                ? `entity obstacle ${entity.value.kind}`
                : `entity combat-entity ${entity.value.kind}${entity.value.kind === "pickup" ? ` ${entity.value.pickup}` : ""}`),
            "data-entity": entity.item.id,
            style: { transform: entity.derive(() => frameTransform(entity.value, entityFrame(entity.value.kind))) },
          }, isPlayer ? [
            div({ class: "player-shadow", "aria-hidden": "true" }),
            div({
              class: entity.derive(() => {
                const p = entity.value as FixturePlayer;
                if (p.appearance === "walter") return "player-body"; // Artwork rebuild: use the existing placeholder.
                const isMoving = Boolean(p.moving);
                return `player-body player-sprite ${isMoving ? "walk" : "idle"}`;
              }),
              style: {
                backgroundPosition: entity.derive(() => {
                  const p = entity.value as FixturePlayer;
                  return getPlayerSpritePosition(p);
                }),
              },
              "aria-hidden": "true",
            }),
            div({ class: "ground-anchor", "aria-hidden": "true" }),
          ] : entity.value.kind === "wall" || entity.value.kind === "block"
            ? div({ class: "obstacle-shape" })
            : span({ class: "combat-glyph", "aria-hidden": "true" },
              entity.derive(() => entity.value.kind === "pickup" ? PICKUP_GLYPHS[entity.value.pickup] : entity.value.kind === "flame" ? "!" : "B")),
          );
        }),
      ),
      div({ class: "label-layer" },
        keyed(players, player => player.id, player => {
          const placement = () => namePlacement(player.value, { x: 0, y: 0 });
          return div({
            class: player.derive(() => `player-label ${player.value.appearance}${player.value.eliminated ? " eliminated" : ""}`),
            "data-player-label": player.item.id,
          },
            span({
              class: "player-name",
              dir: "auto",
              style: {
                transform: player.derive(() => `translate(${placement().x}px, ${placement().y}px) translate(-50%, -100%)`),
              },
            }, player.item.nickname),
          );
        }),
      ),
      context.when(derive(state => state.outcome !== null), () =>
        div({ class: "replay-outcome-banner", role: "status" },
          element("h2", { class: "outcome-heading" },
            derive(state => state.outcome?.kind === "winner"
              ? `Winner: ${state.players[state.outcome.winnerPlayerId ?? ""]?.nickname ?? "Champion"}`
              : "Match Draw")),
          p({ class: "outcome-reason" },
            derive(state => `Reason: ${state.outcome?.reason ?? "ended"}`)),
        )),
    ),
  );
}

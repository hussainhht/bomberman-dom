import { createDesertTerrain } from '../arena/desert-terrain.js';
import { gusIdleClass, GusIdleController, gusIdleAt } from "../arena/gus-parade-idle.js";
import { walterIdleClass, WalterIdleController, walterIdleAt } from "../arena/walter-purity-idle.js";
import { jesseIdleClass, JesseIdleController, jesseIdleAt } from "../arena/jesse-idle.js";
import { div, element, p, span, type Child, type DeepReadonly, type Definitions, type ViewContext } from "Rel3c";
import { arenaMapScale, cellCenter, compareDepth, entityFrame, frameTransform, getPlayerSpritePosition } from "../arena/geometry.js";
import { COMBAT_PLAYER_ART_ORIGIN, combatLabelWidth, combatNamePlacement, combatPlayerTransform, placeCombatLabels } from "../arena/combat-presentation.js";
import { combatEntityClass, PICKUP_GLYPHS, URGENT_FUSE_MS, type FixturePickupType, type PickupSkin } from "../arena/combat-fixture.js";
import { formatRemainingMatchTime } from "../hud/match-timer.js";
import { abilityConditions, abilityEffectEntities, MATCH_TIME_LIMIT_MS } from "../arena/match-consumer.js";
import { idleSpriteTransform, isWalterIdle, playerIdleFrame, walterIdleOffsetY } from "../arena/player-animation.js";
import { arenaBoardStyle, createArenaHud, fitArenaViewport } from "../screens/arena-stage.js";
import { evaluateMatchEvent } from "../arena/match-events.js";
import { createArenaEventGround, createArenaEventSky } from "../screens/arena-events.js";
import type {
  AuthoritativeMatchState,
} from "./match-schema.js";
import type { FixtureEntity, FixturePlayer } from "../arena/fixture.js";

const CHARACTER_DISPLAY: Record<
  string,
  "Walter White" | "Jesse" | "Hank" | "Gus Fring" | "Mike" | "Saul Goodman" | "Tuco Salamanca" | "Skyler White"
> = {
  walter: "Walter White",
  jesse: "Jesse",
  hank: "Hank",
  gus: "Gus Fring",
  mike: "Mike",
  saul: "Saul Goodman",
  tuco: "Tuco Salamanca",
  skyler: "Skyler White",
};

/**
 * Transforms AuthoritativeMatchState into renderable scene entities
 * matching the shared top-down DOM presentation.
 */
export function matchStateToEntities(state: DeepReadonly<AuthoritativeMatchState>, idleController?: JesseIdleController, walterController?: WalterIdleController, gusController?: GusIdleController): FixtureEntity[] {
  const entities: FixtureEntity[] = [];

  // The authoritative map uses rows of '#' cells, just like live consumption.
  for (let row = 0; row < state.map.rows; row++) {
    for (let column = 0; column < state.map.columns; column++) {
      if (state.map.walls[row]?.[column] === "#") {
        entities.push({ id: `wall-${column}-${row}`, kind: "wall", ...cellCenter(column, row) });
      }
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
      ...(bomb.explodeAtMs - state.matchTimeMs <= URGENT_FUSE_MS ? { urgent: true } : {}),
      ...(bomb.variant ? { variant: bomb.variant } : {}),
    });
  }
  entities.push(...abilityEffectEntities(Object.values(state.effects ?? {})));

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

  // Bomb-rain warnings, then pickups
  for (const [id, warning] of Object.entries(state.warnings ?? {})) {
    entities.push({
      id,
      kind: "warning",
      ...cellCenter(warning.x, warning.y),
    });
  }

  const pickups = state.powerups ?? (state as any).pickups ?? {};
  for (const [id, pickup] of Object.entries(pickups) as [string, any][]) {
    entities.push({
      id,
      kind: "pickup",
      ...cellCenter(pickup.x, pickup.y),
      pickup: pickup.kind as FixturePickupType,
      ...(pickup.skin ? { skin: pickup.skin as PickupSkin } : {}),
    });
  }

  idleController?.retain(Object.keys(state.players ?? {}));
  walterController?.retain(Object.keys(state.players ?? {}));
  gusController?.retain(Object.keys(state.players ?? {}));
  // Players
  const firstPlayer = entities.length;
  for (const player of Object.values(state.players ?? {})) {
    const path = player.path ?? [];
    const start = path[0];
    const isMoving = !player.eliminated && start !== undefined &&
      path.some(point => point.x !== start.x || point.y !== start.y);
    const jessePose = player.appearance === "jesse"
      ? idleController ? idleController.sample(player.id, state.matchTimeMs, isMoving, player.eliminated, player.facing)
        : jesseIdleAt(state.matchTimeMs, `${state.matchId}:${player.id}`) : null;
    const walterPose = player.appearance === "walter"
      ? walterController ? walterController.sample(player.id, state.matchTimeMs, isMoving, player.eliminated, player.facing)
        : walterIdleAt(state.matchTimeMs, state.matchTimeMs, `${state.matchId}:${player.id}`) : null;
    const gusPose = player.appearance === "gus"
      ? gusController ? gusController.sample(player.id, state.matchTimeMs, isMoving, player.eliminated, player.facing)
        : gusIdleAt(state.matchTimeMs, `${state.matchId}:${player.id}`) : null;
    const frame = !isMoving && !player.eliminated
      ? gusPose?.frame ?? walterPose?.frame ?? jessePose?.frame ?? playerIdleFrame(player.appearance, state.matchTimeMs) : isMoving ? Math.floor((state.matchTimeMs / 120) % 6) : 0;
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
      poisoned: (player.poisonUntilMs ?? 0) > state.matchTimeMs,
      ...abilityConditions(player.ability, state.matchTimeMs),
      upgrades: {
        bombCapacity: player.bombCapacity,
        placedBombs: player.placedBombs,
        flameRange: player.flameRange,
        speedLevel: player.speedLevel,
      },
      facing: player.facing,
      moving: isMoving,
      frame,
      ...(jessePose ? { idleAnimation: jessePose.variant } : {}),
      ...(walterPose ? { idleAnimation: walterPose.variant } : {}),
      ...(gusPose ? { idleAnimation: gusPose.variant } : {}),
      ...(player.appearance === "walter" ? { idleOffsetY: !isMoving && !player.eliminated && walterPose?.variant !== "purity"
        ? walterIdleOffsetY(state.matchTimeMs) : 0 } : {}),
    });
  }

  placeCombatLabels(entities, firstPlayer, state.map.columns, state.map.rows);
  return entities;
}

/**
 * Creates the isolated, offline replay arena view using Rel3c.
 * Suppresses external event handlers; purely data-driven from recorded match state.
 */
export function createReplayArenaView<S extends AuthoritativeMatchState, D extends Definitions<S>>(
  context: ViewContext<S, D>,
): Child {
  return renderReplayArena(context);
}

type ViewportLayout = Parameters<typeof fitArenaViewport>[0];

export function createFullscreenReplayArenaView<
  S extends AuthoritativeMatchState & { layout: ViewportLayout }, D extends Definitions<S>,
>(context: ViewContext<S, D>): Child {
  return renderReplayArena(context, state => state.layout);
}

function renderReplayArena<S extends AuthoritativeMatchState, D extends Definitions<S>>(
  context: ViewContext<S, D>,
  viewport?: (state: DeepReadonly<S>) => ViewportLayout,
): Child {
  const { derive, keyed } = context;
  const terrain = createDesertTerrain(context, state => ({
    settingId: state.map.settingId, columns: state.map.columns, rows: state.map.rows,
    walls: state.map.walls,
  }));

  const idleController = new JesseIdleController();
  const walterController = new WalterIdleController();
  const gusController = new GusIdleController();
  let idleMatchId: string | null = null;
  let lastSequence = -1;
  context.onDispose(() => { idleController.reset(); walterController.reset(); gusController.reset(); });
  const entities = context.computed(state => {
    if (idleMatchId !== state.matchId || state.seq < lastSequence) {
      idleMatchId = state.matchId;
      idleController.reset(state.matchId);
      walterController.reset(state.matchId);
      gusController.reset(state.matchId);
    }
    lastSequence = state.seq;
    return matchStateToEntities(state as AuthoritativeMatchState, idleController, walterController, gusController).sort(compareDepth);
  });
  const players = derive(state => Object.values(state.players));
  // The board and roster are fixed for the lifetime of a loaded recording.
  const { columns, rows } = context.state.map;
  const playerIds = Object.keys(context.state.players);
  const scenePlayers = context.computed(() => entities.value
    .filter((entity): entity is FixturePlayer => entity.kind === "player")
    .sort((a, b) => playerIds.indexOf(a.id) - playerIds.indexOf(b.id)));
  const fit = viewport ? context.computed(state => fitArenaViewport(viewport(state), { columns, rows }, playerIds.length)) : null;
  const cells = context.computed(state => {
    const { columns, rows } = state.map;
    return Array.from({ length: columns * rows }, (_, index) => ({
      id: `cell-${index}`, column: index % columns, row: Math.floor(index / columns),
    }));
  });
  const remainingTime = (state: DeepReadonly<S>) => formatRemainingMatchTime(state.matchTimeMs, MATCH_TIME_LIMIT_MS);
  const replayEvent = context.computed(state => evaluateMatchEvent(state.matchId, state.matchTimeMs));

  const hud = fit ? createArenaHud(context, {
    fit: () => fit.value,
    players: derive(() => scenePlayers.value),
    time: remainingTime,
    replay: true,
  }) :
    element("header", { class: "hud" },
      div({ class: "brand" },
        element("h1", "Bombing Bad"),
        p({ class: "eyebrow" }, "OFFLINE MATCH REPLAY"),
        div({ class: "replay-match-clock", "aria-label": "Replay remaining match time" },
          span({ class: "clock-digits", dir: "ltr" }, derive(remainingTime)),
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
    );
  const artwork = [
      terrain.view,
      div({ class: "floor-layer", "aria-hidden": "true" },
        keyed(derive(() => cells.value), cell => cell.id, cell => div({
          class: "tile",
          style: { transform: cell.derive(() => frameTransform(cellCenter(cell.value.column, cell.value.row), "floor")) },
        })),
      ),
      createArenaEventGround(context, state => ({
        matchId: state.matchId,
        columns: state.map.columns,
        rows: state.map.rows,
        event: replayEvent.value,
      })),
      div({ class: "entity-layer" },
        keyed(derive(() => entities.value), entity => entity.id, entity => {
          const isPlayer = entity.value.kind === "player";
          return div({
            class: entity.derive(() => combatEntityClass(entity.value)),
            "data-entity": entity.item.id,
            style: {
              transform: entity.derive(() => isPlayer ? combatPlayerTransform(entity.value) : frameTransform(entity.value, entityFrame(entity.value.kind))),
              transformOrigin: isPlayer ? COMBAT_PLAYER_ART_ORIGIN : null,
            },
          }, isPlayer ? [
            div({ class: "player-shadow", "aria-hidden": "true" }),
            div({
              class: entity.derive(() => {
                const p = entity.value as FixturePlayer;
                const isMoving = Boolean(p.moving);
                return `player-body player-sprite ${isMoving ? "walk" : "idle"}${jesseIdleClass(p)}${walterIdleClass(p)}${gusIdleClass(p)}${isWalterIdle(p) ? " walter-idle-upper" : ""}`;
              }),
              style: {
                "--idle-breath-transform": entity.derive(() => idleSpriteTransform(entity.value as FixturePlayer)),
                backgroundPosition: entity.derive(() => {
                  const p = entity.value as FixturePlayer;
                  return getPlayerSpritePosition(p);
                }),
              },
              "aria-hidden": "true",
            }),
            div({ class: "player-body walter-idle-feet", "aria-hidden": "true", style: {
              display: entity.derive(() => isWalterIdle(entity.value as FixturePlayer) ? "block" : "none"),
              backgroundPosition: entity.derive(() => getPlayerSpritePosition({ facing: (entity.value as FixturePlayer).facing })),
            } }),
            div({ class: "ground-anchor", "aria-hidden": "true" }),
          ] : entity.value.kind === "wall" || entity.value.kind === "block"
            ? div({ class: "obstacle-shape" })
            : span({ class: "combat-glyph", "aria-hidden": "true" },
              entity.derive(() => entity.value.kind === "pickup" ? PICKUP_GLYPHS[entity.value.pickup] : entity.value.kind === "warning" ? "!" : entity.value.kind === "flame" ? "!" : "B")),
          );
        }),
      ),
      div({ class: "label-layer" },
        keyed(derive(() => scenePlayers.value), player => player.id, player => {
          const placement = () => combatNamePlacement(player.value);
          return div({
            class: player.derive(() => `player-label ${player.value.appearance}${player.value.eliminated ? " eliminated" : ""}`),
            "data-player-label": player.item.id,
          },
            span({ class: "name-leader", "aria-hidden": "true", style: {
              width: player.derive(() => `${placement().length}px`),
              transform: player.derive(() => `translate(${placement().startX}px, ${placement().startY}px) rotate(${placement().angle}rad)`),
            } }),
            span({
              class: "player-name combat-player-name",
              dir: "auto",
              title: player.item.name,
              style: {
                width: player.derive(() => `${combatLabelWidth(player.value)}px`),
                transform: player.derive(() => `translate(${placement().x}px, ${placement().y}px) translate(-50%, -100%)`),
              },
            }, player.item.name),
          );
        }),
      ),
      fit ? null : context.when(derive(state => state.outcome !== null), () =>
        div({ class: "replay-outcome-banner", role: "status" },
          element("h2", { class: "outcome-heading" },
            derive(state => state.outcome?.kind === "winner"
              ? `Winner: ${state.players[state.outcome.winnerPlayerId ?? ""]?.nickname ?? "Champion"}`
              : "Match Draw")),
          p({ class: "outcome-reason" },
            derive(state => `Reason: ${state.outcome?.reason ?? "ended"}`)),
        )),
  ];
  return element("div", {
    class: fit ? "replay-stage arena-fullscreen" : "replay-stage design-stage",
    "data-hud-layout": fit ? derive(() => fit.value.mode) : null,
    "data-arena-map": fit ? derive(state => state.map.settingId) : null,
    "data-match-event": derive(() => replayEvent.value.kind),
  },
    hud,
    element("section", {
      class: terrain.className,
      "aria-label": "Replay arena",
      style: fit
        ? derive(() => arenaBoardStyle(fit.value))
        : { transform: derive(state => `scale(${arenaMapScale(state.map.rows)})`), transformOrigin: "top left" },
    }, fit ? div({ class: "arena-board-layers" }, artwork) : artwork),
    createArenaEventSky(context, () => replayEvent.value),
  );
}

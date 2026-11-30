import { createDesertTerrain } from "../arena/desert-terrain.js";
import { hitboxShortcut, hitboxStyle, terrainHitboxSize } from "../arena/hitboxes.js";
import { gusIdleClass } from "../arena/gus-parade-idle.js";
import { walterIdleClass } from "../arena/walter-purity-idle.js";
import { jesseIdleClass } from "../arena/jesse-idle.js";
import { div, element, p, span, type ViewContext } from "Rel3c";
import { cellCenter, frameTransform, entityFrame, getPlayerSpritePosition } from "../arena/geometry.js";
import { COMBAT_PLAYER_ART_ORIGIN, combatLabelWidth, combatNamePlacement, combatPlayerTransform } from "../arena/combat-presentation.js";
import { combatEntityClass, PICKUP_GLYPHS, PICKUP_LABELS } from "../arena/combat-fixture.js";
import type { FixturePlayer, FixtureEntity, FixtureCell } from "../arena/fixture.js";
import { wallEntities } from "../arena/map-pieces.js";
import type { AuthoritativeOutcomeRecord } from "../arena/match-consumer.js";
import type { RoomPlayerSummary } from "../session/lifecycle.js";
import { idleSpriteTransform, isWalterIdle } from "../arena/player-animation.js";
import type { splitKeyboardScope } from "../input/rel3c.js";
import type { KeyboardPartnerView } from "../state.js";
import type { ReplayReadiness } from "../replay/types.js";
import { LOCAL_KEY_LINE, PARTNER_KEY_LINE, TESTING_DISCLAIMER } from "../testing/same-keyboard.js";
import { createRoomChat, type RoomChatCommands, type RoomChatState } from "./room-chat.js";
import { createArenaResults } from "./arena-results.js";
import { arenaBoardStyle, createArenaHud, fitArenaViewport } from "./arena-stage.js";

export interface ArenaCommands extends RoomChatCommands {
  playAgain(): void;
  openReplay(): void;
  closeReplay(): void;
  leave(): void;
}

export interface ArenaStateProps extends RoomChatState {
  debugHitboxes?: boolean;
  layout: { width: number; height: number };
  playerId: string | null;
  players: readonly RoomPlayerSummary[];
  matchId: string | null;
  matchTime: string;
  sceneEntities: FixtureEntity[];
  arenaMap: { settingId: string; columns: number; rows: number; walls: readonly string[]; artwork: boolean };
  outcome: AuthoritativeOutcomeRecord | null;
  keyboardPartner?: KeyboardPartnerView;
  postMatch: {
    rematchStatus: "idle" | "pending" | "failed";
    rematchError: string | null;
    replayActive: boolean;
    replayReadiness: ReplayReadiness | null;
  };
}

const characterOrder = ["walter", "jesse", "mike", "hank", "gus"];

function arenaCells(columns: number, rows: number): FixtureCell[] {
  return Array.from({ length: columns * rows }, (_, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    return { id: `cell-${column}-${row}`, column, row,
      corner: (column === 1 || column === columns - 2) && (row === 1 || row === rows - 2) };
  });
}

export function createArenaScreen<TState extends ArenaStateProps>(
  context: ViewContext<TState, any>,
  inputScope: ReturnType<typeof splitKeyboardScope>,
  commands: ArenaCommands,
) {
  const { derive, keyed } = context;
  const terrain = createDesertTerrain(context, state => ({
    settingId: state.arenaMap.settingId,
    columns: state.arenaMap.columns,
    rows: state.arenaMap.rows,
    walls: state.arenaMap.walls,
  }));
  const roster = context.computed(state => state.sceneEntities.filter(
    (entity): entity is FixturePlayer => entity.kind === "player",
  ).sort((a, b) => characterOrder.indexOf(a.appearance) - characterOrder.indexOf(b.appearance)));
  const players = derive(() => roster.value);
  // Admission fixes the roster for this match. Animated scene rows and expired
  // room membership do not change the space reserved for its HUD.
  const playerCount = context.state.players.length || 4;
  const fit = context.computed(state => fitArenaViewport(state.layout, state.arenaMap, playerCount));
  const chat = createRoomChat(context, commands);
  const arenaKey = import.meta.env.DEV ? hitboxShortcut(() => context.actions.toggleHitboxes!(), inputScope.onKey) : inputScope.onKey;
  const gameplay = (state: Pick<ArenaStateProps, "screen" | "connectionStatus">) =>
    state.screen === "arena" && state.connectionStatus === "open";
  const localEliminated = context.computed(state =>
    roster.value.find(player => player.id === state.playerId)?.eliminated === true);
  const partnerPlaying = (state: Pick<ArenaStateProps, "keyboardPartner">) => state.keyboardPartner?.status === "in_match";

  return div({
    class: "arena-screen-wrapper arena-fullscreen",
    "data-hud-layout": derive(() => fit.value.mode),
    "data-arena-map": derive(state => state.arenaMap.settingId),
    style: { "--arena-board-left": derive(() => `${fit.value.left}px`) },
    onKey: (key, event) => {
      if (chat.handleKey(key, event)) return;
      const fromBoard = event.target instanceof Element && event.target.closest("#match-arena") !== null;
      if (key.type === "reset" || (fromBoard && gameplay(context.state))) arenaKey(key, event);
    },
  },
    createArenaHud(context, {
      players,
      fit: () => fit.value,
      time: state => state.matchTime,
      localPlayerId: state => state.playerId,
      connectedPlayer: (state, id) => id !== state.playerId || state.connectionStatus === "open",
      ariaHidden: state => state.postMatch.replayActive,
    }),
    element("section", {
      id: "match-arena",
      class: terrain.className,
      style: derive(() => arenaBoardStyle(fit.value)),
      tabIndex: derive(state => gameplay(state) ? 0 : -1),
      "aria-hidden": derive(state => state.postMatch.replayActive ? "true" : null),
      on: inputScope.on,
      "aria-label": derive(state => `${state.arenaMap.columns} by ${state.arenaMap.rows} Bomberman arena`),
    },
      div({ class: "arena-board-layers" },
        terrain.view,
        div({ class: "floor-layer", "aria-hidden": "true" },
          keyed(derive(state => arenaCells(state.arenaMap.columns, state.arenaMap.rows)), cell => cell.id, cell => div({
            class: cell.derive(() => `tile${cell.value.corner ? " corner" : ""}`),
            "data-cell": cell.item.id,
            style: { transform: cell.derive(() => frameTransform(cellCenter(cell.value.column, cell.value.row), "floor")) },
          })),
        ),

        div({ class: "entity-layer" },
          keyed(context.bind.sceneEntities, entity => entity.id, entity => {
            const isPlayer = entity.value.kind === "player";
            return div({
              class: entity.derive(() => combatEntityClass(entity.value)),
              "data-entity": entity.item.id,
              style: {
                transform: entity.derive(() => isPlayer ? combatPlayerTransform(entity.value) : frameTransform(entity.value, entityFrame(entity.value.kind))),
                transformOrigin: isPlayer ? COMBAT_PLAYER_ART_ORIGIN : null,
              },
              "data-combat": entity.derive(() => entity.value.kind === "bomb" || entity.value.kind === "flame" || entity.value.kind === "pickup" || entity.value.kind === "warning" ? entity.value.kind : null),
              role: isPlayer || entity.value.kind === "wall" || entity.value.kind === "block" ? null : "img",
              "aria-label": entity.derive(() => entity.value.kind === "bomb" ? "Placed bomb"
                : entity.value.kind === "warning" ? "Bomb rain warning"
                : entity.value.kind === "flame" ? "Explosive flame hazard"
                : entity.value.kind === "pickup" ? `Pickup: ${PICKUP_LABELS[entity.value.pickup]}` : null),
              "aria-hidden": entity.value.kind === "wall" || entity.value.kind === "block" ? "true" : null,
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
            ] : entity.value.kind === "wall" || entity.value.kind === "block" ? div({ class: "obstacle-shape" })
              : span({ class: "combat-glyph", "aria-hidden": "true" }, entity.derive(() => entity.value.kind === "pickup"
                ? PICKUP_GLYPHS[entity.value.pickup] : entity.value.kind === "warning" ? "!" : entity.value.kind === "flame" ? "💥" : "💣")));
          }),
        ),

        context.when(derive(state => state.debugHitboxes === true), hitboxContext =>
          div({ class: "hitbox-layer", "aria-hidden": "true" },
            hitboxContext.keyed(hitboxContext.derive(state =>
              state.arenaMap.artwork ? wallEntities(state.arenaMap.walls) : [],
            ), wall => wall.id, wall => div({
              class: "debug-hitbox hitbox-wall",
              "data-hitbox": wall.key,
              style: wall.derive(() => hitboxStyle(wall.value)),
            })),
            hitboxContext.keyed(hitboxContext.bind.sceneEntities, entity => entity.id, entity => div({
              class: entity.derive(() => `debug-hitbox hitbox-${entity.value.kind}`),
              "data-hitbox": entity.item.id,
              style: entity.derive(() => hitboxStyle(entity.value)),
            }, entity.value.kind === "player" ? span({
              class: "hitbox-player-terrain",
              "data-terrain-hitbox": entity.item.id,
              style: { width: terrainHitboxSize, height: terrainHitboxSize },
            }) : null)),
          ),
        ),
        div({ class: "label-layer" },
          keyed(players, player => player.id, player => {
            const placement = () => combatNamePlacement(player.value);
            return div({
              class: player.derive(() => `player-label ${player.value.appearance}${player.value.eliminated ? " eliminated" : ""}`),
              "data-player-label": player.item.id,
            },
              span({
                class: "name-leader",
                "aria-hidden": "true",
                style: {
                  width: player.derive(() => `${placement().length}px`),
                  transform: player.derive(() => `translate(${placement().startX}px, ${placement().startY}px) rotate(${placement().angle}rad)`),
                },
              }),
              span({
                class: "player-name combat-player-name",
                dir: "auto",
                title: player.item.name,
                style: {
                  width: player.derive(() => `${combatLabelWidth(player.value.name)}px`),
                  transform: player.derive(() => `translate(${placement().x}px, ${placement().y}px) translate(-50%, -100%)`),
                },
              }, player.item.name,
                span({ class: "world-status" }, player.derive(() =>
                  player.value.eliminated ? "ELIMINATED"
                    : player.value.protected ? "PROTECTED" : "",
                )),
              ),
            );
          }),
        ),
      ),
    ),
    context.when(derive(state => gameplay(state) && !state.chatOpen), controls =>
      element("footer", { class: "arena-stage-controls", "aria-label": "Arena controls" },
        controls.when(controls.derive(() => localEliminated.value), () =>
          span({ class: "arena-spectate-status", role: "status" }, "Eliminated · Spectating"), () => [
            span(span({ class: "arena-keycap" }, controls.derive(state => partnerPlaying(state) ? "WASD" : "WASD / ↑↓←→")),
              span({ class: "arena-key-explanation" }, " Move")),
            span(span({ class: "arena-keycap" }, "Space"), span({ class: "arena-key-explanation" }, " Bomb")),
          ],
        ),
      ),
    ),
    context.when(derive(state => gameplay(state) && (import.meta.env.DEV || partnerPlaying(state))), tools =>
      element("details", { class: "arena-dev-controls" },
        element("summary", "Keyboard test"),
        div({ class: "arena-dev-content" },
          p(TESTING_DISCLAIMER),
          p(LOCAL_KEY_LINE),
          p(PARTNER_KEY_LINE),
          p({ role: "status" }, tools.derive(state => state.keyboardPartner?.detail ?? "")),
          import.meta.env.DEV ? p("H shows collision footprints. Cyan shows player contact. Amber shows terrain clearance.") : null,
        ),
      ),
    ),
    createArenaResults(context, commands),
    chat.overlay,
    chat.trigger,
  );
}

import { createDesertTerrain } from "../arena/desert-terrain.js";
import { hitboxShortcut, hitboxStyle, terrainHitboxSize } from "../arena/hitboxes.js";
import { gusIdleClass } from "../arena/gus-parade-idle.js";
import { walterIdleClass } from "../arena/walter-purity-idle.js";
import { jesseIdleClass } from "../arena/jesse-idle.js";
import { button, div, element, p, span, type KeyboardHandler, type ViewContext } from "Rel3c";
import { cellCenter, frameTransform, entityFrame, getPlayerSpritePosition } from "../arena/geometry.js";
import { COMBAT_PLAYER_ART_ORIGIN, combatPlayerTransform } from "../arena/combat-presentation.js";
import { combatNames } from "../arena/combat-names.js";
import { combatEntityClass, PICKUP_GLYPHS, PICKUP_LABELS, type FixtureEffect } from "../arena/combat-fixture.js";
import type { FixturePlayer, FixtureEntity, FixtureCell } from "../arena/fixture.js";
import { wallEntities } from "../arena/map-pieces.js";
import type { AuthoritativeOutcomeRecord } from "../../shared/protocol/match.js";
import type { RoomPlayerSummary } from "../session/lifecycle.js";
import { idleSpriteTransform, isWalterIdle } from "../arena/player-animation.js";
import type { splitKeyboardScope } from "../input/rel3c.js";
import type { KeyboardPartnerView } from "../state.js";
import type { ReplayReadiness } from "../replay/types.js";
import { PARTNER_KEY_LINE, TESTING_DISCLAIMER } from "../testing/same-keyboard.js";
import { createRoomChat, type RoomChatCommands, type RoomChatState } from "./room-chat.js";
import { createArenaResults } from "./arena-results.js";
import { createAbilityButton, type AbilityButtonState } from "./ability-button.js";
import { createVictoryScene, victoryScenePlaying, victoryWinner } from "../victory/scene.js";
import { victoryCamera } from "../victory/camera.js";
import type { HelpTopic } from "./help-topics.js";
import type { GameMode } from "../../shared/game-mode.js";
import { arenaBoardStyle, bombReadout, createArenaHud, effectiveSpeedPercent, fitArenaViewport, rangeReadout } from "./arena-stage.js";
import { assetRoot } from "../local/mode.js";
import { createArenaMenu, type ArenaMenuCommands } from "./arena-menu.js";
import { isGameplayPaused, type ArenaMenuState, type PauseMenuState } from "./arena-menu-state.js";
import { bindingActions, displayKey, movementHint } from "../input/settings.js";
import { touchControls, touchEnabled, type TouchCommands } from "./touch.js";
import type { Direction } from "../input/controller.js";
import type { MatchEventState } from "../arena/match-events.js";
import { createArenaEventGround, createArenaEventSky } from "./arena-events.js";

export interface ArenaCommands extends RoomChatCommands, Pick<TouchCommands, "pad">, Omit<ArenaMenuCommands, "openChat"> {
  handleMenuKey: KeyboardHandler;
  /** False for someone who comes back to a match that is already running. */
  startsHere(): boolean;
  playAgain(): void;
  openReplay(): void;
  closeReplay(): void;
  leave(): void;
  skipVictory(): void;
  encore(): void;
  returnToLobby(): void;
}

export interface ArenaStateProps extends RoomChatState, AbilityButtonState {
  solo: boolean;
  gameMode?: GameMode | null;
  helpTopic: HelpTopic;
  padDirection: Direction;
  debugHitboxes?: boolean;
  layout: { width: number; height: number };
  playerId: string | null;
  players: readonly RoomPlayerSummary[];
  matchId: string | null;
  /** The lost connection is being brought back. */
  resuming: boolean;
  matchTime: string;
  matchEvent: MatchEventState;
  sceneEntities: FixtureEntity[];
  arenaMap: { settingId: string; columns: number; rows: number; walls: readonly string[]; artwork: boolean };
  outcome: AuthoritativeOutcomeRecord | null;
  arenaMenu: ArenaMenuState;
  pauseMenu: PauseMenuState;
  arenaFps: number;
  arenaShake: number;
  keyboardPartner?: KeyboardPartnerView;
  postMatch: {
    rematchStatus: "idle" | "pending" | "failed";
    rematchError: string | null;
    replayActive: boolean;
    replayReadiness: ReplayReadiness | null;
    stage: "scene" | "board";
    animateBoard: boolean;
    encores: number;
  };
}

const effectLabel = (effect: Pick<FixtureEffect, "effect" | "pickup">): string => {
  const item = effect.pickup ? PICKUP_LABELS[effect.pickup] : "upgrade";
  switch (effect.effect) {
    case "evidence": return effect.pickup ? `Crate holds ${item}` : "Empty crate";
    case "delivery": return `${item} arriving`;
    case "defuse": return "Bomb removed";
    case "smoke": return "The bomb was a fake";
    case "frost": return "Player slowed";
    case "activate": return "Ability used";
  }
};

const characterOrder = ["walter", "jesse", "mike", "hank", "gus", "saul", "tuco", "skyler"];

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
  const fit = context.computed(state => fitArenaViewport(state.layout, state.arenaMap, playerCount, touchEnabled));
  const chat = createRoomChat(context, commands, state =>
    !menuVisible(state) || (isGameplayPaused(state.pauseMenu) && (state.arenaMenu.page === null || state.arenaMenu.page === "main")));
  const arenaKey = import.meta.env.DEV ? hitboxShortcut(() => context.actions.toggleHitboxes!(), inputScope.onKey) : inputScope.onKey;
  const gameplay = (state: Pick<ArenaStateProps, "screen" | "connectionStatus">) =>
    state.screen === "arena" && state.connectionStatus === "open";
  const menuVisible = (state: Pick<ArenaStateProps, "screen" | "connectionStatus" | "arenaMenu" | "pauseMenu">) =>
    gameplay(state) && (state.arenaMenu.page !== null || isGameplayPaused(state.pauseMenu));
  const localPlayer = context.computed(state =>
    roster.value.find(player => player.id === state.playerId));
  const localEliminated = context.computed(() =>
    localPlayer.value?.eliminated === true);
  // Follows the winner until the players settle, then holds.
  const camera = context.computed(state => {
    if (!victoryScenePlaying(state)) return null;
    const winner = victoryWinner(state as ArenaStateProps);
    return victoryCamera(state.layout, fit.value, winner);
  });
  const partnerPlaying = (state: Pick<ArenaStateProps, "keyboardPartner">) => state.keyboardPartner?.status === "in_match";

  return div({
    class: "arena-screen-wrapper arena-fullscreen",
    "data-touch": derive(state => touchEnabled && gameplay(state) ? "true" : null),
    tabIndex: -1,
    "data-hud-layout": derive(() => fit.value.mode),
    "data-arena-map": derive(state => state.arenaMap.settingId),
    "data-match-event": derive(state => state.matchEvent.kind),
    "data-reduced-motion": derive(state => state.settings.display.reducedMotion ? "true" : null),
    "data-pause-phase": derive(state => state.pauseMenu.phase),
    "data-victory": derive(state => victoryScenePlaying(state) ? state.outcome?.kind === "winner" ? "winner" : "draw" : null),
    style: { "--arena-board-left": derive(() => `${fit.value.left}px`) },
    onKey: (key, event) => {
      if (victoryScenePlaying(context.state) && !context.state.chatOpen && key.type !== "reset") return;
      if (context.state.chatOpen && key.type !== "reset") {
        if (key.key === "Tab" && commands.handleMenuKey(key, event)) return;
        chat.handleKey(key, event);
        return;
      }
      if (commands.handleMenuKey(key, event)) return;
      if (chat.handleKey(key, event)) return;
      const fromBoard = event.target instanceof Element && event.target.closest("#match-arena") !== null;
      const state = context.state;
      if (key.type === "reset" || (fromBoard && gameplay(state) && !menuVisible(state))) {
        const boundToH = key.code === "KeyH" && bindingActions.some(action => state.settings.bindings[action].includes(key.code));
        (boundToH ? inputScope.onKey : arenaKey)(key, event);
      }
    },
  },
    createArenaHud(context, {
      players,
      fit: () => fit.value,
      time: state => state.matchTime,
      localPlayerId: state => state.playerId,
      connectedPlayer: (state, id) => id !== state.playerId || state.connectionStatus === "open",
      showAbilities: state => state.gameMode === "bad_blood" || state.abilityHud !== null,
      ariaHidden: state => state.postMatch.replayActive,
    }),
    element("section", {
      id: "match-arena",
      class: terrain.className,
      style: derive(() => ({ ...arenaBoardStyle(fit.value),
        ...(camera.value ? { "--camera-from": camera.value.from, "--camera-to": camera.value.to } : {}) })),
      tabIndex: derive(state => gameplay(state) && !menuVisible(state) ? 0 : -1),
      "aria-hidden": derive(state => state.postMatch.replayActive || menuVisible(state) ? "true" : null),
      on: inputScope.on,
      "aria-label": derive(state => `${state.arenaMap.columns} by ${state.arenaMap.rows} Bomberman arena`),
    },
      div({ class: derive(state => `arena-board-layers${state.arenaShake === 0 ? "" : state.arenaShake % 2 ? " shake-odd" : " shake-even"}`) },
        terrain.view,
        div({ class: "floor-layer", "aria-hidden": "true" },
          keyed(derive(state => arenaCells(state.arenaMap.columns, state.arenaMap.rows)), cell => cell.id, cell => div({
            class: cell.derive(() => `tile${cell.value.corner ? " corner" : ""}`),
            "data-cell": cell.item.id,
            style: { transform: cell.derive(() => frameTransform(cellCenter(cell.value.column, cell.value.row), "floor")) },
          })),
        ),
        createArenaEventGround(context, state => ({
          matchId: state.matchId,
          columns: state.arenaMap.columns,
          rows: state.arenaMap.rows,
          event: state.matchEvent,
        })),

        div({ class: "entity-layer" },
          keyed(context.bind.sceneEntities, entity => entity.id, entity => {
            const isPlayer = entity.value.kind === "player";
            return div({
              class: entity.derive(state => `${combatEntityClass(entity.value)}${isPlayer && entity.value.id === state.playerId ? " is-local" : ""}${isPlayer && entity.value.id === state.outcome?.winnerPlayerId ? " is-winner" : ""}`),
              "data-entity": entity.item.id,
              style: {
                transform: entity.derive(() => isPlayer ? combatPlayerTransform(entity.value) : frameTransform(entity.value, entityFrame(entity.value.kind))),
                transformOrigin: isPlayer ? COMBAT_PLAYER_ART_ORIGIN : null,
              },
              "data-combat": entity.derive(() => entity.value.kind === "bomb" || entity.value.kind === "flame" || entity.value.kind === "pickup" || entity.value.kind === "warning" || entity.value.kind === "effect" ? entity.value.kind : null),
              role: isPlayer || entity.value.kind === "wall" || entity.value.kind === "block" ? null : "img",
              "aria-label": entity.derive(() => entity.value.kind === "bomb" ? entity.value.ownFake ? "Your fake bomb" : entity.value.variant === "remote" ? "Remote bomb" : "Placed bomb"
                : entity.value.kind === "effect" ? effectLabel(entity.value)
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
                ? PICKUP_GLYPHS[entity.value.pickup] : "")));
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
        combatNames(context, () => roster.value, state => state.playerId),
      ),
    ),
    createArenaEventSky(context, state => state.matchEvent),
    commands.startsHere() ? context.when(derive(state => state.screen === "arena"), () => p({ class: "arena-go", "aria-hidden": "true" }, "GO!")) : null,
    touchEnabled ? context.when(derive(state => gameplay(state) && !state.chatOpen && !menuVisible(state) && !localEliminated.value),
      pad => touchControls(commands, pad.derive(s => s.padDirection), true,
        events => createAbilityButton(pad, events),
        pad.derive(() => bombReadout(localPlayer.value?.upgrades).text))) : null,
    context.when(derive(state => gameplay(state) && !state.chatOpen && !menuVisible(state)), controls =>
      element("footer", { class: "arena-stage-controls", "aria-label": "Arena controls" },
        controls.when(controls.derive(() => localEliminated.value), () =>
          span({ class: "arena-spectate-status", role: "status" }, "Eliminated · Spectating"), playing => [
          !touchEnabled ? playing.when(playing.derive(() => localPlayer.value !== undefined), loadout =>
            div({ class: "arena-local-loadout", "aria-label": "Your current upgrades" },
              span({
                class: loadout.derive(() => `arena-loadout-item${bombReadout(localPlayer.value?.upgrades).ready === 0 ? " is-empty" : ""}`),
                title: loadout.derive(() => {
                  const b = bombReadout(localPlayer.value?.upgrades);
                  return `Bombs ready: ${b.ready} of ${b.capacity}`;
                }),
              },
                element("img", { src: `${assetRoot}hud/bomb.svg`, alt: "", width: 15, height: 15, draggable: false }),
                span({ class: "arena-loadout-label" }, "Bombs"),
                span({ class: "arena-loadout-pips", "aria-hidden": "true" }, [0, 1, 2, 3].map(slot =>
                  span({
                    class: loadout.derive(() => {
                      const b = bombReadout(localPlayer.value?.upgrades);
                      if (slot >= b.capacity) return "arena-loadout-pip is-hidden";
                      return slot < b.ready ? "arena-loadout-pip is-ready" : "arena-loadout-pip is-placed";
                    }),
                  }))),
                span({ class: "arena-loadout-val" }, loadout.derive(() => bombReadout(localPlayer.value?.upgrades).text)),
              ),
              span({
                class: loadout.derive(() => `arena-loadout-item${localPlayer.value?.surging ? " is-boosted" : ""}`),
                title: loadout.derive(() => `Blast range: ${rangeReadout(localPlayer.value?.upgrades, localPlayer.value?.surging).range} tiles`),
              },
                element("img", { src: `${assetRoot}hud/flame.svg`, alt: "", width: 15, height: 15, draggable: false }),
                span({ class: "arena-loadout-label" }, "Range"),
                span({ class: "arena-loadout-val" }, loadout.derive(() => rangeReadout(localPlayer.value?.upgrades, localPlayer.value?.surging).text)),
              ),
              span({
                class: loadout.derive(() => `arena-loadout-item is-${localPlayer.value ? effectiveSpeedPercent(localPlayer.value).tone : "base"}`),
                title: loadout.derive(() => `Move speed: ${localPlayer.value ? effectiveSpeedPercent(localPlayer.value).text : "100%"}`),
              },
                element("img", { src: `${assetRoot}hud/speed.svg`, alt: "", width: 15, height: 15, draggable: false }),
                span({ class: "arena-loadout-label" }, "Speed"),
                span({ class: "arena-loadout-val" }, loadout.derive(() => localPlayer.value ? effectiveSpeedPercent(localPlayer.value).text : "100%")),
              ),
            )) : null,
          playing.when(playing.derive(state => !touchEnabled && state.settings.display.showHints), hints => [
            span(span({ class: "arena-keycap" }, hints.derive(state => movementHint(state.settings, partnerPlaying(state)))),
              span({ class: "arena-key-explanation" }, " Move")),
            span(span({ class: "arena-keycap" }, hints.derive(state => displayKey(state.settings.bindings.bomb[0]!))),
              span({ class: "arena-key-explanation" }, " Bomb")),
          ]),
        ]),
        touchEnabled ? null : createAbilityButton(controls),
        button({ type: "button", class: "arena-menu-shortcut", "aria-keyshortcuts": "Escape", onClick: () => commands.showMenu("main") },
          touchEnabled ? null : span({ class: "arena-keycap" }, "Esc"), " Menu"),
      ),
    ),
    context.when(derive(state => gameplay(state) && state.settings.display.showFps), stats =>
      element("output", { class: "arena-fps", "aria-label": "Rendering frame rate", "aria-live": "off" },
        stats.derive(state => state.arenaFps ? `${state.arenaFps} FPS` : "FPS —")),
    ),
    context.when(derive(state => gameplay(state) && !menuVisible(state) && (import.meta.env.DEV || partnerPlaying(state))), tools =>
      element("details", { class: "arena-dev-controls" },
        element("summary", "Keyboard test"),
        div({ class: "arena-dev-content" },
          p(TESTING_DISCLAIMER),
          p(tools.derive(state => `You: ${movementHint(state.settings, partnerPlaying(state))} move, ${displayKey(state.settings.bindings.bomb[0]!)} bomb`)),
          p(PARTNER_KEY_LINE),
          p({ role: "status" }, tools.derive(state => state.keyboardPartner?.detail ?? "")),
          import.meta.env.DEV ? p("H shows collision footprints. Cyan shows player contact. Amber shows terrain clearance.") : null,
        ),
      ),
    ),
    createVictoryScene(context, () => fit.value, commands.skipVictory),
    createArenaResults(context, commands),
    createArenaMenu(context, { ...commands, openChat: chat.openChat }),
    chat.overlay,
    chat.trigger,
  );
}

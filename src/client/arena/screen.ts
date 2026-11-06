import { createDesertTerrain } from './desert-terrain.js';
import { piecesPreview } from './map-pieces.js';
import { hitboxShortcut, hitboxStyle } from "./hitboxes.js";
import { gusIdleClass } from "./gus-parade-idle.js";
import { walterIdleClass } from "./walter-purity-idle.js";
import { jesseIdleClass } from "./jesse-idle.js";
import { button, div, element, input as textInput, label, p, span } from "Rel3c";
import { cellCenter, compareDepth, fitStage, frameTransform, entityFrame, namePlacement, getPlayerSpritePosition } from "./geometry.js";
import { createMatchClock, createMatchTools } from "./match-tools.js";
import { createCombatTools } from "./combat-tools.js";
import { PICKUP_GLYPHS, PICKUP_LABELS } from "./combat-fixture.js";
import type { FixturePlayer } from "./fixture.js";
import { fixtureSchema, type FixtureContext } from "./state.js";
import { artAppearance, artBackground, artBackgroundSize } from "./art-review.js";
import { idleSpriteTransform, isWalterIdle } from "./player-animation.js";
import type { InputFixture } from "./input-fixture.js";
import { replayStore } from "../replay/store.js";
import { ReplayPlayer } from "../replay/player.js";
import { formatRemainingTime } from "./match-fixture.js";
import { authoritativeMatchSchema } from "../replay/match-schema.js";
import { createReplayArenaView } from "../replay/view.js";
import type { AuthoritativeMatchConsumer } from "./match-consumer.js";

export function createScreen({ context, commands, input, matchConsumer, typographySample = false }: {
  context: FixtureContext;
  commands: { toggleSample: () => void; togglePlayers: () => void };
  input: InputFixture;
  matchConsumer?: AuthoritativeMatchConsumer | undefined;
  typographySample?: boolean;
}) {
  const { bind, derive, keyed } = context;
  const piecesMap = piecesPreview();
  const terrain = createDesertTerrain(context, state => ({
    settingId:'super_meth_lab', columns:13, rows:11, entities:state.scene.entities,
  }));
  const fit = context.computed(state => {
    const { width, height } = state.layout;
    const small = width < 1024 || height < 576;
    // Below target, leave an unscaled message band outside the whole stage.
    const noticeHeight = small ? 64 : 0;
    const fitted = fitStage(width, Math.max(0, height - noticeHeight));
    return { ...fitted, top: fitted.top + noticeHeight, small };
  });
  const players = derive(state => {
    const roster = state.scene.entities.filter(
      (entity): entity is FixturePlayer => entity.kind === "player",
    );
    // The crowd sample deliberately reorders entity data; keep its HUD identity
    // locations steady while the separate world list follows ground depth.
    const order = ["walter", "jesse", "mike", "hank", "gus"];
    return state.fixtureMode === "four"
      ? roster.sort((a, b) => order.indexOf(a.appearance) - order.indexOf(b.appearance))
      : roster;
  });

  let activePlayer: ReplayPlayer | null = null;
  const getOrCreatePlayer = (): ReplayPlayer | null => {
    const replay = replayStore.getActiveReplay();
    if (!replay) return null;
    if (!activePlayer || activePlayer.getPlaybackStatus() === "disposed") {
      activePlayer = new ReplayPlayer({
        storedReplay: replay,
        schema: authoritativeMatchSchema,
        view: createReplayArenaView,
      });
    }
    const host = typeof document !== "undefined" ? document.getElementById("replay-stage-host") : null;
    if (host && activePlayer && !activePlayer.isMounted()) {
      activePlayer.mount(host);
    }
    return activePlayer;
  };

  context.onDispose(() => {
    if (activePlayer) {
      activePlayer.dispose();
      activePlayer = null;
    }
  });

  return element("main", { class: "fixture-shell" },
    div({
      class: derive(state => `design-stage${state.fixtureMode === "four" ? " four-player" : ""}${state.combat.enabled ? " combat-enabled" : ""}${state.matchSample.enabled ? " match-enabled" : ""}`),
      style: {
        transform: derive(() => `translate(${fit.value.left}px, ${fit.value.top}px) scale(${fit.value.scale})`),
        visibility: derive(() => fit.value.scale > 0 ? "visible" : "hidden"),
      },
    },
    element("header", { class: "hud" },
      div({ class: "brand" },
        element("h1", "Bombing Bad"),
        context.when(bind.matchSample.enabled, child => createMatchClock(child), () =>
          p({ class: "eyebrow" }, "ARENA DISPLAY / DEVELOPMENT FIXTURE")),
      ),
      div({ class: "roster", "aria-label": "Example players" },
        keyed(players, player => player.id, player => div({ class: player.derive(() => `player-card${player.value.eliminated ? " eliminated" : ""}${player.value.protected ? " protected" : ""}`), "data-player-card": player.item.id },
          span({ class: player.derive(() => `identity ${player.value.appearance}`), "aria-hidden": "true" }),
          div({ class: "card-text" },
            span({ class: "card-name", dir: "auto" }, player.item.name),
            p({ class: "card-details" }, span({ class: "card-character" }, player.item.character), " · ",
              span({ class: "lives", role: "img", "aria-label": player.derive(() => `${player.value.lives} example lives`) },
                [0, 1, 2].map(slot => span({
                  class: player.derive(() => `life-slot ${slot < player.value.lives ? "full" : "empty"}`),
                  "aria-hidden": "true",
                }, player.derive(() => slot < player.value.lives ? "♥" : "♡"))),
              ),
            ),
            div({
              class: "card-upgrades",
              "aria-label": player.derive(() => {
                const u = player.value.upgrades ?? { bombCapacity: 1, placedBombs: 0, flameRange: 1, speedLevel: 0 };
                return `Equipment: ${u.placedBombs} of ${u.bombCapacity} bombs placed, flame range ${u.flameRange}, speed level ${u.speedLevel}`;
              }),
            },
              span({ class: "upgrade-stat bomb-stat", title: "Placed bombs / capacity" },
                span({ class: "upgrade-badge bomb-badge", "aria-hidden": "true" }, "B"),
                span({ class: "upgrade-value" }, player.derive(() => {
                  const u = player.value.upgrades ?? { bombCapacity: 1, placedBombs: 0 };
                  return `${u.placedBombs}/${u.bombCapacity}`;
                })),
              ),
              span({ class: "upgrade-stat range-stat", title: "Flame range" },
                span({ class: "upgrade-badge range-badge", "aria-hidden": "true" }, "R"),
                span({ class: "upgrade-value" }, player.derive(() => {
                  const u = player.value.upgrades ?? { flameRange: 1 };
                  return `${u.flameRange}`;
                })),
              ),
              span({ class: "upgrade-stat speed-stat", title: "Speed level" },
                span({ class: "upgrade-badge speed-badge", "aria-hidden": "true" }, "S"),
                span({ class: "upgrade-value" }, player.derive(() => {
                  const u = player.value.upgrades ?? { speedLevel: 0 };
                  return `+${u.speedLevel * 15}%`;
                })),
              ),
            ),
            p({ class: "combat-player-status" }, player.derive(() => context.state.matchSample.enabled && context.state.matchSample.data.final
              ? `${player.value.lives}/3 final lives${player.value.eliminated ? " · OUT" : ""}`
              : player.value.eliminated ? "ELIMINATED" : player.value.protected ? "PROTECTED" : "ACTIVE")),
          ),
        )),
      ),
    ),
    button({
      class: "fixture-switch", type: "button", onClick: commands.togglePlayers,
      "aria-pressed": derive(state => state.fixtureMode === "four" ? "true" : "false"),
    }, derive(state => state.fixtureMode === "two" ? "Show four players" : "Show two players")),
    button({ class: "combat-toggle", type: "button", onClick: () => context.actions.toggleCombatSamples(),
      "aria-pressed": derive(state => String(state.combat.enabled)) },
      derive(state => state.combat.enabled ? "Hide combat samples" : "Show combat samples")),
    button({ class: "match-toggle", type: "button", onClick: () => context.actions.toggleMatchSamples(),
      "aria-pressed": derive(state => String(state.matchSample.enabled)) },
      derive(state => state.matchSample.enabled ? "Hide match samples" : "Show match samples")),
    piecesMap ? div({ class: "map-pieces-tools" },
      button({ type: "button", onClick: () => context.actions.randomPiecesLayout(piecesMap) }, "Random layout"),
      element("a", { href: `/?fixture=arena&mapArt=${piecesMap}${new URLSearchParams(window.location.search).get("grid") === "1" ? "" : "&grid=1"}` },
        "Toggle grid"),
    ) : null,
    typographySample ? element("section", { class: "typography-sample", "aria-label": "Development typography sample" },
      p({ class: "typography-caption" }, "Development typography sample"),
      div({ class: "timer-samples" },
        ["05:00", "00:00"].map(value => div({ class: "timer-example" },
          p({ class: "timer-label" }, "Static example"),
          span({ class: "timer-digits", dir: "ltr" }, value),
        )),
      ),
      p({ class: "typography-caption" }, "Fixed text only · no match clock"),
    ) : null,
    element("section", {
      class: terrain.className, tabIndex: 0, ...input.scope,
      onKey: hitboxShortcut(() => context.actions.toggleHitboxes(), input.scope.onKey),
      "aria-label": "13 by 11 development arena", "aria-describedby": "input-help",
    },
      div({ class: "arena-caption" },
        span({ class: "eyebrow" }, "LOCAL GEOMETRY SAMPLE"),
        p(derive(state => `13 × 11 tiles · ${state.fixtureMode === "two" ? "two" : "four"} example players`)),
        div({ class: "legend" },
          p(span({ class: "swatch wall" }), "Wall"),
          p(span({ class: "swatch block" }), "Block"),
          p(span({ class: "swatch corner" }), "Corner marker"),
        ),
      ),
      terrain.view,
      div({ class: "floor-layer", "aria-hidden": "true" },
        keyed(bind.scene.cells, cell => cell.id, cell => div({
          class: cell.derive(() => `tile${cell.value.corner ? " corner" : ""}`),
          "data-cell": cell.item.id,
          style: { transform: cell.derive(() => frameTransform(cellCenter(cell.value.column, cell.value.row), "floor")) },
        })),
      ),
      div({ class: "entity-layer" },
        keyed(derive(state => [...state.scene.entities].sort(compareDepth)), entity => entity.id, entity => {
          const isPlayer = entity.value.kind === "player";
          const review = () => context.state.artReview && entity.value.kind === "player"
            && entity.value.appearance === artAppearance(context.state.artReview.version)
            ? context.state.artReview : null;
          return div({
            class: entity.derive(() => entity.value.kind === "player"
              ? `entity player ${entity.value.appearance}${entity.value.protected ? " protected" : ""}${entity.value.eliminated ? " eliminated" : ""}`
              : entity.value.kind === "wall" || entity.value.kind === "block" ? `entity obstacle ${entity.value.kind}`
              : `entity combat-entity ${entity.value.kind}${entity.value.kind === "pickup" ? ` ${entity.value.pickup}` : ""}`),
            "data-entity": entity.item.id,
            style: { transform: entity.derive(() => frameTransform(entity.value, entityFrame(entity.value.kind))) },
            "data-combat": entity.derive(() => entity.value.kind === "bomb" || entity.value.kind === "flame" || entity.value.kind === "pickup" ? entity.value.kind : null),
            role: isPlayer || entity.value.kind === "wall" || entity.value.kind === "block" ? null : "img",
            "aria-label": entity.derive(() => entity.value.kind === "bomb" ? "Development placed bomb"
              : entity.value.kind === "flame" ? "Development hazardous flame cell"
              : entity.value.kind === "pickup" ? `Development pickup: ${PICKUP_LABELS[entity.value.pickup]}` : null),
            "aria-hidden": entity.value.kind === "wall" || entity.value.kind === "block" ? "true" : null,
          }, isPlayer ? [
            div({ class: "player-shadow", "aria-hidden": "true" }),
            div({
              class: entity.derive(() => {
                const upper = isWalterIdle(entity.value as FixturePlayer) && review()?.pose !== "walk" ? " walter-idle-upper" : "";
                if (review()) {
                  return `player-body ${artAppearance(review()!.version)}-review-sprite review-${review()!.version} review-${review()!.pose}${upper}`;
                }
                const p = entity.value as FixturePlayer;
                const isMoving = Boolean(p.moving);
                return `player-body player-sprite ${isMoving ? "walk" : "idle"}${jesseIdleClass(p)}${walterIdleClass(p)}${gusIdleClass(p)}${upper}`;
              }),
              "aria-hidden": "true",
              style: {
                "--idle-breath-transform": entity.derive(() => idleSpriteTransform(entity.value as FixturePlayer)),
                backgroundPosition: entity.derive(() => {
                  if (review()) return artBackground(review()!);
                  return getPlayerSpritePosition(entity.value as FixturePlayer);
                }),
                backgroundSize: entity.derive(() => review() ? artBackgroundSize(review()!) : null),
              },
            }),
            div({ class: "player-body walter-idle-feet", "aria-hidden": "true", style: {
              display: entity.derive(() => isWalterIdle(entity.value as FixturePlayer) && review()?.pose !== "walk" ? "block" : "none"),
              backgroundPosition: entity.derive(() => getPlayerSpritePosition({
                facing: review()?.facing ?? (entity.value as FixturePlayer).facing,
              })),
            } }),
            div({ class: "ground-anchor", "aria-hidden": "true" }),
          ] : entity.value.kind === "wall" || entity.value.kind === "block" ? div({ class: "obstacle-shape" })
            : span({ class: "combat-glyph", "aria-hidden": "true" }, entity.derive(() => entity.value.kind === "pickup"
              ? PICKUP_GLYPHS[entity.value.pickup] : entity.value.kind === "flame" ? "!" : "B")));
        }),
      ),
      div({ class: "hitbox-layer", "aria-hidden": "true", style: {
        display: derive(state => state.debugHitboxes ? "block" : "none"),
      } },
        keyed(derive(state => state.scene.entities), entity => entity.id, entity => div({
          class: entity.derive(() => `debug-hitbox hitbox-${entity.value.kind}`),
          "data-hitbox": entity.item.id,
          style: entity.derive(() => hitboxStyle(entity.value)),
        })),
      ),
      div({ class: "label-layer" },
        keyed(players, player => player.id, player => {
          const placement = () => namePlacement(player.value, player.value.nameOffset);
          return div({ class: player.derive(() => `player-label ${player.value.appearance}${player.value.eliminated ? " eliminated" : ""}`), "data-player-label": player.item.id },
            span({ class: "name-leader", "aria-hidden": "true", style: {
              width: player.derive(() => `${placement().length}px`),
              transform: player.derive(() => `translate(${placement().startX}px, ${placement().startY}px) rotate(${placement().angle}rad)`),
            } }),
            span({ class: "player-name", dir: "auto", style: {
              transform: player.derive(() => `translate(${placement().x}px, ${placement().y}px) translate(-50%, -100%)`),
            } }, player.item.name,
              span({ class: "world-status" }, player.derive(() => player.value.eliminated ? "ELIMINATED"
                : player.value.protected ? "PROTECTED" : ""))),
          );
        }),
      ),
      context.when(derive(state => state.artReview !== null), () =>
        p({ class: "art-review-notice" }, derive(state =>
          `${artAppearance(state.artReview!.version) === "jesse" ? "Jesse" : "Walter"} sample ${state.artReview!.version} · ${state.artReview!.pose}/${state.artReview!.facing} · review candidate, not final art`))),
    ),
    element("section", { class: "side-panel", role: "complementary", "aria-label": "Reserved chat space and fixture tools" },
      div({ class: "chat-reservation" },
        label({ htmlFor: "mock-chat" }, "Mock text / chat input"),
        textInput({ id: "mock-chat", dir: "auto", type: "text", maxLength: 200, placeholder: "Type safely here", on: { focus: input.commands.textFocus } }),
        p({ class: "fixture-notice" }, "Local text only · 288 px reserved"),
      ),
      context.when(bind.matchSample.enabled, child => createMatchTools(child), () =>
      context.when(bind.combat.enabled, child => createCombatTools(child), () => div({ class: "input-tools" },
        p({ class: "eyebrow" }, "DEVELOPMENT INPUT FIXTURE"),
        element("h2", "Mock intentions"),
        p({ id: "input-help", class: "fixture-notice" }, "Click the arena. WASD / arrows: direction. Space: bomb intention. H: Toggle hitboxes."),
        p({ class: "input-direction" }, "Direction: ", bind.input.direction),
        p({ class: "input-status" }, derive(state => `Input target ${state.input.destination} · ${state.input.focused ? "focused" : "unfocused"} · seq ${state.input.inputSeq}`)),
        p({ class: "input-counts" },
          span({ class: "movement-count" }, derive(state => `Movement intentions delivered: ${state.input.moveCount}`)),
          span({ class: "bomb-count" }, derive(state => `Bomb presses: ${state.input.bombCount}`)),
        ),
        p({ class: "input-last" }, bind.input.last),
        div({ class: "mock-buttons" },
          button({ type: "button", onClick: input.commands.toggleEnabled }, derive(state => state.input.enabled ? "Disable" : "Enable")),
          button({ type: "button", onClick: input.commands.toggleCombat }, derive(state => `Combat: ${state.input.combat ? "on" : "off"}`)),
          button({ type: "button", onClick: input.commands.toggleUsable }, derive(state => `Usable: ${state.input.usable ? "yes" : "no"}`)),
          button({ type: "button", onClick: input.commands.replaceDestination }, "Input target A/B"),
        ),
        p({ class: "fixture-notice" }, "Mock delivery only."),
      ))),
      div({ class: "fixture-tools" },
        button({ type: "button", onClick: commands.toggleSample },
          derive(state => state.updated ? "Reset sample" : "Apply sample update")),
        p({ class: "sample-status", "aria-live": "polite" },
          derive(state => state.combat.enabled || state.matchSample.enabled
            ? state.updated ? state.fixtureMode === "four" ? "Geometry B · crowd" : "Geometry B · positions" : "Geometry A · corners"
            : state.updated
            ? state.fixtureMode === "four" ? "Sample B · crowd + lives" : "Sample B · positions + lives"
            : "Sample A · corner positions")),
        p({ class: "fixture-notice" }, "Development geometry / data only."),
      ),
    )),
    context.when(derive(() => fit.value.small && fit.value.scale > 0), () =>
      p({ class: "size-suggestion", role: "status" }, "For clearer text, enlarge the window or use fullscreen. Target: 1024 × 576 or larger.")),
    context.when(bind.postMatch.replayActive, () => {
      context.schedule("frame", () => {
        getOrCreatePlayer();
      });
      return element("section", {
        class: "replay-overlay",
        role: "dialog",
        "aria-modal": "true",
        "aria-label": "Offline match replay viewer",
      },
        div({ class: "replay-container" },
          div({ class: "replay-header" },
            div({ class: "replay-title-group" },
              element("h2", { class: "replay-title" },
                derive(() => replayStore.getAvailability().isPartial ? "Partial Match Replay" : "Match Replay")),
              p({ class: "replay-meta" },
                derive(() => {
                  const avail = replayStore.getAvailability();
                  if (!avail.replay) return "No replay loaded.";
                  const dur = formatRemainingTime(avail.replay.capturedDurationMs);
                  if (avail.isPartial) {
                    return `Recorded portion (${dur} remaining) · Truncated by limit: ${avail.reason ?? "unknown"}`;
                  }
                  return `Complete match capture · ${avail.replay.finalHeading ?? "Finished"} · Offline playback`;
                })),
            ),
            div({ class: "replay-controls", "aria-label": "Replay playback controls" },
              button({
                type: "button",
                class: "replay-btn replay-play-btn",
                "aria-label": "Play or pause replay",
                onClick: () => {
                  const p = getOrCreatePlayer();
                  if (!p) return;
                  if (p.getPlaybackStatus() === "playing") p.pause();
                  else p.play();
                },
              }, "Play / Pause"),
              button({
                type: "button",
                class: "replay-btn replay-restart-btn",
                "aria-label": "Restart replay",
                onClick: () => {
                  const p = getOrCreatePlayer();
                  p?.restart();
                },
              }, "Restart"),
              button({
                type: "button",
                class: "replay-btn replay-back-btn",
                "aria-label": "Back to results",
                onClick: () => {
                  if (activePlayer) {
                    activePlayer.dispose();
                    activePlayer = null;
                  }
                  context.actions.closeReplay();
                },
              }, "Back to results"),
            ),
          ),
          div({
            class: "replay-stage-host",
            id: "replay-stage-host",
            "aria-label": "Replay arena stage host",
          }),
          p({ class: "fixture-notice replay-notice" },
            "Live playback controls sit outside the replay app's suppressed event handlers. Offline playback sends no game requests."),
        ),
      );
    }),
  );
}

import { button, div, element, input as textInput, label, p, span } from "Rel3c";
import { cellCenter, compareDepth, fitStage, frameTransform, namePlacement } from "./geometry.js";
import type { FixturePlayer } from "./fixture.js";
import type { FixtureContext } from "./state.js";
import type { InputFixture } from "./input-fixture.js";

export function createScreen({ context, commands, input }: {
  context: FixtureContext;
  commands: { toggleSample: () => void; togglePlayers: () => void };
  input: InputFixture;
}) {
  const { bind, derive, keyed } = context;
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
    const order = ["walter", "jesse", "hank", "gus"];
    return state.fixtureMode === "four"
      ? roster.sort((a, b) => order.indexOf(a.appearance) - order.indexOf(b.appearance))
      : roster;
  });

  return element("main", { class: "fixture-shell" },
    div({
      class: derive(state => `design-stage${state.fixtureMode === "four" ? " four-player" : ""}`),
      style: {
        transform: derive(() => `translate(${fit.value.left}px, ${fit.value.top}px) scale(${fit.value.scale})`),
        visibility: derive(() => fit.value.scale > 0 ? "visible" : "hidden"),
      },
    },
    element("header", { class: "hud" },
      div({ class: "brand" },
        element("h1", "Bombing Bad"),
        p({ class: "eyebrow" }, "ARENA DISPLAY / DEVELOPMENT FIXTURE"),
      ),
      div({ class: "roster", "aria-label": "Example players" },
        keyed(players, player => player.id, player => div({ class: "player-card", "data-player-card": player.item.id },
          span({ class: player.derive(() => `identity ${player.value.appearance}`), "aria-hidden": "true" }),
          div(
            span({ class: "card-name", dir: "auto" }, player.item.name),
            p({ class: "card-details" }, span({ class: "card-character" }, player.item.character), " · ",
              span({ class: "lives", role: "img", "aria-label": player.derive(() => `${player.value.lives} example lives`) },
                [0, 1, 2].map(slot => span({
                  class: player.derive(() => `life-slot ${slot < player.value.lives ? "full" : "empty"}`),
                  "aria-hidden": "true",
                }, player.derive(() => slot < player.value.lives ? "♥" : "♡"))),
              ),
            ),
          ),
        )),
      ),
    ),
    button({
      class: "fixture-switch", type: "button", onClick: commands.togglePlayers,
      "aria-pressed": derive(state => state.fixtureMode === "four" ? "true" : "false"),
    }, derive(state => state.fixtureMode === "two" ? "Show four players" : "Show two players")),
    element("section", {
      class: "arena", tabIndex: 0, ...input.scope,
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
          return div({
            class: entity.derive(() => entity.value.kind === "player"
              ? `entity player ${entity.value.appearance}` : `entity obstacle ${entity.value.kind}`),
            "data-entity": entity.item.id,
            style: { transform: entity.derive(() => frameTransform(entity.value, isPlayer ? "player" : "obstacle")) },
            "aria-hidden": isPlayer ? null : "true",
          }, isPlayer ? [
            div({ class: "player-shadow", "aria-hidden": "true" }),
            div({ class: "player-body", "aria-hidden": "true" }),
            div({ class: "ground-anchor", "aria-hidden": "true" }),
          ] : div({ class: "obstacle-shape" }));
        }),
      ),
      div({ class: "label-layer" },
        keyed(players, player => player.id, player => {
          const placement = () => namePlacement(player.value, player.value.nameOffset);
          return div({ class: player.derive(() => `player-label ${player.value.appearance}`), "data-player-label": player.item.id },
            span({ class: "name-leader", "aria-hidden": "true", style: {
              width: player.derive(() => `${placement().length}px`),
              transform: player.derive(() => `translate(${placement().startX}px, ${placement().startY}px) rotate(${placement().angle}rad)`),
            } }),
            span({ class: "player-name", dir: "auto", style: {
              transform: player.derive(() => `translate(${placement().x}px, ${placement().y}px) translate(-50%, -100%)`),
            } }, player.item.name),
          );
        }),
      ),
    ),
    element("section", { class: "side-panel", role: "complementary", "aria-label": "Reserved chat space and fixture tools" },
      div({ class: "chat-reservation" },
        label({ htmlFor: "mock-chat" }, "Mock text / chat input"),
        textInput({ id: "mock-chat", type: "text", maxLength: 200, placeholder: "Type safely here", on: { focus: input.commands.textFocus } }),
        p({ class: "fixture-notice" }, "Local text only · 288 px reserved"),
      ),
      div({ class: "input-tools" },
        p({ class: "eyebrow" }, "DEVELOPMENT INPUT FIXTURE"),
        element("h2", "Mock intentions"),
        p({ id: "input-help", class: "fixture-notice" }, "Click the arena. WASD / arrows: direction. Space: bomb intention."),
        p({ class: "input-direction" }, "Direction: ", bind.input.direction),
        p({ class: "input-status" }, derive(state => `Input target ${state.input.destination} · ${state.input.focused ? "focused" : "unfocused"}`)),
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
      ),
      div({ class: "fixture-tools" },
        button({ type: "button", onClick: commands.toggleSample },
          derive(state => state.updated ? "Reset sample" : "Apply sample update")),
        p({ class: "sample-status", "aria-live": "polite" },
          derive(state => state.updated
            ? state.fixtureMode === "four" ? "Sample B · crowd + lives" : "Sample B · positions + lives"
            : "Sample A · corner positions")),
        p({ class: "fixture-notice" }, "Development geometry / data only."),
      ),
    )),
    context.when(derive(() => fit.value.small && fit.value.scale > 0), () =>
      p({ class: "size-suggestion", role: "status" }, "For clearer text, enlarge the window or use fullscreen. Target: 1024 × 576 or larger.")),
  );
}

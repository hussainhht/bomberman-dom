import { button, div, element, input as textInput, label, p, span } from "Rel3c";
import { cellCenter, compareDepth, fitStage, frameTransform } from "./geometry.js";
import type { FixturePlayer } from "./fixture.js";
import type { FixtureContext } from "./state.js";
import type { InputFixture } from "./input-fixture.js";

export function createScreen({ context, commands, input }: {
  context: FixtureContext;
  commands: { toggleSample: () => void };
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
  const players = derive(state => state.scene.entities.filter(
    (entity): entity is FixturePlayer => entity.kind === "player",
  ));

  return element("main", { class: "fixture-shell" },
    div({
      class: "design-stage",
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
        keyed(players, player => player.id, player => div({ class: "player-card" },
          span({ class: player.derive(() => `identity ${player.value.appearance}`), "aria-hidden": "true" }),
          div(
            span({ class: "card-name", dir: "auto" }, player.item.name),
            p({ class: "card-details" }, player.item.character, " · ",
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
    element("section", {
      class: "arena", tabIndex: 0, ...input.scope,
      "aria-label": "13 by 11 development arena", "aria-describedby": "input-help",
    },
      div({ class: "arena-caption" },
        span({ class: "eyebrow" }, "LOCAL GEOMETRY SAMPLE"),
        p("13 × 11 tiles · two example players"),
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
            span({ class: "player-name", dir: "auto" },
              entity.derive(() => entity.value.kind === "player" ? entity.value.name : "")),
            div({ class: "player-shadow", "aria-hidden": "true" }),
            div({ class: "player-body", "aria-hidden": "true" }),
            div({ class: "ground-anchor", "aria-hidden": "true" }),
          ] : div({ class: "obstacle-shape" }));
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
        p({ class: "input-status" }, derive(state => `${state.input.destination} · ${state.input.focused ? "focused" : "unfocused"}`)),
        p({ class: "input-counts" }, derive(state => `Moves ${state.input.moveCount} · Bomb presses ${state.input.bombCount}`)),
        p({ class: "input-last" }, bind.input.last),
        div({ class: "mock-buttons" },
          button({ type: "button", onClick: input.commands.toggleEnabled }, derive(state => state.input.enabled ? "Disable" : "Enable")),
          button({ type: "button", onClick: input.commands.toggleCombat }, derive(state => `Combat: ${state.input.combat ? "on" : "off"}`)),
          button({ type: "button", onClick: input.commands.toggleUsable }, derive(state => `Usable: ${state.input.usable ? "yes" : "no"}`)),
          button({ type: "button", onClick: input.commands.replaceDestination }, "Swap A/B"),
        ),
        p({ class: "fixture-notice" }, "Mock delivery only."),
      ),
      div({ class: "fixture-tools" },
        button({ type: "button", onClick: commands.toggleSample },
          derive(state => state.updated ? "Reset sample" : "Apply sample update")),
        p({ class: "sample-status", "aria-live": "polite" },
          derive(state => state.updated ? "Sample B · positions + lives" : "Sample A · corner positions")),
        p({ class: "fixture-notice" }, "Development geometry / data only."),
      ),
    )),
    context.when(derive(() => fit.value.small && fit.value.scale > 0), () =>
      p({ class: "size-suggestion", role: "status" }, "For clearer text, enlarge the window or use fullscreen. Target: 1024 × 576 or larger.")),
  );
}

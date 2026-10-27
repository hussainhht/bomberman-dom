import { button, div, element, p } from "Rel3c";
import { COMBAT_STAGES } from "./combat-fixture.js";
import type { FixtureContext } from "./state.js";

// Normal UI events and text bindings remain owned by the Rel3c child scope.
export function createCombatTools(context: FixtureContext) {
  const { bind, derive, actions } = context;
  return div({ class: "combat-tools" },
    p({ class: "eyebrow" }, "LOCAL COMBAT DATA"),
    element("h2", "Combat samples"),
    p({ class: "combat-stage", "aria-live": "polite" },
      derive(state => `Step ${state.combat.stage + 1}/5 · ${COMBAT_STAGES[state.combat.stage].title}`)),
    p({ class: "combat-detail" }, derive(state => COMBAT_STAGES[state.combat.stage].detail)),
    div({ class: "combat-buttons" },
      button({ type: "button", disabled: derive(state => state.combat.stage === 4), "aria-label": "Next combat step", onClick: () => actions.nextCombatSample() }, "Next step"),
      button({ type: "button", onClick: () => actions.resetCombatSamples() }, "Reset combat"),
    ),
    div({ class: "combat-legend" },
      p("Round B: placed bomb · !: danger"),
      p("B+ / square: bomb capacity"),
      p("R+ / pouch: flame range"),
      p("S↑ / diamond: speed"),
      p("Cyan outline: supplied protection"),
    ),
    p({ id: "input-help", class: "fixture-notice" }, "WASD/arrows/Space: mock only."),
    p({ class: "input-direction" }, "Direction: ", bind.input.direction),
    p({ class: "input-counts" }, derive(state => `Mock bomb presses: ${state.input.bombCount}`)),
  );
}

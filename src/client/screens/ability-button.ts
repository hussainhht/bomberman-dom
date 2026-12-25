import { button, div, element, span, type Definitions, type NativeEvents, type ViewContext } from "Rel3c";
import { ABILITIES } from "../../shared/abilities.js";
import type { AbilityHudState } from "../arena/ability-hud.js";
import { displayKey, type PlayerSettings } from "../input/settings.js";
import { assetRoot } from "../local/mode.js";
import "./ability-button.css";

export interface AbilityButtonState {
  abilityHud: AbilityHudState | null;
  abilityNotice: { text: string; count: number };
  settings: PlayerSettings;
}

const phaseText = (hud: Readonly<AbilityHudState>): string => {
  switch (hud.phase) {
    case "ready": return "ready";
    case "armed": return "planted, press again to detonate";
    case "active": return "active";
    case "cooling": return `ready in ${hud.seconds} seconds`;
    case "spent": return "all used";
    case "out": return "unavailable, you are out";
  }
};

const shortPhaseBadge = (hud: Readonly<AbilityHudState>): string => {
  switch (hud.phase) {
    case "ready": return "READY";
    case "armed": return "DETONATE";
    case "active": return "ACTIVE";
    case "cooling": return `${hud.seconds}s`;
    case "spent": return "USED";
    case "out": return "OUT";
  }
};

/**
 * The local player's signature ability. With `events` it is the touch button;
 * without, it only shows the key's state. Classic has no ability, so nothing
 * mounts there.
 */
export function createAbilityButton<S extends AbilityButtonState, D extends Definitions<S>>(
  context: ViewContext<S, D>, events: NativeEvents | null = null,
) {
  return context.when(context.derive(state => state.abilityHud !== null), scope => {
    const hud = () => scope.state.abilityHud as AbilityHudState | null;
    const id = scope.state.abilityHud!.id;
    const ability = ABILITIES[id];
    const face = [
      element("img", { class: "ability-icon", src: `${assetRoot}${ability.icon}`, alt: "", draggable: false }),
      // One animation per cooldown. A new cooldown is a new key, so it restarts.
      scope.keyed(scope.derive(state => state.abilityHud?.phase === "cooling" || state.abilityHud?.phase === "active" || state.abilityHud?.phase === "armed"
        ? [state.abilityHud.cycle] : []), cycle => cycle, () => span({ class: "ability-dial", style: {
        "--dial-length": `${hud()?.cooldownMs ?? 0}ms`, "--dial-start": `${-(hud()?.elapsedMs ?? 0)}ms`,
      } })),
      scope.when(scope.derive(state => state.abilityHud?.phase === "cooling"), cooling =>
        span({ class: "ability-seconds" }, cooling.derive(state => String(state.abilityHud?.seconds ?? "")))),
      span({ class: "ability-pulse" }),
      ability.maxUses === null ? null : span({ class: "ability-uses" }, Array.from({ length: ability.maxUses }, (_, index) =>
        span({ class: scope.derive(state => index < (state.abilityHud?.usesLeft ?? 0) ? "is-left" : "") }))),
    ];
    const label = scope.derive(state => state.abilityHud ? `${ability.name}, ${phaseText(state.abilityHud as AbilityHudState)}` : ability.name);
    const className = scope.derive(state => `ability-button is-${state.abilityHud?.phase ?? "out"} ability-${id}`
      + (state.abilityNotice.text ? state.abilityNotice.count % 2 ? " refused-odd" : " refused-even" : ""));
    return div({ class: "ability-dock" },
      scope.when(scope.derive(state => state.abilityNotice.text !== ""), notice =>
        span({ class: "ability-notice", role: "status" }, notice.derive(state => state.abilityNotice.text))),
      events
        ? button({ type: "button", class: className, tabindex: -1, "aria-label": label, on: events }, face)
        : div({ class: className, role: "img", "aria-label": label, title: `${ability.name}. ${ability.summary}` }, face),
      events
        ? span({ class: "ability-touch-tag", "aria-hidden": "true" }, ability.name)
        : span({ class: "ability-meta", "aria-hidden": "true" },
          span({ class: "ability-meta-top" },
            span({ class: "arena-keycap" }, scope.derive(state => displayKey(state.settings.bindings.ability[0]!))),
            span({ class: "ability-name" }, ability.name),
            span({ class: scope.derive(state => `ability-phase is-${state.abilityHud?.phase ?? "out"}`) },
              scope.derive(state => state.abilityHud ? shortPhaseBadge(state.abilityHud as AbilityHudState) : "")),
          ),
          span({ class: "ability-cue" }, ability.cue),
        ),
    );
  });
}

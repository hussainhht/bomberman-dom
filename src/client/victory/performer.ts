import { div, span } from "Rel3c";
import type { CharacterAppearance } from "../../shared/constants.js";
import { expandProps, VICTORY_SCENES } from "./scenes.js";
import "./victory.css";

/**
 * The winner on stage. `startMs` places the performance on the page's animation
 * clock: a positive value waits for the camera, a negative one joins after the
 * entrance, when only the quiet celebration is left.
 */
export function createVictoryPerformer(appearance: CharacterAppearance, startMs: number) {
  const scene = VICTORY_SCENES[appearance];
  const props = (side: "back" | "front") => div({ class: `vp-props vp-${side}` }, expandProps(scene, side).map(({ name, index, word }) =>
    span({ class: `vp-prop p-${name} n${index}`, style: { "--n": String(index) } }, word ? span({ class: "vp-word" }, word) : null)));
  return div({ class: `vp vp-${appearance}`, "data-scene": scene.title, "aria-hidden": "true", style: { "--vp-start": `${startMs}ms` } },
    props("back"),
    div({ class: "vp-shadow" }),
    div({ class: "vp-actor" }, scene.sprites.map((sheet, index) => span({ class: `vp-sprite s-${sheet} l${index}` }))),
    props("front"),
  );
}

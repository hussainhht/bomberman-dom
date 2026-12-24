import { div, span, type DeepReadonly, type ViewContext } from "Rel3c";
import { combatNamePosition } from "./combat-presentation.js";
import type { FixturePlayer } from "./fixture.js";

/** Names above the characters, in a match and in its replay. */
export function combatNames<TState extends object>(
  context: ViewContext<TState, any>,
  players: () => readonly FixturePlayer[],
  localPlayerId?: (state: DeepReadonly<TState>) => string | null,
) {
  return div({ class: "label-layer" },
    context.keyed(context.derive(() => players()), player => player.id, player => span({
      class: player.derive(state => `player-label combat-player-name ${player.value.appearance}${player.value.eliminated ? " eliminated" : ""}${
        localPlayerId?.(state) === player.value.id ? " is-local" : ""}`),
      "data-player-label": player.item.id,
      dir: "auto",
      title: player.item.name,
      style: { transform: player.derive(() => {
        const { x, y } = combatNamePosition(player.value);
        return `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      }) },
    }, player.item.name)),
  );
}

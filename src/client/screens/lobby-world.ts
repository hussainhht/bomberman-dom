import { element, type Definitions, type ViewContext } from "Rel3c";
import { LOBBY_OBJECTS, LOBBY_TILES } from "../../shared/lobby-world.js";
import type { LobbyAvatar } from "./lobby-presentation.js";
import { departurePresentation } from "./lobby-scene.js";
import type { keyboardScope } from "../input/rel3c.js";
import "./lobby-world.css";

export const LOBBY_TILE_PX = 56;
export interface LobbyWorldState {
  phase: "waiting" | "countdown"; lobbyDeadlineMs: number | null; sceneTimeMs: number | null;
  lobbyAvatars: LobbyAvatar[];
}
export function createLobbyWorld<S extends LobbyWorldState, D extends Definitions<S>>(
  context: ViewContext<S, D>, input: ReturnType<typeof keyboardScope>,
) {
  const presentation = () => departurePresentation({ phase: context.state.phase, deadlineMs: context.state.lobbyDeadlineMs }, context.state.sceneTimeMs);
  return element("section", { class: "lobby-world-panel" },
    element("div", { id: "lobby-world", class: "pollos-world", tabindex: 0, role: "group", "aria-label": "Lobby walking area. Use WASD or arrow keys.",
      "data-stage": context.derive(() => presentation().stage), ...input },
      element("div", { class: "pollos-floor", "aria-hidden": "true" }, LOBBY_TILES.map(tile => element("div", {
        class: `pollos-tile pollos-tile-${tile.floor}`, "data-tile": tile.id, "data-solid": String(tile.solid),
        style: { transform: `translate(${tile.x * LOBBY_TILE_PX}px, ${tile.y * LOBBY_TILE_PX}px)` },
      }))),
      element("div", { class: "pollos-sign", "aria-hidden": "true" },
        element("span", { class: "pollos-sign-icon" }, "LPH"), element("span", "LOS POLLOS HERMANOS")),
      element("div", { class: "pollos-parking-label", "aria-hidden": "true" }, "RV PICKUP"),
      LOBBY_OBJECTS.map(object => element("div", {
        class: `pollos-object pollos-${object.kind}`, "data-object": object.id, "aria-hidden": "true",
        style: {
          left: `${object.x * LOBBY_TILE_PX}px`, top: `${object.y * LOBBY_TILE_PX}px`,
          width: `${object.width * LOBBY_TILE_PX}px`, height: `${object.height * LOBBY_TILE_PX}px`,
          "--object-height": `${object.elevation}px`, zIndex: (object.y + object.height) * 100,
          ...(object.kind === "rv" ? { transform: context.derive(() => `translateX(${presentation().vehicle * 420}px)`) } : {}),
        },
      },
      element("div", { class: "pollos-object-top" },
        object.kind === "rv" ? [element("div", { class: "pollos-rv-roof" }), element("div", { class: "pollos-rv-cab" }),
          element("span", { class: "pollos-rv-label" }, object.label)] : object.kind === "counter" ? object.label : ""),
      element("div", { class: "pollos-object-front" }),
      ...(object.kind === "rv" ? [element("div", { class: "pollos-rv-wheel rear" }), element("div", { class: "pollos-rv-wheel front" }),
        element("div", { class: "pollos-rv-entry" }), element("div", { class: "pollos-rv-door-panel" })] : []),
      )),
      context.keyed(context.derive(state => state.lobbyAvatars), avatar => avatar.id, row => element("div", {
        class: row.derive(() => `pollos-avatar${row.value.local ? " is-local" : ""}`), "data-player-id": row.key,
        "data-character": row.item.characterId, "data-facing": row.item.facing, "data-moving": row.item.moving,
        "data-boarded": row.item.boarded,
        style: {
          transform: row.derive(() => `translate(${row.value.x * LOBBY_TILE_PX}px, ${row.value.y * LOBBY_TILE_PX}px)`),
          zIndex: row.derive(() => Math.round(row.value.y * 100) + 1), opacity: row.derive(() => row.value.boarded ? 0 : 1),
        },
      },
      element("div", { class: "pollos-avatar-shadow", "aria-hidden": "true" }),
      element("div", { class: row.derive(() => `pollos-avatar-sprite pollos-sprite-${row.value.appearance}${row.value.moving ? " walking" : ""}`), "aria-hidden": "true", style: {
        width: row.derive(() => `${row.value.frameWidth}px`), height: row.derive(() => `${row.value.frameHeight}px`),
        left: row.derive(() => `${-row.value.anchorX}px`), top: row.derive(() => `${-row.value.anchorY}px`),
        backgroundPosition: row.item.spritePosition, backgroundSize: row.item.spriteSize,
      } }),
      element("span", { class: "pollos-avatar-name", dir: "auto" }, row.derive(() => `${row.value.nickname}${row.value.local ? " · YOU" : ""}${row.value.isHost ? " · HOST" : ""}`)),
      )),
    ),
    element("p", { class: "pollos-help", role: "status" }, context.derive(() => presentation().stage === "gathering"
      ? "Click the floor · WASD / arrows to walk · Chat with your crew"
      : presentation().stage === "boarding" ? "All aboard. Your crew is heading to the RV."
        : "RV departing. Next stop: the arena.")),
  );
}

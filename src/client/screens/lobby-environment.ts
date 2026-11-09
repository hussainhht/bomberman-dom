import { element, type Definitions, type ViewContext } from "Rel3c";
import { LOBBY_RESTAURANT_COLUMNS } from "../../shared/lobby-world.js";
import { LOBBY_TILE_PX, lobbyArtPlacement, lobbyArtUrl } from "./lobby-art.js";
import { fitLobbyViewport, LOBBY_WORLD_WIDTH, LOBBY_WORLD_HEIGHT } from "./lobby-viewport.js";

// Extend the same building to cover the viewport; dining furniture stays inside
// the shared map. This coverage is decorative and never enters snapshots.
export function createLobbyEnvironment<S extends { layout: { width: number; height: number } }, D extends Definitions<S>>(
  context: ViewContext<S, D>,
) {
  const prop = (id: string, x: number, y: number, scale = 56 / 44) => element("img", {
    class: "lobby-scenery-prop", src: lobbyArtUrl(id), alt: "", draggable: false,
    style: lobbyArtPlacement(id, x, y, scale),
  });
  return element("div", { class: "lobby-decorative-environment", "aria-hidden": "true", style: context.derive(s => {
    const fit = fitLobbyViewport(s.layout.width, s.layout.height);
    return { left: `${fit.sceneryLeft}px`, top: `${fit.sceneryTop}px`, width: `${fit.sceneryWidth}px`, height: `${fit.sceneryHeight}px`,
      "--world-left": `${-fit.sceneryLeft}px`, "--world-top": `${-fit.sceneryTop}px`,
      "--restaurant-width": `${LOBBY_RESTAURANT_COLUMNS * LOBBY_TILE_PX}px`,
      "--world-width": `${LOBBY_WORLD_WIDTH}px`, "--world-height": `${LOBBY_WORLD_HEIGHT}px` };
  }) },
    element("div", { class: "lobby-interior-coverage" }),
    element("div", { class: "lobby-environment-origin" },
      element("div", { class: "lobby-south-curb" }),
      element("div", { class: "lobby-road-markings" }),
      element("div", { class: "lobby-north-facade" }),
      element("span", { class: "lobby-lane-label" }, "CREW PICKUP  /  KEEP CLEAR"),
      prop("potted-plant", 15.65, 1.2),
      prop("trash-bin", 19.5, 8.8),
    ),
  );
}

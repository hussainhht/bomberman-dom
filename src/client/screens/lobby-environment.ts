import { element, type Definitions, type ViewContext } from "Rel3c";
import { lobbyArtPlacement, lobbyArtUrl } from "./lobby-art.js";
import { fitLobbyViewport } from "./lobby-viewport.js";

// These props are outside the shared map. They never enter collision, movement
// snapshots, or boarding routes. All dimensions use the same world-unit camera.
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
      "--world-left": `${-fit.sceneryLeft}px`, "--world-top": `${-fit.sceneryTop}px` };
  }) },
    element("div", { class: "lobby-environment-origin" },
      element("div", { class: "lobby-service-yard" }),
      element("div", { class: "lobby-south-curb" }),
      element("div", { class: "lobby-east-curb" }),
      element("div", { class: "lobby-road-markings" }),
      element("div", { class: "lobby-north-facade" }),
      element("span", { class: "lobby-lane-label" }, "SERVICE LANE  /  KEEP CLEAR"),
      prop("kitchen-ventilation", 1.8, -0.45),
      prop("industrial-light", 4.5, -0.45),
      prop("kitchen-ventilation", 6.4, -0.45),
      prop("booth-red", -1.6, 2.6),
      prop("booth-yellow", -1.6, 5.3),
      prop("potted-plant", -1.6, 6.7),
      prop("potted-plant", 12.7, 1.1),
      prop("trash-bin", 12.7, 6.9),
    ),
  );
}

import { element, type Definitions, type ViewContext } from "Rel3c";
import { LOBBY_COLUMNS, LOBBY_ROWS, LOBBY_RESTAURANT_COLUMNS, LOBBY_EXIT, LOBBY_OBJECTS, LOBBY_TILES } from "../../shared/lobby-world.js";
import type { LobbyAvatar } from "./lobby-presentation.js";
import { departurePresentation } from "./lobby-scene.js";
import { LOBBY_TILE_PX, LOBBY_DETAILS, lobbyArtPlacement, lobbyArtUrl, lobbyFloorArt, lobbyObjectArt,
  RV_BAY, RV_FRAME, RV_DEPTH, RV_PORTAL_CLIP, rvPassengerTransform } from "./lobby-art.js";
import "./lobby-world.css";

export { LOBBY_TILE_PX } from "./lobby-art.js";
export interface LobbyWorldState {
  phase: "waiting" | "countdown"; lobbyDeadlineMs: number | null; sceneTimeMs: number | null;
  lobbyAvatars: LobbyAvatar[];
}
export function createLobbyWorld<S extends LobbyWorldState, D extends Definitions<S>>(
  context: ViewContext<S, D>,
) {
  const presentation = () => departurePresentation({ phase: context.state.phase, deadlineMs: context.state.lobbyDeadlineMs }, context.state.sceneTimeMs);
  return element("section", { class: "lobby-world-panel" },
    element("div", { id: "lobby-world", class: "pollos-world", tabindex: 0, role: "group", "aria-label": "Lobby walking area. Use WASD or arrow keys.",
      style: { width: `${LOBBY_COLUMNS * LOBBY_TILE_PX}px`, height: `${LOBBY_ROWS * LOBBY_TILE_PX}px` },
      "data-stage": context.derive(() => presentation().stage) },
      element("div", { class: "pollos-floor", "aria-hidden": "true" }, LOBBY_TILES.map(tile => element("div", {
        class: `pollos-tile pollos-tile-${tile.floor}`, "data-tile": tile.id, "data-solid": String(tile.solid),
        "data-art": lobbyFloorArt(tile),
        "data-inlay": String(tile.floor === "restaurant" && tile.x % 3 === 1 && tile.y % 3 === 1),
        style: { transform: `translate(${tile.x * LOBBY_TILE_PX}px, ${tile.y * LOBBY_TILE_PX}px)` },
      }, element("img", { class: "pollos-art", src: lobbyArtUrl(lobbyFloorArt(tile)), alt: "", draggable: false })))),
      element("div", { class: "pollos-rv-bay", "aria-hidden": "true", style: {
        left: `${RV_BAY.x * LOBBY_TILE_PX}px`, top: `${RV_BAY.y * LOBBY_TILE_PX}px`,
        width: `${RV_BAY.width * LOBBY_TILE_PX}px`, height: `${RV_BAY.height * LOBBY_TILE_PX}px`,
      } }, element("span", "CREW RV · RESERVED")),
      element("div", { class: "pollos-parking-label", "aria-hidden": "true" }, "RV PICKUP"),
      element("div", { class: "pollos-exit", "aria-hidden": "true", style: {
        left: `${(LOBBY_EXIT.x - .5) * LOBBY_TILE_PX}px`, top: `${(LOBBY_EXIT.y - .5) * LOBBY_TILE_PX}px`,
      } }, element("span", "EXIT / RV")),
      element("div", { class: "pollos-boarding-gate", "aria-hidden": "true", style: {
        left: `${LOBBY_RESTAURANT_COLUMNS * LOBBY_TILE_PX}px`, top: `${(LOBBY_EXIT.y - .5) * LOBBY_TILE_PX}px`,
      } }, element("span", "BOARD AT DEPARTURE")),
      LOBBY_OBJECTS.filter(object => object.kind !== "rv").map(object => element("div", {
        class: `pollos-object pollos-${object.kind}`, "data-object": object.id, "aria-hidden": "true",
        style: {
          left: `${object.x * LOBBY_TILE_PX}px`, top: `${object.y * LOBBY_TILE_PX}px`,
          width: `${object.width * LOBBY_TILE_PX}px`, height: `${object.height * LOBBY_TILE_PX}px`,
          zIndex: (object.y + object.height) * 100,
        },
      },
      (() => {
        const { id, ...art } = lobbyObjectArt(object);
        const style = { ...art, left: `${parseFloat(art.left) - object.x * LOBBY_TILE_PX}px`,
          top: `${parseFloat(art.top) - object.y * LOBBY_TILE_PX}px` };
        // Color variants reuse clipped copies of the same PNG. Preserve the
        // original table, red rails, outlines, shadows and ground anchor.
        const variants = object.kind === "booth" ? ["seat-left", "seat-right", "seat-back"]
          : object.kind === "wall" ? ["wainscot"] : object.kind === "counter" ? ["counter-face"] : [];
        const images = (placement: typeof style) => [element("img", { class: "pollos-art", "data-art": id, src: lobbyArtUrl(id), alt: "", draggable: false, style: placement }),
          ...variants.map(variant => element("img", { class: `pollos-art pollos-tint-${variant}`,
            src: lobbyArtUrl(id), alt: "", draggable: false, style: placement }))];
        if (object.kind === "counter" && object.id !== "pickup-counter") {
          // Repeat normal-sized modules, cropping the last one. A long counter
          // must not enlarge its registers, panels or depth with its length.
          const moduleWidth = parseFloat(art.width);
          return element("div", { class: "pollos-counter-run", style: {
            left: "0px", top: style.top, width: `${object.width * LOBBY_TILE_PX}px`, height: art.height,
          } }, Array.from({ length: Math.ceil(object.width * LOBBY_TILE_PX / moduleWidth) }, (_, i) =>
            images({ ...style, left: `${i * moduleWidth}px`, top: "0px" })));
        }
        return images(style);
      })(),
      )),
      LOBBY_DETAILS.map(detail => element("div", {
        class: `pollos-detail pollos-detail-${detail.id}`, "aria-hidden": "true",
        style: { ...lobbyArtPlacement(detail.id, detail.x, detail.y, detail.scale), zIndex: detail.depth * 100 + 2 },
      }, element("img", { class: "pollos-art", "data-art": detail.id, src: lobbyArtUrl(detail.id), alt: "", draggable: false }),
      ...("label" in detail ? [element("span", { class: "pollos-sign-label" }, detail.label)] : []))),
      element("div", { class: "pollos-object pollos-rv", "data-object": "cooking-rv", "aria-hidden": "true", style: {
        left: `${RV_FRAME.left}px`, top: `${RV_FRAME.top}px`, width: `${RV_FRAME.width}px`, height: `${RV_FRAME.height}px`,
        zIndex: RV_DEPTH, transform: context.derive(() => `translateX(${presentation().vehicle * 420}px)`),
      } },
      element("img", { class: "pollos-art pollos-rv-shadow", "data-art": "ground-shadow", src: lobbyArtUrl("ground-shadow"), alt: "", draggable: false }),
      element("img", { class: "pollos-art", "data-art": "body", src: lobbyArtUrl("body"), alt: "", draggable: false }),
      element("img", { class: "pollos-art pollos-rv-closed", "data-art": "door-closed", src: lobbyArtUrl("door-closed"), alt: "", draggable: false }),
      element("div", { class: "pollos-rv-portal", style: { clipPath: RV_PORTAL_CLIP } },
        context.keyed(context.derive(state => state.lobbyAvatars), avatar => avatar.id, row => element("div", {
          class: "pollos-rv-passenger", "data-passenger-id": row.key,
          style: { transform: row.derive(() => rvPassengerTransform(row.value.cabinProgress ?? 0)),
            visibility: row.derive(() => row.value.cabinProgress !== null && !row.value.boarded ? "visible" : "hidden") },
        }, element("div", { class: row.derive(() => `pollos-avatar-sprite pollos-sprite-${row.value.appearance}${row.value.moving ? " walking" : ""}`), style: {
          width: row.derive(() => `${row.value.frameWidth}px`), height: row.derive(() => `${row.value.frameHeight}px`),
          left: row.derive(() => `${-row.value.anchorX}px`), top: row.derive(() => `${-row.value.anchorY}px`),
          backgroundPosition: row.item.spritePosition, backgroundSize: row.item.spriteSize,
        } }))),
      ),
      element("img", { class: "pollos-art pollos-rv-open", "data-art": "door-open", src: lobbyArtUrl("door-open"), alt: "", draggable: false }),
      element("img", { class: "pollos-art pollos-rv-open", "data-art": "foreground-occlusion", src: lobbyArtUrl("foreground-occlusion"), alt: "", draggable: false }),
      ),
      context.keyed(context.derive(state => state.lobbyAvatars), avatar => avatar.id, row => element("div", {
        class: row.derive(() => `pollos-avatar${row.value.local ? " is-local" : ""}`), "data-player-id": row.key,
        "data-character": row.item.characterId, "data-facing": row.derive(() => row.value.facing), "data-moving": row.derive(() => row.value.moving),
        "data-boarded": row.derive(() => row.value.boarded),
        style: {
          transform: row.derive(() => `translate(${row.value.x * LOBBY_TILE_PX}px, ${row.value.y * LOBBY_TILE_PX}px)`),
          zIndex: row.derive(() => Math.round(row.value.y * 100) + 1),
          opacity: row.derive(() => row.value.boarded || row.value.cabinProgress !== null ? 0 : 1),
        },
      },
      element("div", { class: "pollos-avatar-shadow", "aria-hidden": "true" }),
      element("div", { class: row.derive(() => `pollos-avatar-sprite pollos-sprite-${row.value.appearance}${row.value.moving ? " walking" : ""}`), "aria-hidden": "true", style: {
        width: row.derive(() => `${row.value.frameWidth}px`), height: row.derive(() => `${row.value.frameHeight}px`),
        left: row.derive(() => `${-row.value.anchorX}px`), top: row.derive(() => `${-row.value.anchorY}px`),
        backgroundPosition: row.derive(() => row.value.spritePosition), backgroundSize: row.derive(() => row.value.spriteSize),
      } }),
      element("span", { class: "pollos-avatar-name", dir: "auto" }, row.derive(() => `${row.value.nickname}${row.value.local ? " · YOU" : ""}${row.value.isHost ? " · HOST" : ""}`)),
      )),
    ),
  );
}

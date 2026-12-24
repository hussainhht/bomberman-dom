import { element, span, type Definitions, type ViewContext } from "Rel3c";
import { LOBBY_COLUMNS, LOBBY_ROWS, LOBBY_RESTAURANT_COLUMNS } from "../../shared/lobby-world.js";
import type { LobbyAvatar } from "./lobby-presentation.js";
import type { RoomPlayerSummary } from "../session/lifecycle.js";
import { departurePresentation } from "./lobby-scene.js";
import { LOBBY_TILE_PX, LOBBY_SCENERY, lobbyArtUrl,
  RV_FRAME, RV_DEPTH, RV_PORTAL_CLIP, rvPassengerTransform } from "./lobby-art.js";
import "./lobby-world.css";

export { LOBBY_TILE_PX } from "./lobby-art.js";
export interface LobbyWorldState {
  solo: boolean;
  phase: "waiting" | "countdown"; lobbyDeadlineMs: number | null; sceneTimeMs: number | null;
  lobbyAvatars: LobbyAvatar[];
  /** Ready and away come from the roster: a sampled avatar keeps flags that were since removed. */
  players: readonly RoomPlayerSummary[];
}
const member = (state: { players: readonly RoomPlayerSummary[] }, id: unknown) => state.players.find(player => player.id === id);

export function createLobbyWorld<S extends LobbyWorldState, D extends Definitions<S>>(
  context: ViewContext<S, D>,
) {
  const { solo } = context.state;
  const presentation = () => departurePresentation({ phase: context.state.phase, deadlineMs: context.state.lobbyDeadlineMs }, context.state.sceneTimeMs);
  return element("section", { class: "lobby-world-panel" },
    element("div", { id: "lobby-world", class: "pollos-world", tabindex: 0, role: "group", "aria-label": "Lobby walking area. Use WASD or arrow keys.",
      style: { width: `${LOBBY_COLUMNS * LOBBY_TILE_PX}px`, height: `${LOBBY_ROWS * LOBBY_TILE_PX}px` },
      "data-stage": context.derive(() => presentation().stage) },
      element("div", { class: "pollos-floor", "aria-hidden": "true", style: {
        gridTemplateColumns: `${LOBBY_RESTAURANT_COLUMNS}fr ${LOBBY_COLUMNS - LOBBY_RESTAURANT_COLUMNS}fr`,
      } }, LOBBY_SCENERY.map(({ id, src }) => element("img", { "data-art": id, src, alt: "", draggable: false }))),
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
        class: row.derive(s => `pollos-avatar${row.value.local ? " is-local" : ""}${member(s, row.key)?.isAway ? " is-away" : ""}`), "data-player-id": row.key,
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
      element("div", { class: "pollos-avatar-name" },
        span({ class: "pollos-name-line" },
          solo ? null : row.when(row.derive(() => row.value.isHost), () =>
            span({ class: "pollos-name-host", role: "img", "aria-label": "Host" })),
          span({ class: "pollos-name-text", dir: "auto" }, row.derive(() => row.value.nickname)),
          row.when(row.derive(() => row.value.local), () => span({ class: "lobby-sr" }, " (you)")),
          solo ? null : row.when(row.derive(s => {
            const player = member(s, row.key);
            return Boolean(player?.isReady && !player.isAway && !player.isBot);
          }), () => span({ class: "pollos-name-ready", role: "img", "aria-label": "Ready" })),
        ),
        row.when(row.derive(s => Boolean(member(s, row.key)?.isAway)), () => span({ class: "pollos-name-away" }, "reconnecting…")),
      ),
      )),
    ),
  );
}

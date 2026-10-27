import { element, type Definitions, type ViewContext } from "Rel3c";
import type { Room } from "../../shared/types.js";
import { createInputController } from "../input/controller.js";
import { keyboardScope, timeoutScheduler } from "../input/rel3c.js";
import type { MoveDirection } from "../../shared/protocol/game.js";

export function departurePresentation(room: Pick<Room, "phase" | "deadlineMs">, serverNowMs: number | null) {
  if (room.phase !== "countdown" || room.deadlineMs === null || serverNowMs === null)
    return { stage: "gathering" as const, boarding: 0, vehicle: 0 };
  const elapsed = serverNowMs - (room.deadlineMs - 3000);
  return {
    stage: elapsed < 0 ? "gathering" as const : elapsed < 2000 ? "boarding" as const : "departing" as const,
    boarding: Math.max(0, Math.min(1, elapsed / 2000)),
    vehicle: Math.max(0, Math.min(1, (elapsed - 2000) / 1000)),
  };
}

// One display sampler per countdown. rAF samples the external clock; a public
// normal lane passes plain data to a synchronous action. No DOM mutations or
// simulation advancement happen in the callback, and hidden tabs catch up.
export function createSceneClock(options: {
  requestFrame: (callback: () => void) => number;
  cancelFrame: (id: number) => void;
  schedule: (callback: () => void) => () => void;
  serverTimeMs: () => number | null;
  publish: (time: number | null) => void;
}) {
  let live = true;
  let frame: number;
  let cancelWork: (() => void) | undefined;
  const tick = () => {
    if (!live) return;
    if (!cancelWork) {
      const time = options.serverTimeMs();
      cancelWork = options.schedule(() => {
        cancelWork = undefined;
        if (live) options.publish(time);
      });
    }
    frame = options.requestFrame(tick);
  };
  frame = options.requestFrame(tick);
  return () => { if (!live) return; live = false; options.cancelFrame(frame); cancelWork?.(); cancelWork = undefined; };
}

type SceneState = { room: Room | null; sceneTimeMs: number | null };
export const DEFAULT_LOBBY_LAYOUT = Object.freeze({ doorXPercent: 82, doorYPercent: 65, exitPercent: 230,
  projectionXPercent: 20, projectionYPercent: 42, projectionWidthPercent: 58, projectionHeightPercent: 43 });
export type LobbyLayout = { [K in keyof typeof DEFAULT_LOBBY_LAYOUT]: number };
export function createLobbyScene<S extends SceneState, D extends Definitions<S>>(context: ViewContext<S, D>, effects: {
  serverTimeMs: () => number | null; publishTime: (time: number | null) => void;
  clearInput: () => void;
  sendMovement?: (direction: MoveDirection) => unknown;
  registerInput?: (owner: { reset(): void }) => () => void;
  layout?: LobbyLayout;
}) {
  const layout = effects.layout ?? DEFAULT_LOBBY_LAYOUT;
  const controller = createInputController({
    destination: { combat: false, usable: () => context.state.room !== null &&
      departurePresentation(context.state.room, context.state.sceneTimeMs).stage === "gathering", commands: {
      move: direction => effects.sendMovement?.(direction), bomb() {},
    } }, scheduler: timeoutScheduler,
  });
  const unregister = effects.registerInput?.({ reset: () => controller.reset() });
  context.onDispose(() => { unregister?.(); controller.dispose(); });
  const presentation = (state: Readonly<SceneState>) => departurePresentation(state.room!, state.sceneTimeMs);
  return element("section", { class: "lobby-scene-panel", "aria-label": "Los Pollos Hermanos lobby" },
    element("div", { class: "scene-heading" },
      element("h3", "Los Pollos Hermanos"),
      element("span", { class: "scene-sample-label" }, "Art & character preview"),
    ),
    element("div", { id: "lobby-scene", class: "lobby-scene", tabindex: 0,
      role: "group", "aria-label": "Lobby walking area", ...keyboardScope(controller),
      "data-stage": context.derive(state => presentation(state as SceneState).stage) },
      element("img", { class: "lobby-environment", src: "/assets/lobby/los_pollos_sample.png", alt: "", draggable: false }),
      element("div", { class: "lobby-rv", style: {
        transform: context.derive(state => `translateX(${presentation(state as SceneState).vehicle * layout.exitPercent}%)`),
      } },
        element("img", { src: "/assets/lobby/cooking_rv_sample.png", alt: "Cooking RV art sample", draggable: false }),
        element("div", { class: "lobby-rv-door", "aria-hidden": true }),
      ),
      context.keyed(context.derive(state => state.room!.players), player => player.id, row => {
        // These percentages are cosmetic sample slots, NOT authoritative lobby
        // geometry or walking positions. Qasim's port supplies those separately.
        const location = () => {
          const index = row.state.room!.players.findIndex(player => player.id === row.value.id);
          const start = { x: 20 + index * 12, y: 72 + (index % 2) * 8 };
          const lobby = row.state.room!.lobby;
          const position = lobby?.positions[row.value.id];
          if (position && lobby) {
            // Cosmetic 2:1 projection of authoritative lobby tile coordinates.
            start.x = layout.projectionXPercent + (position.x - position.y + lobby.rows) / (lobby.columns + lobby.rows) * layout.projectionWidthPercent;
            start.y = layout.projectionYPercent + (position.x + position.y) / (lobby.columns + lobby.rows) * layout.projectionHeightPercent;
          }
          const progress = departurePresentation(row.state.room!, row.state.sceneTimeMs).boarding;
          return { x: start.x + (layout.doorXPercent - start.x) * progress, y: start.y + (layout.doorYPercent - start.y) * progress };
        };
        return element("div", { class: "lobby-avatar", style: {
          left: row.derive(() => `${location().x}%`), top: row.derive(() => `${location().y}%`),
          opacity: row.derive(state => departurePresentation(state.room!, state.sceneTimeMs).boarding >= 1 ? 0 : 1),
        } },
          element("span", { class: "lobby-avatar-token", "aria-hidden": true }, row.derive(() => row.value.nickname.slice(0, 1))),
          element("span", { class: "lobby-avatar-name", dir: "auto" }, row.item.nickname),
        );
      }),
    ),
    element("p", { class: "scene-status", role: "status" }, context.derive(state => {
      const scene = departurePresentation(state.room!, state.sceneTimeMs);
      return scene.stage === "gathering" ? "Click the gathering area, then use WASD or arrows to walk."
        : scene.stage === "boarding" ? "All aboard the RV."
        : "RV departing. Waiting for the server to start the match.";
    })),
    context.keyed(context.derive(state => state.room?.phase === "countdown" && state.room.deadlineMs !== null ? [state.room.deadlineMs] : []),
      deadline => deadline, clock => {
        // Scene sampling never changes room phase or starts the arena.
        const stop = createSceneClock({
          requestFrame: callback => requestAnimationFrame(callback), cancelFrame: id => cancelAnimationFrame(id),
          schedule: callback => clock.schedule("normal", callback),
          serverTimeMs: effects.serverTimeMs, publish: time => {
            if (departurePresentation(clock.state.room!, time).stage !== "gathering") controller.reset();
            effects.publishTime(time);
          },
        });
        clock.onDispose(() => { stop(); controller.reset(); });
      }),
  );
}

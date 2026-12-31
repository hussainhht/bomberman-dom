import { button, div, element, p, span, type Definitions, type ViewContext } from "Rel3c";
import type { ArenaViewportFit } from "../arena/geometry.js";
import type { FixtureEntity, FixturePlayer } from "../arena/fixture.js";
import type { AuthoritativeOutcomeRecord } from "../../shared/protocol/match.js";
import { touchEnabled } from "../input/touch.js";
import { victoryCamera } from "./camera.js";
import { createVictoryPerformer } from "./performer.js";
import { VICTORY_TIMELINE, victoryLine } from "./timeline.js";
import "./scene.css";

export interface VictorySceneState {
  screen: string;
  layout: { width: number; height: number };
  sceneEntities: FixtureEntity[];
  outcome: AuthoritativeOutcomeRecord | null;
  playerId: string | null;
  postMatch: { stage: "scene" | "board" };
}

export const victoryScenePlaying = (state: { screen: string; postMatch: { stage: string } }): boolean =>
  state.screen === "results" && state.postMatch.stage === "scene";

export function victoryWinner(state: Pick<VictorySceneState, "outcome" | "sceneEntities">): FixturePlayer | null {
  if (state.outcome?.kind !== "winner") return null;
  return (state.sceneEntities as FixtureEntity[]).find((entity): entity is FixturePlayer =>
    entity.kind === "player" && entity.id === state.outcome?.winnerPlayerId) ?? null;
}

/** Plays over the finished board once, then app.ts moves on to the ranking. */
export function createVictoryScene<S extends VictorySceneState, D extends Definitions<S>>(
  context: ViewContext<S, D>, fit: () => ArenaViewportFit, skip: () => void,
) {
  return context.when(context.derive(victoryScenePlaying), scope => {
    // The match is over, so who won cannot change while this is on screen.
    const winner = victoryWinner(scope.state as VictorySceneState);
    const won = winner !== null;
    const camera = scope.computed(state => victoryCamera(state.layout, fit(), won ? { x: 0, y: 0 } : null));
    const reason = scope.state.outcome?.reason;
    return div({
      class: `victory-scene ${won ? "is-win" : "is-draw"}`,
      role: "region", "aria-label": "Match result", tabIndex: -1,
      style: {
        "--v-impact": `${VICTORY_TIMELINE.impactMs}ms`,
        "--v-spot": `${VICTORY_TIMELINE.spotlightMs}ms`,
        "--v-name": `${VICTORY_TIMELINE.nameMs}ms`,
        "--v-skip": `${VICTORY_TIMELINE.skipAfterMs}ms`,
        "--vp-height": scope.derive(() => `${camera.value.performerHeight}px`),
        "--v-mark-y": scope.derive(() => `${camera.value.mark.y}px`),
      },
      onClick: skip,
      onKey: (key, event) => {
        if (key.type !== "keydown" || (key.key !== "Escape" && key.key !== "Enter")) return;
        event.preventDefault();
        if (!key.repeat) skip();
      },
    },
      div({ class: "victory-dark", "aria-hidden": "true" }),
      won ? [
        div({ class: "victory-blackout", "aria-hidden": "true" }),
        div({ class: "victory-light", "aria-hidden": "true" }),
        div({ class: "victory-mark" }, createVictoryPerformer(winner.appearance, VICTORY_TIMELINE.spotlightMs)),
      ] : null,
      div({ class: "victory-bars", "aria-hidden": "true" }),
      div({ class: "victory-caption", role: "status" },
        won ? [
          element("h2", { class: "victory-name" },
            span({ class: "victory-nickname", dir: "auto" }, winner.name),
            span({ class: "victory-hidden" }, " wins"),
          ),
          p({ class: "victory-line" }, victoryLine(scope.state.outcome?.standings ?? [], scope.state.outcome?.reason)),
        ] : [
          element("h2", { class: "victory-name" }, "Draw"),
          p({ class: "victory-line" }, reason === "time_limit" ? "Time ran out" : reason === "only_bots_left" ? "Only bots were left" : "Nobody walked away"),
        ],
      ),
      won ? button({ type: "button", class: "victory-skip", tabindex: -1 }, "Skip",
        touchEnabled ? null : span({ class: "arena-keycap", "aria-hidden": "true" }, "Enter")) : null,
    );
  });
}

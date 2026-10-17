import { button, createApp, div, element, p, span } from "Rel3c";
import { fixtureMatchData, formatRemainingTime, MATCH_CAPTIONS } from "./match-fixture.js";
import { fixtureSchema, initialFixtureState, type FixtureContext } from "./state.js";
import { replayStore } from "../replay/store.js";
import { RECORDING_POLICY, type StoredReplay } from "../replay/types.js";
import type { FixtureMode } from "./fixture.js";

export function ensureSampleRecording(example: "winner" | "time-draw", mode: FixtureMode): void {
  const tempApp = createApp({
    schema: fixtureSchema,
    initialState: initialFixtureState(),
  });
  tempApp.startRecording(RECORDING_POLICY);
  tempApp.actions.toggleMatchSamples();
  if (mode === "four") tempApp.actions.togglePlayers();
  tempApp.actions.matchExample(example);
  tempApp.stopRecording();
  const recordingText = tempApp.exportRecording();
  tempApp.dispose();

  const data = fixtureMatchData(example, mode);
  const replay: StoredReplay = {
    matchId: `sample-${example}-${mode}`,
    completeness: "complete",
    reason: null,
    recordingText,
    capturedDurationMs: data.logicalTimeMs,
    totalMatchDurationMs: data.logicalTimeMs,
    protocolVersion: "1.0",
    frameworkVersion: "0.1.0",
    createdAt: Date.now(),
    finalHeading: data.final?.heading,
    winnerName: data.final?.winnerName,
  };
  replayStore.saveReplay(replay);
}

export function createMatchClock(context: FixtureContext) {
  return div({ class: "match-time", "aria-label": "Development time remaining" },
    span({ class: "match-time-label" }, "Sample time"),
    span({ class: "match-time-digits", dir: "ltr" },
      context.derive(state => formatRemainingTime(state.matchSample.data.logicalTimeMs))),
  );
}

export function createMatchTools(context: FixtureContext) {
  const { bind, derive, actions } = context;
  return div({ class: "match-tools" },
    p({ class: "eyebrow" }, "LOCAL MATCH DATA"),
    element("h2", { class: "match-caption" }, derive(state => MATCH_CAPTIONS[state.matchSample.example].title)),
    p({ class: "match-detail" }, derive(state => MATCH_CAPTIONS[state.matchSample.example].detail)),
    div({ class: "match-buttons" },
      button({
        type: "button",
        "aria-label": "Next time sample",
        disabled: derive(state => state.matchSample.example === "zero" || state.matchSample.data.final !== null),
        onClick: () => actions.nextMatchTimeSample(),
      }, "Next time"),
      button({
        type: "button",
        "aria-label": "Reset match samples",
        onClick: () => {
          replayStore.clearCurrentPartial();
          actions.matchExample("start");
        },
      }, "Reset samples"),
      button({
        type: "button",
        onClick: () => {
          ensureSampleRecording("winner", context.state.fixtureMode);
          actions.matchExample("winner");
        },
      }, "Winner sample"),
      button({
        type: "button",
        "aria-label": "Time draw sample",
        onClick: () => {
          ensureSampleRecording("time-draw", context.state.fixtureMode);
          actions.matchExample("time-draw");
        },
      }, "Time draw"),
    ),
    context.when(derive(state => state.matchSample.data.final !== null), child =>
      div({ class: "match-result", role: "status", "aria-label": "Supplied sample result" },
        element("h3", child.derive(state => state.matchSample.data.final?.heading ?? "")),
        child.when(child.derive(state => state.matchSample.data.final?.winnerName != null), winner =>
          p({ class: "match-winner", dir: "auto" }, winner.derive(state => state.matchSample.data.final?.winnerName ?? ""))),
        p("Final lives: player cards above."),
        div({ class: "post-match-controls", "aria-label": "Post-match actions" },
          button({
            type: "button",
            class: "post-match-btn play-again-btn",
            "aria-label": "Play again",
            disabled: child.derive(state => state.postMatch.rematchStatus === "pending" || state.postMatch.leftMatch),
            onClick: () => child.actions.requestRematch(),
          }, child.derive(state => state.postMatch.rematchStatus === "pending" ? "Joining rematch..." : "Play again")),
          button({
            type: "button",
            class: "post-match-btn watch-replay-btn",
            "aria-label": "Watch replay",
            disabled: child.derive(() => !replayStore.getAvailability().available),
            onClick: () => child.actions.openReplay(),
          }, child.derive(() => replayStore.getAvailability().isPartial ? "Watch recorded portion" : "Watch replay")),
          button({
            type: "button",
            class: "post-match-btn leave-btn",
            "aria-label": "Leave match",
            disabled: child.derive(state => state.postMatch.leftMatch),
            onClick: () => child.actions.leaveMatch(),
          }, "Leave"),
        ),
        child.when(child.derive(state => state.postMatch.rematchStatus === "failed"), failChild =>
          div({ class: "post-match-notice rematch-error", role: "alert" },
            p(failChild.derive(state => state.postMatch.rematchError ?? "Rematch lobby unavailable")),
            button({
              type: "button",
              class: "retry-btn",
              onClick: () => failChild.actions.requestRematch(),
            }, "Retry"),
          ),
        ),
        child.when(child.derive(state => state.postMatch.leftMatch), () =>
          p({ class: "post-match-notice leave-notice", role: "status" },
            "Left match. Nickname and local replay preserved in session."),
        ),
      ),
      () => p({ class: "match-waiting", role: "status" }, derive(state => state.matchSample.example === "zero"
        ? "00:00 · Awaiting supplied result" : "No final result supplied.")),
    ),
    p({ id: "input-help", class: "fixture-notice" }, "Arena keys remain mock intentions."),
    p({ class: "input-direction" }, "Direction: ", bind.input.direction),
    p({ class: "input-counts" }, derive(state => `Mock bomb presses: ${state.input.bombCount}`)),
  );
}

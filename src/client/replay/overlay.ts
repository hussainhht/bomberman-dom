import { button, createActionSchema, createApp, div, element, p, type Child, type Definitions, type ViewContext } from "Rel3c";
import InlinePlaybackWorker from "./playback.worker.ts?worker&inline";
import { createInitialMatchState, type AuthoritativeMatchState } from "./match-schema.js";
import type { PlaybackFailure, ReplayFrame } from "./playback-protocol.js";
import type { RetainedReplay } from "./types.js";
import { createFullscreenReplayArenaView } from "./view.js";
import { WorkerReplayPlayer, type WorkerPlaybackStatus } from "./worker-player.js";
import "./overlay.css";

const HOST_ID = "live-match-replay";

interface ReplayViewport {
  layout: { width: number; height: number };
}

interface PlaybackViewState extends AuthoritativeMatchState, ReplayViewport {
  playback: { status: WorkerPlaybackStatus; failure: PlaybackFailure | null };
}

const statuses = new Set(["preparing", "ready", "playing", "paused", "complete", "diverged", "disposed"]);
const failures = new Set(["invalid", "incompatible", "diverged", "worker"]);

const playbackViewSchema = createActionSchema<PlaybackViewState>()(({ action }) => ({
  showFrame: action((value: unknown): value is ReplayFrame =>
    typeof value === "object" && value !== null && "matchId" in value && typeof value.matchId === "string" &&
    "seq" in value && Number.isSafeInteger(value.seq) && "map" in value && typeof value.map === "object" &&
    value.map !== null, (draft, frame) => { Object.assign(draft, frame); }),
  setStatus: action((value: unknown): value is PlaybackViewState["playback"] =>
    typeof value === "object" && value !== null && "status" in value && typeof value.status === "string" &&
    statuses.has(value.status) && "failure" in value && (value.failure === null ||
      (typeof value.failure === "string" && failures.has(value.failure))), (draft, playback) => { draft.playback = playback; }),
  resize: action((value: unknown): value is ReplayViewport["layout"] =>
    typeof value === "object" && value !== null &&
    "width" in value && typeof value.width === "number" && Number.isFinite(value.width) &&
    "height" in value && typeof value.height === "number" && Number.isFinite(value.height),
  (draft, layout) => { draft.layout = layout; }),
}));

function statusMessage(playback: PlaybackViewState["playback"]): string {
  if (playback.status === "preparing") return "Preparing playback…";
  if (playback.failure === "incompatible") return "This recording is incompatible with the current playback version.";
  if (playback.failure === "diverged") return "Playback stopped because the recorded match could not be reproduced.";
  if (playback.failure === "invalid") return "This replay recording could not be verified.";
  return "Playback could not be prepared.";
}

export function createMatchReplayOverlay<S extends ReplayViewport, D extends Definitions<S>>(
  scope: ViewContext<S, D>,
  replay: RetainedReplay,
  close: () => void,
): Child {
  const initial = "initialState" in replay
    ? structuredClone(replay.initialState) as AuthoritativeMatchState
    : createInitialMatchState();

  // The live application already measures the viewport. Forward only its
  // resize updates to the isolated replay view.
  let live = true;
  const layout = scope.observe(state => state.layout, () => {
    queueMicrotask(() => {
      if (live) app.actions.resize({ ...layout.read() });
    });
  });
  const player = new WorkerReplayPlayer({
    createWorker: () => new InlinePlaybackWorker({ name: "match-replay-playback" }),
    onFrame: frame => app.actions.showFrame(frame),
    onStatus: (status, failure) => app.actions.setStatus({ status, failure }),
  });
  const app = createApp({
    initialState: { ...initial, layout: { ...layout.read() }, playback: { status: "preparing", failure: null } },
    schema: playbackViewSchema,
    view: context => {
      const disabled = context.derive(state => state.playback.status === "preparing" || state.playback.status === "diverged");
      return div({
        class: "replay-container",
        "data-playback-status": context.derive(state => state.playback.status),
        onKey: (key, event) => {
          if (key.type === "keydown" && key.key === "Escape" && !key.repeat && !key.isComposing &&
            !key.altKey && !key.ctrlKey && !key.metaKey) {
            event.preventDefault();
            close();
          }
        },
      },
        div({ class: "replay-stage-host", id: "replay-stage-host" },
          context.when(context.derive(state => state.matchId !== ""), createFullscreenReplayArenaView),
        ),
        div({ class: "replay-controls", role: "group", "aria-label": "Replay playback controls" },
          element("h2", { class: "replay-title" }, "Match Replay"),
          button({ type: "button", class: "replay-btn replay-play-btn", "aria-disabled": disabled, onClick: () => player.toggle() },
            context.derive(state => state.playback.status === "playing" ? "Pause" : "Play")),
          button({ type: "button", class: "replay-btn replay-restart-btn", "aria-disabled": disabled, onClick: () => player.restart() }, "Restart"),
          button({ type: "button", class: "replay-btn replay-back-btn", onClick: close }, "Back to Results"),
        ),
        context.when(context.derive(state => state.playback.status === "preparing" || state.playback.status === "diverged"), notice =>
          p({ class: "replay-notice", role: "status" }, notice.derive(state => statusMessage(state.playback))),
        ),
        context.when(context.derive(state => state.playback.status === "complete"), finish =>
          p({ class: "replay-outcome-banner", role: "status", dir: "auto" }, finish.derive(state =>
            state.outcome?.kind === "winner"
              ? `Winner: ${state.players[state.outcome.winnerPlayerId ?? ""]?.nickname ?? "Champion"}`
              : state.outcome?.kind === "draw" ? "Match Draw" : "Replay finished")),
        ),
      );
    },
  });

  scope.onDispose(() => {
    live = false;
    player.dispose();
    app.dispose();
  });
  scope.schedule("frame", () => {
    const target = document.getElementById(HOST_ID);
    if (!live || !target) return;
    app.mount(target);
    queueMicrotask(() => {
      if (!live) return;
      target.querySelector<HTMLElement>(".replay-back-btn")?.focus({ preventScroll: true });
      player.open(replay);
    });
  });

  return element("section", {
    id: HOST_ID,
    class: "replay-overlay live-replay-overlay",
    role: "dialog",
    "aria-modal": "true",
    "aria-label": "Offline match replay viewer",
  });
}

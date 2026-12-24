import { button, div, element, p, type Definitions, type ViewContext } from "Rel3c";
import type { CharacterAppearance } from "../../shared/constants.js";
import { createVictoryPerformer } from "../victory/performer.js";
import { createLeaderboard } from "./leaderboard.js";
import { createMatchReplayOverlay } from "../replay/overlay.js";
import { replayStore } from "../replay/store.js";
import type { ReplayReadiness } from "../replay/types.js";
import type { ArenaCommands, ArenaStateProps } from "./arena.js";
import "./arena-results.css";

function replayNotice(readiness: ReplayReadiness | null): string {
  if (readiness?.status === "preparing") return "Preparing replay…";
  if (readiness?.status === "unavailable") {
    switch (readiness.reason) {
      case "sequence-gap": return "Replay unavailable because some match updates were missing.";
      case "action-limit":
      case "byte-limit":
      case "baseline-limit": return "Replay unavailable because this match reached the recording limit.";
      case "worker-timeout":
      case "worker-backlog": return "Replay unavailable because recording could not keep up.";
    }
  }
  return "A complete replay is unavailable for this match.";
}

/** Joins a performance after its entrance, when only the quiet loop is left. */
const SETTLED_MS = -10_000;

const hasOnlineRoom = (state: Pick<ArenaStateProps, "connectionStatus" | "roomId">) =>
  state.connectionStatus === "open" && state.roomId !== null;

export function createArenaResults<S extends ArenaStateProps, D extends Definitions<S>>(
  context: ViewContext<S, D>,
  commands: Pick<ArenaCommands, "playAgain" | "returnToLobby" | "openReplay" | "closeReplay" | "leave" | "encore">,
) {
  return [
    context.when(context.derive(state => state.screen === "arena" && state.connectionStatus !== "open"), () =>
      element("section", { class: "arena-connection-notice", "aria-labelledby": "match-connection-heading" },
        div({ role: "status" }, element("h2", { id: "match-connection-heading", tabindex: -1 }, "Connection lost")),
        p(context.derive(state => state.resuming ? "Getting you back into the match…" : "Leave the match to make a fresh connection.")),
        button({ class: "arena-result-action leave-btn", type: "button", onClick: commands.leave }, "Leave Match"),
      ),
    ),
    context.when(context.derive(state => state.screen === "results" && state.postMatch.stage === "board"), results => {
      const readiness = results.computed(state => {
        const current = state.postMatch.replayReadiness;
        return current?.matchId === state.matchId ? current : null;
      });
      const rejoin = (go: () => void) => () => {
        if (hasOnlineRoom(results.state) && results.state.postMatch.rematchStatus !== "pending") go();
      };
      const pending = (state: Pick<ArenaStateProps, "connectionStatus" | "roomId" | "postMatch">) =>
        state.postMatch.rematchStatus === "pending" && hasOnlineRoom(state);
      // Poke the winner for an encore. The button stays put and keeps focus; only the act restarts.
      const performer = (appearance: CharacterAppearance) =>
        button({ type: "button", class: "winner-encore", "aria-label": "Play the winning celebration again", onClick: commands.encore },
          results.keyed(results.derive(state => [state.postMatch.encores]), count => count,
            encore => createVictoryPerformer(appearance, encore.key === 0 ? SETTLED_MS : 0)));
      const actions = [
        div({ class: "post-match-controls" },
          button({ type: "button", class: "arena-result-action play-again-btn",
            disabled: results.derive(state => !hasOnlineRoom(state)),
            "aria-disabled": results.derive(state => state.postMatch.rematchStatus === "pending"),
            onClick: rejoin(commands.playAgain),
          }, results.derive(state => pending(state) ? "Joining…" : "Play Again")),
          // Online, Play Again already gathers everyone in the room's lobby.
          results.state.solo ? button({ type: "button", class: "arena-result-action return-lobby-btn",
            disabled: results.derive(state => !hasOnlineRoom(state)), onClick: rejoin(commands.returnToLobby),
          }, "Return to Lobby") : null,
          button({ type: "button", class: "arena-result-action watch-replay-btn",
            disabled: results.derive(() => readiness.value?.status !== "ready"), onClick: commands.openReplay,
          }, "Watch Replay"),
          button({ type: "button", class: "arena-result-action leave-btn", onClick: commands.leave }, results.state.solo ? "Main Menu" : "Leave Room"),
        ),
        results.when(results.derive(() => readiness.value?.status !== "ready"), notice =>
          p({ class: "post-match-notice replay-preparation", role: "status" }, notice.derive(() => replayNotice(readiness.value))),
        ),
        results.when(results.derive(state => !hasOnlineRoom(state)), notice =>
          p({ class: "post-match-notice", role: "status" }, notice.derive(state => state.connectionStatus === "open"
            ? "This room is gone. Leave to find a new game."
            : state.resuming ? "Connection lost. Getting you back into the room…" : "Connection lost. Leave to make a fresh connection.")),
        ),
        results.when(results.derive(state => hasOnlineRoom(state) && state.postMatch.rematchStatus === "failed"), notice =>
          div({ class: "post-match-notice rematch-error", role: "alert" },
            p(notice.derive(state => state.postMatch.rematchError ?? "Rematch lobby unavailable.")),
            p("Play Again to retry, or leave to find a new game."),
          ),
        ),
      ];

      return [
        div({ class: "leaderboard-layer", hidden: results.derive(state => state.postMatch.replayActive) },
          createLeaderboard(results, state => ({
            outcome: state.outcome, standings: state.outcome?.standings ?? [],
            playerId: state.playerId, animate: state.postMatch.animateBoard,
          }), { performer, actions }),
        ),
        results.when(results.derive(state => state.postMatch.replayActive), scope => {
          const replay = replayStore.getCompleteReplay(scope.state.matchId);
          if (replay) return createMatchReplayOverlay(scope, replay, commands.closeReplay);
          return div({ class: "arena-results-overlay" },
            div({ class: "arena-results-card", role: "alert" },
              p("A complete replay is unavailable for this match."),
              button({ type: "button", class: "arena-result-action", onClick: commands.closeReplay }, "Back to Results"),
            ),
          );
        }),
      ];
    }),
  ];
}

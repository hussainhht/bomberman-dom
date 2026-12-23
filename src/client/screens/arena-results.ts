import { button, div, element, p, span, type Definitions, type ViewContext } from "Rel3c";
import type { FixturePlayer } from "../arena/fixture.js";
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

const hasOnlineRoom = (state: Pick<ArenaStateProps, "connectionStatus" | "roomId">) =>
  state.connectionStatus === "open" && state.roomId !== null;

export function createArenaResults<S extends ArenaStateProps, D extends Definitions<S>>(
  context: ViewContext<S, D>,
  commands: Pick<ArenaCommands, "playAgain" | "openReplay" | "closeReplay" | "leave">,
) {
  return [
    context.when(context.derive(state => state.screen === "arena" && state.connectionStatus !== "open"), () =>
      element("section", { class: "arena-connection-notice", "aria-labelledby": "match-connection-heading" },
        div({ role: "status" }, element("h2", { id: "match-connection-heading", tabindex: -1 }, "Connection lost")),
        p("Leave the match to make a fresh connection."),
        button({ class: "arena-result-action leave-btn", type: "button", onClick: commands.leave }, "Leave Match"),
      ),
    ),
    context.when(context.derive(state => state.screen === "results"), results => {
      const readiness = results.computed(state => {
        const current = state.postMatch.replayReadiness;
        return current?.matchId === state.matchId ? current : null;
      });
      // Winner first, then by lives left.
      const players = results.derive(state => state.sceneEntities.filter(
        (entity): entity is FixturePlayer => entity.kind === "player",
      ).sort((a, b) => Number(b.id === state.outcome?.winnerPlayerId) - Number(a.id === state.outcome?.winnerPlayerId)
        || b.lives - a.lives || (a.id < b.id ? -1 : 1)));
      const localWon = (state: Pick<ArenaStateProps, "outcome" | "playerId">) =>
        state.outcome?.kind === "winner" && state.outcome.winnerPlayerId === state.playerId;
      const verdict = results.derive(state => localWon(state) ? "You win" : state.outcome?.kind === "winner" ? "Round over" : "Draw");
      const heading = results.derive(state => {
        if (state.outcome?.kind === "winner") {
          const winner = state.sceneEntities.find(
            (entity): entity is FixturePlayer => entity.kind === "player" && entity.id === state.outcome?.winnerPlayerId,
          );
          return winner ? `${winner.name} wins` : "Winner declared";
        }
        return state.outcome?.kind === "draw" ? "Match draw" : "Match finished";
      });
      const reason = results.derive(state => {
        switch (state.outcome?.reason) {
          case "last_player_standing": return "Last player standing";
          case "no_survivors": return "No survivors";
          case "time_limit": return "Time expired at 5:00";
          default: return "";
        }
      });
      const playAgain = () => {
        if (hasOnlineRoom(results.state) && results.state.postMatch.rematchStatus !== "pending") commands.playAgain();
      };

      return [
        div({ class: "arena-results-overlay", hidden: results.derive(state => state.postMatch.replayActive) },
          results.when(results.derive(localWon), () =>
            div({ class: "arena-confetti", "aria-hidden": "true" }, Array.from({ length: 18 }, () => span()))),
          element("section", { class: "post-match-panel arena-results-card", "aria-labelledby": "match-results-heading" },
            div({ class: "arena-results-outcome", role: "status" },
              p({ class: results.derive(state => `arena-results-verdict${localWon(state) ? " is-win" : ""}`) }, verdict),
              element("h2", { class: "finish-heading", id: "match-results-heading", tabindex: -1 }, heading),
              p({ class: "finish-reason" }, reason),
            ),
            element("ul", { class: "arena-final-roster", "aria-label": "Final player lives" },
              results.keyed(players, player => player.id, player =>
                element("li", { class: player.derive(() => `arena-final-player${player.value.id === results.state.outcome?.winnerPlayerId ? " is-winner" : ""}`) },
                  span({ class: player.derive(() => `identity ${player.value.appearance}`), "aria-hidden": "true" }),
                  div({ class: "arena-final-identity" },
                    span({ class: "arena-final-name", dir: "auto" }, player.item.name),
                    span({ class: "arena-final-character" }, player.item.character),
                  ),
                  span({ class: "arena-final-lives" }, player.derive(() =>
                    `${player.value.lives} ${player.value.lives === 1 ? "life" : "lives"}`,
                  )),
                ),
              ),
            ),
            div({ class: "post-match-controls" },
              button({ type: "button", class: "arena-result-action play-again-btn",
                disabled: results.derive(state => !hasOnlineRoom(state)),
                "aria-disabled": results.derive(state => state.postMatch.rematchStatus === "pending"),
                onClick: playAgain,
              }, results.derive(state => state.postMatch.rematchStatus === "pending" && hasOnlineRoom(state) ? "Joining rematch…" : "Play Again")),
              button({ type: "button", class: "arena-result-action watch-replay-btn",
                disabled: results.derive(() => readiness.value?.status !== "ready"), onClick: commands.openReplay,
              }, "Watch Replay"),
              button({ type: "button", class: "arena-result-action leave-btn", onClick: commands.leave }, "Leave Match"),
            ),
            results.when(results.derive(() => readiness.value?.status !== "ready"), notice =>
              p({ class: "post-match-notice replay-preparation", role: "status" }, notice.derive(() => replayNotice(readiness.value))),
            ),
            results.when(results.derive(state => !hasOnlineRoom(state)), notice =>
              p({ class: "post-match-notice", role: "status" }, notice.derive(state => state.connectionStatus === "open"
                ? "This room has expired. Leave Match to find a new game."
                : "Connection lost. Leave Match to make a fresh connection.")),
            ),
            results.when(results.derive(state => hasOnlineRoom(state) && state.postMatch.rematchStatus === "failed"), notice =>
              div({ class: "post-match-notice rematch-error", role: "alert" },
                p(notice.derive(state => state.postMatch.rematchError ?? "Rematch lobby unavailable.")),
                p("Play Again to retry, or Leave Match to find a new game."),
              ),
            ),
          ),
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

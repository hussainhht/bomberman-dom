import { button, div, element, p, span, type ViewContext } from "Rel3c";
import { MAP_DESCRIPTIONS, MAP_LABELS, type MapId } from "../../shared/constants.js";
import { MAP_VOTE_DURATION_MS, tallyMapVotes, type MapVoteState } from "../../shared/map-vote.js";
import type { RoomPlayerSummary } from "../session/lifecycle.js";
import { mapPreviewUrl } from "../arena/map-pieces.js";
import { touchEnabled } from "../input/touch.js";
import "./map-vote.css";

export interface MapVoteOverlayProps {
  phase: "waiting" | "countdown";
  countdownSeconds: number;
  mapVote: MapVoteState | null;
  players: RoomPlayerSummary[];
  playerId: string | null;
  connectionStatus: string;
}

export function createMapVoteOverlay<S extends MapVoteOverlayProps>(
  context: ViewContext<S, any>,
  onVote: (mapId: MapId) => boolean,
) {
  const { derive } = context;
  // Bots in an online room leave the choice to people.
  const voters = (s: MapVoteOverlayProps) => Math.max(1, s.players.filter(player => !player.isBot).length);

  return context.when(derive(s => s.phase === "countdown" && s.mapVote !== null), () =>
    div({ class: "map-vote-layer", role: "region", "aria-label": "Map vote" },
      element("section", { class: "map-vote-panel", "aria-labelledby": "map-vote-heading" },
        element("header", { class: "map-vote-header" },
          div({ class: "map-vote-title-group" },
            span({ class: "map-vote-eyebrow" }, "NEXT ARENA · 3 RANDOM MAPS"),
            element("h2", { id: "map-vote-heading" }, "Vote for the Map"),
          ),
          div({ class: "map-vote-timer-box", role: "timer", "aria-live": "off", "aria-label": derive(s => `${s.countdownSeconds} seconds left to vote`) },
            span({ class: "map-vote-timer-label" }, "STARTS IN"),
            span({ class: derive(s => `map-vote-timer-digits${s.countdownSeconds <= 3 ? " is-urgent" : ""}`) },
              derive(s => `00:${String(Math.max(0, s.countdownSeconds)).padStart(2, "0")}`)),
          ),
        ),
        div({ class: "map-vote-progress", "aria-hidden": "true" },
          span({ class: "map-vote-progress-fill", style: {
            transform: derive(s => `scaleX(${Math.max(0, Math.min(1, s.countdownSeconds / (MAP_VOTE_DURATION_MS / 1000)))})`),
          } }),
        ),
        div({ class: "map-vote-grid", role: "group", "aria-label": "Arena candidates" },
          [0, 1, 2].map(index => {
            const candidate = context.computed(s => s.mapVote?.candidates[index] ?? null);
            const voteStats = context.computed(s => {
              const vote = s.mapVote;
              const id = candidate.value;
              if (!vote || !id) return { count: 0, total: 0, leading: false, picked: false, voters: [] as { id: string; label: string; local: boolean }[] };
              const counts = tallyMapVotes(vote.candidates, vote.votes);
              const count = counts.get(id) ?? 0;
              let maxVotes = 0;
              for (const c of counts.values()) if (c > maxVotes) maxVotes = c;
              const total = Object.keys(vote.votes).length;
              const picked = s.playerId !== null && vote.votes[s.playerId] === id;
              const voters = Object.entries(vote.votes)
                .filter(([, votedMap]) => votedMap === id)
                .map(([voterId]) => {
                  const member = s.players.find(player => player.id === voterId);
                  return {
                    id: voterId,
                    label: voterId === s.playerId ? "You" : (member?.nickname ?? "Player"),
                    local: voterId === s.playerId,
                  };
                });
              return { count, total, leading: maxVotes > 0 && count === maxVotes, picked, voters };
            });

            return button({
              type: "button",
              class: derive(() => {
                const { leading, picked } = voteStats.value;
                return `map-vote-card${picked ? " is-picked" : ""}${leading ? " is-leading" : ""}`;
              }),
              "aria-pressed": derive(() => voteStats.value.picked),
              disabled: derive(s => s.connectionStatus !== "open" || candidate.value === null),
              onClick: () => {
                const id = candidate.value;
                if (id) onVote(id);
              },
            },
              div({ class: "map-vote-media" },
                element("img", {
                  class: "map-vote-preview",
                  src: derive(() => candidate.value ? mapPreviewUrl(candidate.value) : ""),
                  alt: "",
                  draggable: false,
                }),
                !touchEnabled ? span({ class: "map-vote-hotkey", "aria-hidden": "true" }, String(index + 1)) : null,
                span({ class: "map-vote-count-pill" }, derive(() => {
                  const { count, leading } = voteStats.value;
                  const unit = count === 1 ? "vote" : "votes";
                  return leading ? `${count} ${unit} · Leading` : `${count} ${unit}`;
                })),
              ),
              div({ class: "map-vote-body" },
                div({ class: "map-vote-name-row" },
                  span({ class: "map-vote-name" }, derive(() => candidate.value ? MAP_LABELS[candidate.value] : "")),
                  span({ class: "map-vote-your-tag" }, derive(() => voteStats.value.picked ? "Your vote" : "")),
                ),
                p({ class: "map-vote-desc" }, derive(() => candidate.value ? MAP_DESCRIPTIONS[candidate.value] : "")),
                div({ class: "map-vote-share", "aria-hidden": "true" },
                  span({ class: "map-vote-share-fill", style: {
                    transform: derive(s => {
                      return `scaleX(${Math.min(1, voteStats.value.count / voters(s))})`;
                    }),
                  } }),
                ),
                div({ class: "map-vote-voters" },
                  derive(() => voteStats.value.voters.length === 0
                    ? "No votes yet"
                    : voteStats.value.voters.map(v => v.label).join(" · ")),
                ),
              ),
            );
          }),
        ),
        p({ class: "map-vote-footer" }, derive(s => {
          const vote = s.mapVote;
          if (!vote) return "";
          const mine = s.playerId ? vote.votes[s.playerId] : undefined;
          const total = Object.keys(vote.votes).length;
          if (mine) return `Voted for ${MAP_LABELS[mine]} · ${total}/${voters(s)} votes cast · Click another card to switch`;
          return touchEnabled
            ? `Tap a map to vote · ${total}/${voters(s)} votes cast`
            : `Click a map or press 1, 2, 3 to vote · ${total}/${voters(s)} votes cast`;
        })),
      ),
    ),
  );
}

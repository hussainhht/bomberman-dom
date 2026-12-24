import { div, element, li, p, span, type ViewContext } from "Rel3c";
import {
  CHARACTER_APPEARANCES, CHARACTER_FULL_NAMES, DEFAULT_CHARACTER_ID, isCharacterId,
  type CharacterAppearance, type CharacterId,
} from "../../shared/constants.js";
import type { StandingRecord } from "../../shared/standings.js";
import { assetRoot } from "../local/mode.js";
import "./leaderboard.css";

export interface LeaderboardView {
  outcome: {
    kind: "winner" | "draw";
    winnerPlayerId: string | null;
    reason: "last_player_standing" | "no_survivors" | "time_limit" | "only_bots_left";
  } | null;
  /** Already ranked by the server. Never re-rank. */
  standings: readonly StandingRecord[];
  playerId: string | null;
  /** False shows final values at once (skip or reduced motion). */
  animate: boolean;
}

export function formatSurvival(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function placementLabel(placement: number): string {
  const suffix = placement % 100 >= 11 && placement % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][placement % 10] ?? "th";
  return `${placement}${suffix}`;
}

/**
 * A winner is showcased alone and leaves the rows. A draw showcases the tied
 * first places and still lists everybody. Server order is kept.
 */
export function splitStandings(outcome: LeaderboardView["outcome"], standings: readonly StandingRecord[]) {
  const winner = outcome?.kind === "winner"
    ? standings.find(record => record.playerId === outcome.winnerPlayerId)
    : undefined;
  if (winner) return { showcase: [winner], rows: standings.filter(record => record !== winner) };
  return {
    showcase: outcome?.kind === "draw" ? standings.filter(record => record.placement === 1) : [],
    rows: [...standings],
  };
}

export function headingParts(outcome: LeaderboardView["outcome"], standings: readonly StandingRecord[]) {
  if (outcome?.kind === "draw") return { name: "", text: "Match draw" };
  const winner = outcome?.kind === "winner" ? splitStandings(outcome, standings).showcase[0] : undefined;
  if (winner) return { name: winner.nickname, text: " wins" };
  return { name: "", text: "Match finished" };
}

export function reasonText(outcome: LeaderboardView["outcome"]): string {
  switch (outcome?.reason) {
    case "last_player_standing": return "Last one standing";
    case "no_survivors": return outcome.kind === "winner" ? "Nobody survived. The best score wins" : "Nobody survived";
    case "time_limit": return outcome.kind === "winner" ? "Time ran out. The best score wins" : "Time ran out";
    case "only_bots_left": return "Only bots were left";
    default: return "";
  }
}

const characterOf = (record: StandingRecord): CharacterId =>
  isCharacterId(record.characterId) ? record.characterId : DEFAULT_CHARACTER_ID;

const asset = (name: string) => `${assetRoot}medals/${name}.svg`;
const icon = (name: string, className: string) =>
  element("img", { class: className, src: asset(name), alt: "", draggable: false });

const ROW_STEP_MS = 280;
/** The winner takes their place first. */
const FIRST_ROW_MS = 550;

type FigureKind = "eliminations" | "survival" | "crate" | "powerup";
const FIGURES: Record<FigureKind, { label: string; read: (record: StandingRecord) => number }> = {
  eliminations: { label: "Eliminations", read: record => record.eliminations },
  survival: { label: "Survived", read: record => record.survivalMs },
  crate: { label: "Crates", read: record => record.cratesDestroyed },
  powerup: { label: "Power-ups", read: record => record.powerupsCollected },
};

export function createLeaderboard<S>(
  context: ViewContext<S, any>,
  read: (state: S) => LeaderboardView,
  slots: { performer: (appearance: CharacterAppearance) => unknown; actions: unknown },
) {
  const { derive } = context;
  const split = context.computed(state => {
    const view = read(state as S);
    return splitStandings(view.outcome, view.standings);
  });
  const heading = context.computed(state => {
    const view = read(state as S);
    return headingParts(view.outcome, view.standings);
  });

  // `record` must be read inside the bindings so a rematch or late row update stays live.
  const figure = (kind: FigureKind, record: () => StandingRecord | undefined, compact = false) => {
    const { label, read: value } = FIGURES[kind];
    const raw = () => { const current = record(); return current ? value(current) : 0; };
    const final = () => kind === "survival" ? formatSurvival(raw()) : String(raw());
    const counter = (className: string, target: () => number) => span({
      class: `lb-count ${className}`,
      style: { "--lb-target": derive(() => String(target())) },
    });
    return div({ class: `lb-figure lb-${kind}${compact ? " is-compact" : ""}`, title: label },
      icon(`icon-${kind === "crate" ? "crate" : kind}`, "lb-icon"),
      span({ class: "lb-value", "aria-hidden": "true" },
        kind === "survival"
          ? [
            counter("lb-minutes", () => Math.floor(raw() / 60000)),
            span(":"),
            counter("lb-seconds", () => Math.floor(raw() / 1000) % 60),
          ]
          : counter("lb-number", raw),
      ),
      span({ class: compact ? "lb-hidden" : "lb-label", "aria-hidden": "true" }, label),
      span({ class: "lb-hidden" }, derive(() => `${label}: ${final()}`)),
    );
  };

  // Portraits reuse the arena's identity classes: the front frame of each idle sheet.
  const portrait = (record: () => StandingRecord) => span({
    class: derive(() => `lb-portrait identity ${CHARACTER_APPEARANCES[characterOf(record())]}`),
    "aria-hidden": "true",
  });

  const isYou = (record: StandingRecord) => read(context.state as S).playerId === record.playerId;

  return element("section", {
    class: derive(state => {
      const view = read(state as S);
      return `post-match-panel leaderboard${view.animate ? " is-animated" : ""}`
        + `${view.outcome?.kind === "draw" ? " is-draw" : " is-win"}`;
    }),
    style: {
      "--lb-reveal": derive(() => `${FIRST_ROW_MS + split.value.rows.length * ROW_STEP_MS}ms`),
      "--lb-rows": derive(() => String(Math.max(1, split.value.rows.length))),
    },
    "aria-labelledby": "match-results-heading",
  },
    div({ class: "lb-show" },
      div({ class: "lb-title", role: "status" },
        p({ class: "lb-kicker" }, derive(state => {
          const view = read(state as S);
          if (view.outcome?.kind === "draw") return "No winner";
          return view.outcome?.winnerPlayerId === view.playerId ? "You win" : "Winner";
        })),
        element("h2", { class: "finish-heading", id: "match-results-heading", tabindex: -1 },
          span({ class: "lb-win-name", dir: "auto" }, derive(() => heading.value.name)),
          span({ class: "lb-win-text" }, derive(() => heading.value.text)),
        ),
        p({ class: "finish-reason" }, derive(state => reasonText(read(state as S).outcome))),
      ),
      context.when(derive(state => read(state as S).outcome?.kind === "winner"), scope => {
        const winner = () => split.value.showcase[0];
        return div({
          class: scope.derive(() => {
            const record = winner();
            return `lb-stage${record && isYou(record) ? " is-you" : ""}`;
          }),
          "data-player-id": scope.derive(() => winner()?.playerId ?? ""),
        },
          div({ class: "lb-beam", "aria-hidden": "true" }),
          div({ class: "lb-confetti", "aria-hidden": "true" }, Array.from({ length: 10 }, () => span())),
          div({ class: "lb-podium-top" },
            icon("trophy", "lb-trophy"),
            div({ class: "lb-performer" },
              scope.keyed(
                scope.derive(() => {
                  const record = winner();
                  return record ? [CHARACTER_APPEARANCES[characterOf(record)]] : [];
                }),
                appearance => appearance,
                item => slots.performer(item.value as CharacterAppearance) as never,
              ),
            ),
            icon("medal-gold", "lb-gold"),
          ),
          div({ class: "lb-podium" },
            p({ class: "lb-character" }, scope.derive(() => {
              const record = winner();
              return record ? CHARACTER_FULL_NAMES[characterOf(record)] : "";
            })),
            div({ class: "lb-podium-figures" },
              figure("eliminations", winner),
              figure("survival", winner),
              figure("crate", winner),
              figure("powerup", winner),
            ),
          ),
        );
      }),
      context.when(derive(state => read(state as S).outcome?.kind === "draw"), scope =>
        div({
          class: "lb-tie",
          style: { "--lb-tied": scope.derive(() => String(Math.max(1, split.value.showcase.length))) },
        },
          scope.keyed(scope.derive(() => split.value.showcase), record => record.playerId, item =>
            div({ class: item.derive(() => `lb-tied${isYou(item.value as StandingRecord) ? " is-you" : ""}`) },
              portrait(() => item.value as StandingRecord),
              div({ class: "lb-tied-base" },
                span({ class: "lb-tied-name", dir: "auto" }, item.derive(() => item.value.nickname)),
                span({ class: "lb-tied-place" }, item.derive(() => placementLabel(item.value.placement))),
              ),
            )),
        ),
      ),
    ),
    div({ class: "lb-board" },
      element("ol", { class: "leaderboard-rows", "aria-label": "Final ranking" },
        context.keyed(derive(() => split.value.rows), record => record.playerId, row => {
          const record = () => row.value as StandingRecord;
          return li({
            class: row.derive(() =>
              `lb-row place-${record().placement}${isYou(record()) ? " is-you" : ""}${record().departed ? " is-left" : ""}`),
            "data-player-id": row.key as string,
            "data-placement": row.derive(() => String(row.value.placement)),
            // Last place enters first and the ranking builds up to the top.
            style: { "--lb-delay": row.derive(() =>
              `${FIRST_ROW_MS + Math.max(0, split.value.rows.length - 1 - row.position) * ROW_STEP_MS}ms`) },
          },
            div({ class: "lb-rank" },
              row.when(row.derive(() => record().placement <= 3), medal =>
                element("img", {
                  class: "lb-medal", alt: "", draggable: false,
                  src: medal.derive(() => asset(`medal-${["gold", "silver", "bronze"][record().placement - 1] ?? "bronze"}`)),
                }),
                plain => span({ class: "lb-plain-rank", "aria-hidden": "true" }, plain.derive(() => String(record().placement))),
              ),
              span({ class: "lb-hidden" }, row.derive(() => `${placementLabel(record().placement)} place`)),
            ),
            portrait(record),
            div({ class: "lb-who" },
              div({ class: "lb-name-line" },
                span({ class: "lb-name", dir: "auto" }, row.derive(() => row.value.nickname)),
                row.when(row.derive(() => isYou(record())), () => span({ class: "lb-you" }, "YOU")),
              ),
              div({ class: "lb-sub" },
                row.when(row.derive(() => record().departed), () => span({ class: "lb-left" }, "Left")),
                span({ class: "lb-character-name" }, row.derive(() => CHARACTER_FULL_NAMES[characterOf(record())])),
              ),
              div({ class: "lb-minor" },
                figure("crate", record, true),
                figure("powerup", record, true),
              ),
            ),
            figure("eliminations", record),
            figure("survival", record),
          );
        }),
      ),
    ),
    div({ class: "lb-actions" }, slots.actions as never),
  );
}

import { button, div, element, p, span, type Definitions, type FrameworkEvent, type ViewContext } from "Rel3c";
import { BOT_DIFFICULTIES, type BotDifficulty } from "../../shared/bots.js";
import type { RoomVisibility } from "../../shared/constants.js";
import type { JoinRequestSummary } from "../../shared/protocol/rooms.js";
import type { RoomPlayerSummary } from "../session/lifecycle.js";

/** How many people have pressed Ready. Bots always are, and people who are away do not count. */
export function readySummary(players: readonly Pick<RoomPlayerSummary, "id" | "isBot" | "isAway" | "isReady">[], playerId: string | null) {
  const people = players.filter(player => !player.isBot && !player.isAway);
  const ready = people.filter(player => player.isReady).length;
  return {
    ready, people: people.length,
    mine: players.some(player => player.id === playerId && player.isReady),
    /** A countdown needs two filled seats, bots included. */
    short: players.length < 2,
  };
}

export function waitLine(players: Parameters<typeof readySummary>[0]): string {
  const { ready, people, short } = readySummary(players, null);
  if (short) return "WAITING FOR MORE CREW";
  return ready < people ? `WAITING FOR ${people - ready} TO BE READY` : "STARTING…";
}

interface ControlState {
  visibility: RoomVisibility;
  connectionStatus: string;
  phase: "waiting" | "countdown";
  isHost: boolean;
  players: RoomPlayerSummary[];
  playerId: string | null;
  botDifficulty: BotDifficulty;
  joinRequests: JoinRequestSummary[];
}

const VISIBILITY = {
  public: { word: "Public", hint: "Anyone can join" },
  private: { word: "Private", hint: "Code or your OK" },
} as const;

const visibilityFace = (visibility: RoomVisibility) => [
  span({ class: `lobby-visibility-icon is-${visibility}`, "aria-hidden": "true" }),
  span({ class: "lobby-visibility-word" }, VISIBILITY[visibility].word),
  span({ class: "lobby-visibility-hint" }, VISIBILITY[visibility].hint),
];

export function createVisibilityControl<S extends ControlState, D extends Definitions<S>>(
  context: ViewContext<S, D>, choose: (visibility: RoomVisibility) => void,
) {
  const { derive } = context;
  return context.when(derive(s => s.isHost), () => div({ class: "lobby-visibility-control", role: "group", "aria-label": "Who can join" },
    (["public", "private"] as const).map(visibility => button({ type: "button", class: "lobby-visibility-option",
      "data-visibility": visibility,
      "aria-pressed": derive(s => s.visibility === visibility),
      "aria-disabled": derive(s => s.connectionStatus !== "open"),
      onClick: () => {
        if (context.state.connectionStatus === "open" && context.state.visibility !== visibility) choose(visibility);
      },
    }, visibilityFace(visibility))),
  ), () => div({ class: "lobby-visibility", "data-visibility": derive(s => s.visibility) },
    context.when(derive(s => s.visibility === "private"), () => visibilityFace("private"), () => visibilityFace("public")),
  ));
}

export function createReadyControl<S extends ControlState, D extends Definitions<S>>(
  context: ViewContext<S, D>, setReady: (ready: boolean) => void,
) {
  const { derive } = context;
  const blocked = (s: { connectionStatus: string; phase: string; players: readonly RoomPlayerSummary[]; playerId: string | null }) => {
    const summary = readySummary(s.players, s.playerId);
    return s.connectionStatus !== "open" || s.phase !== "waiting" || (summary.short && !summary.mine);
  };
  // Never removed or natively disabled: a focused button that blurs during a render breaks Rel3c.
  return div({ class: derive(s => `lobby-ready${s.phase === "waiting" ? "" : " is-gone"}`) },
    button({ type: "button", class: "lobby-ready-button",
      "aria-pressed": derive(s => readySummary(s.players, s.playerId).mine),
      "aria-disabled": derive(s => blocked(s)),
      onClick: () => { if (!blocked(context.state)) setReady(!readySummary(context.state.players, context.state.playerId).mine); },
    }, "Ready", span({ class: "lobby-check", "aria-hidden": "true" })),
    span({ class: "lobby-ready-count" }, derive(s => {
      const summary = readySummary(s.players, s.playerId);
      return `${summary.ready} / ${summary.people} ready`;
    })),
    p({ class: "lobby-ready-hint" }, derive(s => readySummary(s.players, s.playerId).short ? "Add a bot or wait for a friend" : "")),
  );
}

/** Solo play has nobody to wait for, so one button takes Ready's place. */
export function createStartControl<S extends ControlState, D extends Definitions<S>>(
  context: ViewContext<S, D>, start: () => void,
) {
  const { derive } = context;
  const open = (s: { connectionStatus: string; phase: string; isHost: boolean }) =>
    s.isHost && s.phase === "waiting" && s.connectionStatus === "open";
  // Faded, never removed, for the same reason as Ready.
  return div({ class: derive(s => `lobby-ready is-solo${s.phase === "waiting" ? "" : " is-gone"}`) },
    button({ type: "button", class: "lobby-ready-button lobby-start",
      "aria-disabled": derive(s => !open(s)),
      onClick: () => { if (open(context.state)) start(); },
    }, "Start"),
  );
}

const DIFFICULTY = {
  easy: { word: "Easy", hint: "Slow to react, rarely attacks" },
  hard: { word: "Hard", hint: "Hunts you" },
} as const;

export function createDifficultyControl<S extends ControlState, D extends Definitions<S>>(
  context: ViewContext<S, D>, choose: (difficulty: BotDifficulty) => void,
) {
  const { derive } = context;
  return context.when(derive(s => s.isHost), () => div({ class: "lobby-size-control lobby-difficulty", role: "group", "aria-label": "Bot difficulty" },
    span({ class: "lobby-hud-label" }, "Bot level"),
    // Shares the size buttons' class so the app's focus handoff covers locking.
    div({ class: "lobby-size-row" }, BOT_DIFFICULTIES.map(level => button({ type: "button",
      class: "lobby-hud-button lobby-size-button lobby-difficulty-button", "data-difficulty": level,
      title: DIFFICULTY[level].hint,
      "aria-pressed": derive(s => s.botDifficulty === level),
      disabled: derive(s => s.phase !== "waiting" || s.connectionStatus !== "open"),
      onClick: () => choose(level) }, DIFFICULTY[level].word))),
    span({ class: "lobby-difficulty-hint" }, derive(s => DIFFICULTY[s.botDifficulty].hint)),
  ), () => span({ class: "lobby-hud-label lobby-size-readout lobby-difficulty-readout" }, derive(s =>
    s.players.some(player => player.isBot) ? `BOT LEVEL · ${DIFFICULTY[s.botDifficulty].word.toUpperCase()}` : "")));
}

const SHOWN_REQUESTS = 3;

export function createJoinRequests<S extends ControlState, D extends Definitions<S>>(
  context: ViewContext<S, D>, answer: (joinRequestId: string, accept: boolean) => void,
) {
  const { derive } = context;
  const names = (s: { joinRequests: readonly JoinRequestSummary[] }) => s.joinRequests.map(request => request.nickname);

  // The card and its three rows stay mounted and only fade out, so an answered
  // or withdrawn request never removes the button that holds focus.
  const row = (index: number) => {
    const at = (s: { joinRequests: readonly JoinRequestSummary[] }) => s.joinRequests[index];
    const act = (accept: boolean) => (event: FrameworkEvent) => {
      const request = context.state.joinRequests[index];
      // The next request slides into this row, so a double click must not answer it too.
      if (!request || !context.state.isHost || (event.nativeEvent as MouseEvent).detail > 1) return;
      answer(request.id, accept);
    };
    const choice = (accept: boolean, word: string) => button({ type: "button",
      class: `lobby-join-${accept ? "accept" : "decline"}`,
      "aria-label": derive(s => `${word} ${at(s)?.nickname ?? ""}`),
      "aria-disabled": derive(s => !at(s)),
      tabindex: derive(s => at(s) ? 0 : -1),
      on: { click: act(accept) },
    }, word);
    return div({ class: derive(s => `lobby-join-row${at(s) ? "" : " is-empty"}`) },
      span({ class: "lobby-join-name" }, element("strong", { dir: "auto" }, derive(s => at(s)?.nickname ?? "")),
        span({ class: "lobby-join-suffix" }, " wants to join")),
      choice(true, "Accept"), choice(false, "Decline"),
    );
  };

  return [
    div({ class: derive(s => `lobby-join-card${s.isHost && s.joinRequests.length ? "" : " is-empty"}`) },
      element("h2", { class: "lobby-join-heading", role: "status" }, derive(s => !s.isHost || !s.joinRequests.length ? "" : "At the door"),
        span({ class: "lobby-sr" }, derive(s => !s.isHost || !s.joinRequests.length ? "" :
          `: ${names(s).join(", ")} ${s.joinRequests.length === 1 ? "wants" : "want"} to join`))),
      Array.from({ length: SHOWN_REQUESTS }, (_, index) => row(index)),
      span({ class: "lobby-join-more" }, derive(s => s.joinRequests.length > SHOWN_REQUESTS ? `+${s.joinRequests.length - SHOWN_REQUESTS} more` : "")),
      // Short screens show one row, so they count from the first.
      span({ class: "lobby-join-more-short" }, derive(s => s.joinRequests.length > 1 ? `+${s.joinRequests.length - 1} more` : "")),
    ),
    p({ class: "lobby-join-waiting", role: "status" }, derive(s => s.isHost || !s.joinRequests.length ? "" :
      `${names(s).join(", ")} ${s.joinRequests.length === 1 ? "is" : "are"} waiting for the host`)),
  ];
}

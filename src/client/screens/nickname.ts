import {
  createActionSchema,
  element,
  form,
  label,
  input,
  button,
  p,
  type ActionBuilder,
  type AppConfig,
} from "Rel3c";
import { MAX_PLAYERS } from "../../shared/constants.js";
import { hasNicknameText } from "../../shared/protocol/join.js";
import { isLobbyRoomUpdateMessage } from "../../shared/protocol/room.js";
import type { Room } from "../../shared/types.js";
import { createCountdownTicker } from "../countdown.js";
import type { JoinSendFailure, JoinSendResult } from "../network/requests.js";

export type NicknameState = {
  nicknameDraft: string;
  codeDraft: string;
  feedback: string;
  room: Room | null;
  // Display-only whole seconds, derived from the server's countdown deadline and the
  // estimated server clock; null while synchronizing. Never an authority.
  countdownSeconds: number | null;
  // Transient label for the Copy code button; the clipboard itself stays outside state.
  copyStatus: "idle" | "copied";
};

const COPIED_LABEL_MS = 2000;
const MANUAL_COPY_FEEDBACK = "Select the room code and copy it manually.";

const isString = (value: unknown): value is string => typeof value === "string";
const isCountdownSeconds = (value: unknown): value is number | null =>
  value === null || (Number.isSafeInteger(value) && (value as number) >= 0);
const isCopyStatus = (value: unknown): value is NicknameState["copyStatus"] =>
  value === "idle" || value === "copied";
// Seat indexes with no member yet. The server never publishes more than MAX_PLAYERS
// members, and a longer roster would simply yield no placeholders.
const openSeats = (members: number): number[] =>
  Array.from(
    { length: Math.max(0, MAX_PLAYERS - members) },
    (_, seat) => members + seat,
  );
const isRoom = (value: unknown): value is Room => {
  if (!value || typeof value !== "object" || !("id" in value)) return false;
  return isLobbyRoomUpdateMessage({
    protocolVersion: 1,
    type: "room:update",
    roomId: value.id,
    payload: value as Record<string, unknown>,
  });
};
const defineActions = ({ action }: ActionBuilder<NicknameState>) => ({
  editNickname: action(isString, (draft, nickname) => {
    draft.nicknameDraft = nickname;
    draft.feedback = "";
  }),
  editCode: action(isString, (draft, code) => {
    draft.codeDraft = code;
    draft.feedback = "";
  }),
  showFeedback: action(isString, (draft, feedback) => {
    draft.feedback = feedback;
  }),
  showCountdown: action(isCountdownSeconds, (draft, seconds) => {
    if (draft.countdownSeconds !== seconds) draft.countdownSeconds = seconds;
  }),
  setCopyStatus: action(isCopyStatus, (draft, status) => {
    if (draft.copyStatus !== status) draft.copyStatus = status;
  }),
  showRoom: action(isRoom, (draft, room) => {
    // A cancelled or replaced deadline restarts the display from fresh authority.
    if (
      room.phase !== "countdown" ||
      draft.room?.deadlineMs !== room.deadlineMs
    )
      draft.countdownSeconds = null;
    draft.room = {
      id: room.id,
      code: room.code,
      visibility: room.visibility,
      phase: room.phase,
      hostPlayerId: room.hostPlayerId,
      deadlineMs: room.deadlineMs,
      players: room.players.map((player) => ({
        id: player.id,
        nickname: player.nickname,
      })),
    };
    draft.feedback = "";
  }),
  exitRoom: action(isString, (draft, feedback) => {
    draft.room = null;
    draft.countdownSeconds = null;
    draft.copyStatus = "idle";
    draft.feedback = feedback;
  }),
});
const schema = createActionSchema<NicknameState>({ version: "nickname/2" })(
  defineActions,
);

const failures: Record<JoinSendFailure, string> = {
  empty_nickname: "Enter a nickname before joining.",
  invalid_code:
    "Enter six letters A–Z, excluding I and O, with no spaces or digits.",
  not_connected:
    "The connection is not ready. Keep your inputs and try Connect before joining again.",
  too_large: "This request is too large. Shorten your inputs and try again.",
  send_failed:
    "The join request could not be sent. Your inputs have been kept.",
  request_id_exhausted:
    "This connection cannot send more requests. Reload the page to connect again.",
};

type EntryEffects = {
  createLobby: (nickname: string) => JoinSendResult;
  joinByCode: (nickname: string, code: string) => JoinSendResult;
  leave: () => void;
  connect: () => void;
  // Estimated server session time for the countdown display; null while unknown.
  serverTimeMs?: () => number | null;
};

// Configuration for the existing app; network and clipboard effects stay in
// callbacks, outside synchronous actions and deterministic match/replay state.
export function createNicknameScreen(
  sendJoin: (nickname: string) => JoinSendResult,
  effects?: EntryEffects,
): AppConfig<NicknameState, ReturnType<typeof defineActions>> & {
  schema: typeof schema;
} {
  return {
    initialState: {
      nicknameDraft: "",
      codeDraft: "",
      feedback: "",
      room: null,
      countdownSeconds: null,
      copyStatus: "idle",
    },
    schema,
    view: (context) =>
      element(
        "main",
        { class: "nickname-screen" },
        element("h1", "Bombing Bad"),
        context.when(
          context.derive((state) => state.room === null),
          (entry) => {
            const submit = (mode: "quick" | "private" | "code") => {
              const nickname = entry.state.nicknameDraft;
              if (!hasNicknameText(nickname)) {
                entry.actions.showFeedback(failures.empty_nickname);
                return;
              }
              const result =
                mode === "private"
                  ? effects!.createLobby(nickname)
                  : mode === "code"
                    ? effects!.joinByCode(nickname, entry.state.codeDraft)
                    : sendJoin(nickname);
              entry.actions.showFeedback(
                result.ok ? "Join request sent." : failures[result.reason],
              );
            };
            return element(
              "div",
              { class: "nickname-form" },
              form(
                {
                  class: "nickname-form",
                  on: {
                    submit: (event) => {
                      event.preventDefault();
                      submit("quick");
                    },
                  },
                },
                label({ for: "nickname" }, "What is your nickname?"),
                input({
                  id: "nickname",
                  name: "nickname",
                  type: "text",
                  autocomplete: "nickname",
                  dir: "auto",
                  value: entry.bind.nicknameDraft,
                  "aria-describedby": "nickname-feedback",
                  onText: (value) => entry.actions.editNickname(value.value),
                }),
                button({ type: "submit" }, "Quick play"),
                effects
                  ? button(
                      { type: "button", onClick: () => submit("private") },
                      "Create lobby",
                    )
                  : null,
              ),
              effects
                ? form(
                    {
                      class: "nickname-form",
                      on: {
                        submit: (event) => {
                          event.preventDefault();
                          submit("code");
                        },
                      },
                    },
                    label({ for: "room-code" }, "Six-letter room code"),
                    input({
                      id: "room-code",
                      name: "code",
                      type: "text",
                      autocomplete: "off",
                      autocapitalize: "characters",
                      spellcheck: false,
                      value: entry.bind.codeDraft,
                      "aria-describedby": "nickname-feedback",
                      onText: (value) => entry.actions.editCode(value.value),
                    }),
                    button({ type: "submit" }, "Join by code"),
                  )
                : null,
              effects
                ? button(
                    {
                      type: "button",
                      onClick: () => {
                        effects.connect();
                        entry.actions.showFeedback(
                          "Connecting. Your inputs have been kept.",
                        );
                      },
                    },
                    "Connect",
                  )
                : null,
            );
          },
          (lobby) => {
            let live = true;
            let copiedTimer: ReturnType<typeof setTimeout> | undefined;
            lobby.onDispose(() => {
              live = false;
              clearTimeout(copiedTimer);
            });
            const copyCode = () => {
              const { code, id } = lobby.state.room!;
              // Ignore a late clipboard result after leaving or changing rooms.
              const current = () => live && lobby.state.room?.id === id;
              const copied = () => {
                if (!current()) return;
                clearTimeout(copiedTimer);
                lobby.actions.setCopyStatus("copied");
                lobby.actions.showFeedback("Code copied.");
                copiedTimer = setTimeout(() => {
                  if (live) lobby.actions.setCopyStatus("idle");
                }, COPIED_LABEL_MS);
              };
              // Never claim success; the code stays visible and selectable.
              const failed = () => {
                if (current()) lobby.actions.showFeedback(MANUAL_COPY_FEEDBACK);
              };
              if (!navigator.clipboard) {
                failed();
                return;
              }
              try {
                void navigator.clipboard.writeText(code).then(copied, failed);
              } catch {
                failed();
              }
            };
            return element(
              "section",
              { class: "waiting-lobby", "aria-label": "Waiting lobby" },
              element("h2", "Waiting for players"),
              element(
                "div",
                { class: "lobby-code-panel" },
                element("p", { id: "lobby-code-label" }, "Room code"),
                // Exactly the six letters, as selectable text.
                element(
                  "strong",
                  { id: "lobby-code" },
                  lobby.derive((state) => state.room!.code),
                ),
                button(
                  { type: "button", id: "lobby-copy", onClick: copyCode },
                  lobby.derive((state) =>
                    state.copyStatus === "copied" ? "Copied!" : "Copy code",
                  ),
                ),
              ),
              p(
                { id: "lobby-count" },
                lobby.derive(
                  (state) =>
                    `Players ${state.room!.players.length} / ${MAX_PLAYERS}`,
                ),
              ),
              // Membership and Host come only from the server's room:update; the
              // roster is keyed by internal player ID and shows nicknames as text.
              element(
                "ul",
                { id: "lobby-players" },
                lobby.keyed(
                  lobby.derive((state) => state.room!.players),
                  (player) => player.id,
                  (row) =>
                    element(
                      "li",
                      { class: "lobby-player" },
                      row.when(
                        row.derive(
                          (state) => state.room!.hostPlayerId === row.value.id,
                        ),
                        () => element("span", { class: "host-badge" }, "Host"),
                      ),
                      element(
                        "span",
                        { class: "lobby-nickname", dir: "auto" },
                        row.item.nickname,
                      ),
                    ),
                ),
                lobby.keyed(
                  lobby.derive((state) =>
                    openSeats(state.room!.players.length),
                  ),
                  (seat) => seat,
                  () =>
                    element("li", { class: "lobby-open-seat" }, "Waiting..."),
                ),
              ),
              p(
                { id: "lobby-phase" },
                lobby.derive((state) => {
                  const room = state.room!;
                  if (room.phase === "playing")
                    return "Admission closed. Gameplay is not implemented yet.";
                  if (room.phase === "finished")
                    return "Match finished. Admission closed.";
                  if (room.phase === "countdown") {
                    const seconds = state.countdownSeconds;
                    if (seconds === null) return "Synchronizing clock...";
                    return seconds > 0
                      ? `Game starts in ${seconds}`
                      : "Starting...";
                  }
                  return room.players.length < 2
                    ? "Waiting for another player."
                    : "Waiting for more players.";
                }),
              ),
              // One display ticker per active countdown deadline. The keyed scope
              // stops it on cancellation, a replaced deadline, the phase change to
              // playing, leaving the page, and disposal, so ticks never overlap.
              lobby.keyed(
                lobby.derive((state) =>
                  state.room!.phase === "countdown" &&
                  state.room!.deadlineMs !== null
                    ? [state.room!.deadlineMs]
                    : [],
                ),
                (deadlineMs) => deadlineMs,
                (countdown) => {
                  const ticker = createCountdownTicker({
                    deadlineMs: countdown.value,
                    serverTimeMs: () => effects?.serverTimeMs?.() ?? null,
                    publish: (seconds) =>
                      countdown.actions.showCountdown(seconds),
                  });
                  // Show the first value without waiting a full refresh interval.
                  const cancelFirst = countdown.schedule("normal", ticker.tick);
                  countdown.onDispose(() => {
                    cancelFirst();
                    ticker.stop();
                  });
                },
              ),
              p(
                { id: "lobby-visibility" },
                lobby.derive((state) =>
                  state.room!.visibility === "private"
                    ? "Private lobby"
                    : "Public lobby",
                ),
              ),
              effects
                ? button(
                    {
                      type: "button",
                      onClick: () => {
                        effects.leave();
                        lobby.actions.exitRoom(
                          "Left lobby. Your inputs have been kept. Use Connect before joining again.",
                        );
                      },
                    },
                    "Leave lobby",
                  )
                : null,
            );
          },
        ),
        p(
          { id: "nickname-feedback", role: "status", "aria-live": "polite" },
          context.bind.feedback,
        ),
      ),
  };
}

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
  type DeepReadonly,
} from "Rel3c";
import { MAP_IDS, MAP_LABELS, MAP_SIZES, MAX_PLAYERS, ROOM_VISIBILITIES } from "../../shared/constants.js";
import type { MapId, MapSize, RoomVisibility } from "../../shared/constants.js";
import { isPlayerId, type CommonMessage } from "../../shared/protocol/common.js";
import { isCounterId, isRoomId } from "../../shared/protocol/common.js";
import { CHAT_HISTORY_LIMIT, CHAT_TEXT_FEEDBACK, validateChatText } from "../../shared/chat.js";
import { copyChatEntry, isChatHistory, isChatMessage, isChatResult, type ChatEntry, type ChatMessage, type ChatResult } from "../../shared/protocol/chat.js";
import { hasNicknameText } from "../../shared/protocol/join.js";
import { isLobbyRoomUpdateMessage } from "../../shared/protocol/room.js";
import type { Room } from "../../shared/types.js";
import { createCountdownTicker } from "../countdown.js";
import { createLobbyScene } from "./lobby-scene.js";
import { normalizeRoomCode } from "../../shared/room-code.js";
import type { ChatSendResult, JoinSendFailure, JoinSendResult } from "../network/requests.js";
import type { MoveDirection } from "../../shared/protocol/game.js";
import {
  applyMatchUpdate,
  createMatchView,
  createMovementPanel,
  isMatchStartInput,
  isMatchUpdateInput,
  type MatchView,
} from "./match-movement.js";

export function createChatState(draft = "") {
  return {
    roomId: null as string | null,
    messages: [] as ChatEntry[],
    draft,
    pending: null as { requestId: string; draft: string } | null,
    feedback: "",
    focused: false,
  };
}

export type NicknameState = {
  nicknameDraft: string;
  codeDraft: string;
  feedback: string;
  room: Room | null;
  localPlayerId: string | null;
  // Display-only whole seconds, derived from the server's countdown deadline and the
  // estimated server clock; null while synchronizing. Never an authority.
  countdownSeconds: number | null;
  sceneTimeMs: number | null;
  roomAvailable: boolean;
  // Transient label for the Copy code button; the clipboard itself stays outside state.
  copyStatus: "idle" | "copied";
  // Local chat/UI state, separate from future recorded match state.
  chat: ReturnType<typeof createChatState>;
  // Validated authoritative movement data for the current match (plain data only:
  // no sockets, events or timers); null outside a match.
  match: MatchView | null;
};

const COPIED_LABEL_MS = 2000;
const MANUAL_COPY_FEEDBACK = "Select the room code and copy it manually.";

const isString = (value: unknown): value is string => typeof value === "string";
const isMessageInput = (value: unknown): value is CommonMessage => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return v.protocolVersion === 1 && typeof v.type === "string" && !!v.payload && typeof v.payload === "object" && !Array.isArray(v.payload);
};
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
  editChat: action(isString, (draft, text) => {
    draft.chat.draft = text;
    draft.chat.feedback = "";
  }),
  focusChat: action((value: unknown): value is boolean => typeof value === "boolean", (draft, focused) => {
    draft.chat.focused = focused;
  }),
  chatFeedback: action(isString, (draft, feedback) => { draft.chat.feedback = feedback; }),
  loadChatHistory: action((value: unknown): value is { roomId: string; messages: ChatEntry[] } => {
    if (!value || typeof value !== "object") return false;
    const v = value as Record<string, unknown>;
    return isRoomId(v.roomId) && isChatHistory(v.messages);
  }, (draft, history) => {
    if (draft.chat.roomId === history.roomId) return;
    draft.chat = { ...createChatState(draft.chat.draft), roomId: history.roomId, messages: history.messages.map(copyChatEntry) };
  }),
  receiveChat: action((value: unknown): value is ChatMessage => isMessageInput(value) && isChatMessage(value), (draft, message) => {
    if (draft.chat.roomId !== message.roomId) return;
    const messages = draft.chat.messages;
    if (Number(message.payload.messageId.slice(5)) <= Number(messages.at(-1)?.messageId.slice(5) ?? 0)) return;
    if (messages.length === CHAT_HISTORY_LIMIT) messages.shift();
    messages.push(copyChatEntry({ ...message.payload, serverTimeMs: message.serverTimeMs }));
  }),
  chatPending: action((value: unknown): value is { requestId: string; draft: string } => {
    if (!value || typeof value !== "object") return false;
    const v = value as Record<string, unknown>;
    return isCounterId(v.requestId, "req") && typeof v.draft === "string";
  }, (draft, pending) => {
    draft.chat.pending = { requestId: pending.requestId, draft: pending.draft };
    draft.chat.feedback = "Sending…";
  }),
  settleChat: action((value: unknown): value is ChatResult => isMessageInput(value) && isChatResult(value), (draft, result) => {
    const pending = draft.chat.pending;
    if (pending?.requestId !== result.requestId) return;
    const p = result.payload;
    if (p.status === "accepted" && p.data.roomId !== draft.chat.roomId) return;
    if (p.status === "accepted" && draft.chat.draft === pending.draft) draft.chat.draft = "";
    draft.chat.pending = null;
    draft.chat.feedback = p.status === "accepted" ? "Message sent." : p.message;
  }),
  rejectChatProtocol: action((value: unknown): value is { requestId: string; message: string } => {
    if (!value || typeof value !== "object") return false;
    const v = value as Record<string, unknown>;
    return isCounterId(v.requestId, "req") && typeof v.message === "string";
  }, (draft, error) => {
    if (draft.chat.pending?.requestId !== error.requestId) return;
    draft.chat.pending = null;
    draft.chat.feedback = error.message;
  }),
  identifyPlayer: action(isPlayerId, (draft, playerId) => {
    draft.localPlayerId = playerId;
  }),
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
  showSceneTime: action((value: unknown): value is number | null => value === null ||
    (typeof value === "number" && Number.isFinite(value) && value >= 0), (draft, time) => {
    draft.sceneTimeMs = time === null ? null : Math.max(time, draft.sceneTimeMs ?? 0);
  }),
  expireRoom: action(isString, (draft, roomId) => {
    if (draft.room?.id !== roomId) return;
    draft.roomAvailable = false;
    draft.match = null;
    draft.chat.pending = null;
    draft.chat.focused = false;
    draft.feedback = "This finished room expired. Your connection is available for a new game.";
  }),
  loseConnection: action(isString, (draft, feedback) => {
    draft.roomAvailable = false;
    draft.match = null;
    draft.chat.pending = null;
    draft.chat.focused = false;
    draft.feedback = feedback;
  }),
  setCopyStatus: action(isCopyStatus, (draft, status) => {
    if (draft.copyStatus !== status) draft.copyStatus = status;
  }),
  showRoom: action(isRoom, (draft, room) => {
    if (draft.room?.id !== room.id) draft.match = null;
    if (room.phase === "finished") draft.match = null;
    if (draft.chat.roomId !== room.id) {
      draft.chat = { ...createChatState(draft.chat.draft), roomId: room.id };
      draft.match = null;
    }
    // A cancelled or replaced deadline restarts the display from fresh authority.
    if (
      room.phase !== "countdown" ||
      draft.room?.deadlineMs !== room.deadlineMs
    )
      draft.countdownSeconds = null;
    if (draft.room?.deadlineMs !== room.deadlineMs || room.phase !== "countdown") draft.sceneTimeMs = null;
    draft.roomAvailable = true;
    draft.room = {
      id: room.id,
      code: room.code,
      visibility: room.visibility,
      mapId: room.mapId,
      mapSize: room.mapSize,
      phase: room.phase,
      hostPlayerId: room.hostPlayerId,
      deadlineMs: room.deadlineMs,
      players: room.players.map((player) => ({
        id: player.id,
        nickname: player.nickname,
      })),
      ...(room.lobby ? { lobby: structuredClone(room.lobby) } : {}),
    };
    draft.feedback = "";
  }),
  startMatch: action(isMatchStartInput, (draft, start) => {
    // One match per room: a repeated or foreign start never replaces current state.
    if (draft.match !== null || draft.room?.id !== start.roomId) return;
    draft.match = createMatchView(start);
  }),
  updateMatch: action(isMatchUpdateInput, (draft, update) => {
    if (draft.match === null || draft.room?.id !== update.roomId) return;
    applyMatchUpdate(draft.match, update);
  }),
  exitRoom: action(isString, (draft, feedback) => {
    if (draft.room && normalizeRoomCode(draft.codeDraft) !== draft.room.code) draft.codeDraft = draft.room.code;
    draft.chat = createChatState(draft.chat.draft);
    draft.match = null;
    draft.room = null;
    draft.localPlayerId = null;
    draft.countdownSeconds = null;
    draft.sceneTimeMs = null;
    draft.roomAvailable = false;
    draft.copyStatus = "idle";
    draft.feedback = feedback;
  }),
});
const schema = createActionSchema<NicknameState>({ version: "nickname/6" })(
  defineActions,
);

const failures: Record<JoinSendFailure, string> = {
  invalid_option: "Choose a valid lobby option.",
  request_limit_reached: "Wait for your pending lobby changes to finish.",
  empty_nickname: "Enter a nickname before joining.",
  invalid_code:
    "Enter six letters A–Z, excluding I and O, with no spaces or digits.",
  not_connected:
    "The connection is not ready. Keep your inputs and try Connect before joining again.",
  too_large: "This request is too large. Shorten your inputs and try again.",
  send_failed:
    "The request could not be sent. Your inputs have been kept.",
  request_id_exhausted:
    "This connection cannot send more requests. Reload the page to connect again.",
};

type EntryEffects = {
  development?: boolean;
  createLobby: (nickname: string) => JoinSendResult;
  joinByCode: (nickname: string, code: string) => JoinSendResult;
  leave: () => void;
  connect: () => void;
  // Estimated server session time for the countdown display; null while unknown.
  serverTimeMs?: () => number | null;
  setMap?: (roomId: string, mapId: MapId) => JoinSendResult;
  setMapSize?: (roomId: string, mapSize: MapSize) => JoinSendResult;
  setVisibility?: (roomId: string, visibility: RoomVisibility) => JoinSendResult;
  sendChat?: (text: string) => ChatSendResult;
  // Clears the movement owner's held input/refreshes and sends a stop intention.
  // Called on entry, exit and disposal: returning focus requires a fresh press.
  clearGameplayInput?: () => void;
  // Sends one movement intention (direction only) for the current match.
  sendMovement?: (direction: MoveDirection) => unknown;
  sendLobbyMovement?: (direction: MoveDirection) => unknown;
  // Lets the movement panel register itself as the owner clearGameplayInput resets.
  registerGameplayInput?: (owner: { reset(): void }) => () => void;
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
      localPlayerId: null,
      countdownSeconds: null,
      sceneTimeMs: null,
      roomAvailable: false,
      copyStatus: "idle",
      chat: createChatState(),
      match: null,
    },
    schema,
    view: (context) =>
      element("div", { class: "game-viewport" },
      element("div", { class: "game-frame" },
      element(
        "main",
        { class: { "nickname-screen": true, "has-room": context.derive(state => state.room !== null), "has-match": context.derive(state => state.match !== null) } },
        element("header", { class: "app-header" },
          element("div", { class: "brand" },
            element("span", { class: "brand-element", "aria-hidden": true }, element("small", "56"), "Ba"),
            element("div", element("h1", "Bombing Bad"), element("p", "A dangerous little multiplayer game.")),
          ),
          element("div", { class: "header-meta" },
            element("span", { class: "player-limit" }, "2–4 players"),
            effects?.development ? element("span", { class: "build-badge" }, "Dev build") : null,
          ),
        ),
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
              { class: "entry-layout" },
              element("section", { class: "entry-hero", "aria-label": "Welcome to Bombing Bad" },
                element("img", { class: "entry-art", src: "/assets/lobby/los_pollos_sample.png", alt: "Pixel art of Los Pollos Hermanos in the New Mexico desert", draggable: false }),
                element("div", { class: "hero-copy" },
                  p({ class: "eyebrow" }, "NEW MEXICO. NEW RIVALS."),
                  element("h2", "Good chemistry.", element("br"), element("span", "Bad intentions.")),
                  p({ class: "hero-description" }, "Get your crew together. Meet at Los Pollos. Leave the competition behind."),
                  element("div", { class: "hero-tags" }, element("span", "2–4 players"), element("span", "One shared lobby"), element("span", "Plenty of trouble")),
                ),
                element("span", { class: "art-sample-tag" }, "Art preview"),
              ),
              element("section", { class: "entry-card", "aria-labelledby": "entry-heading" },
              p({ class: "eyebrow" }, "ASSEMBLE YOUR CREW"),
              element("h2", { id: "entry-heading" }, "Let's get cooking."),
              p({ class: "entry-description" }, "Pick a name. Find a lobby. Make an entrance."),
              form(
                {
                  class: "nickname-form join-form",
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
                  placeholder: "e.g. Heisenberg",
                  dir: "auto",
                  value: entry.bind.nicknameDraft,
                  "aria-describedby": "nickname-feedback",
                  onText: (value) => entry.actions.editNickname(value.value),
                }),
                p({ class: "field-help" }, "Your name is visible to everyone in the room."),
                button({ type: "submit", class: "primary-button" }, "Quick play"),
                effects
                  ? button(
                      { type: "button", class: "secondary-button", onClick: () => submit("private") },
                      "Create lobby",
                    )
                  : null,
              ),
              effects ? element("div", { class: "entry-divider" }, element("span", "Have an invite?")) : null,
              effects
                ? form(
                    {
                      class: "nickname-form code-form",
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
                      placeholder: "ABCDEF",
                      maxlength: 6,
                      dir: "ltr",
                      value: entry.bind.codeDraft,
                      "aria-describedby": "nickname-feedback",
                      onText: (value) => entry.actions.editCode(value.value),
                    }),
                    button({ type: "submit", class: "secondary-button" }, "Join by code"),
                  )
                : null,
              effects
                ? element("div", { class: "connection-options" },
                  p("Connection trouble? Start a fresh connection."),
                  button(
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
                  ))
                : null,
              ),
            );
          },
          (lobby) => {
            let composing = false;
            let cancelReturnFocus: (() => void) | undefined;
            const sendChat = () => {
              if (composing || !lobby.state.roomAvailable || lobby.state.chat.pending || !effects?.sendChat) return;
              const text = lobby.state.chat.draft;
              const validated = validateChatText(text);
              if (!validated.ok) {
                lobby.actions.chatFeedback(CHAT_TEXT_FEEDBACK[validated.code]);
                return;
              }
              const result = effects.sendChat(text);
              if (result.ok) lobby.actions.chatPending({ requestId: result.requestId, draft: text });
              else lobby.actions.chatFeedback(
                result.reason in CHAT_TEXT_FEEDBACK ? CHAT_TEXT_FEEDBACK[result.reason as keyof typeof CHAT_TEXT_FEEDBACK]
                  : result.reason === "chat_pending" ? "Wait for the previous message's result."
                  : result.reason === "not_in_room" ? "Join a room before sending chat."
                  : failures[result.reason as JoinSendFailure],
              );
            };
            const isHost = (state: DeepReadonly<NicknameState>) => state.roomAvailable && state.localPlayerId !== null &&
              state.room?.hostPlayerId === state.localPlayerId;
            const canChooseMap = (state: DeepReadonly<NicknameState>) => isHost(state) && state.room?.phase === "waiting";
            const canChangeVisibility = (state: DeepReadonly<NicknameState>) => isHost(state) &&
              (state.room?.phase === "waiting" || state.room?.phase === "countdown");
            const reportSend = (result: JoinSendResult) => lobby.actions.showFeedback(
              result.ok ? "Lobby change requested." : failures[result.reason],
            );
            let live = true;
            let copiedTimer: ReturnType<typeof setTimeout> | undefined;
            lobby.onDispose(() => {
              live = false;
              clearTimeout(copiedTimer);
              effects?.clearGameplayInput?.();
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
              { class: "waiting-lobby", "aria-label": "Waiting lobby", tabindex: -1 },
              element("div", { class: "lobby-toolbar" },
                element("div", { class: "lobby-heading" },
                  p({ class: "eyebrow" }, "THE GATHERING POINT"),
                  element("h2", lobby.derive(state => !state.roomAvailable ? "Session unavailable" : state.room!.phase === "playing" ? "In the field" : state.room!.phase === "finished" ? "End of the road" : "Waiting for players")),
                ),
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
              ),
              element("div", { class: "lobby-stage" },
              lobby.when(lobby.derive(state => state.roomAvailable && (state.room!.phase === "waiting" || state.room!.phase === "countdown")), scene =>
                createLobbyScene(scene, {
                  serverTimeMs: () => effects?.serverTimeMs?.() ?? null,
                  publishTime: time => scene.actions.showSceneTime(time),
                  clearInput: () => effects?.clearGameplayInput?.(),
                  ...(effects?.sendLobbyMovement ? { sendMovement: effects.sendLobbyMovement } : {}),
                  ...(effects?.registerGameplayInput ? { registerInput: effects.registerGameplayInput } : {}),
                })),
              // The movement panel exists only while a match does; its scope owns the
              // input controller and refresh timer, and never owns the socket.
              effects?.sendMovement
                ? lobby.when(
                    lobby.derive((state) => state.match !== null),
                    (arena) =>
                      createMovementPanel(arena, {
                        sendMovement: effects.sendMovement!,
                        ...(effects.registerGameplayInput ? { registerGameplayInput: effects.registerGameplayInput } : {}),
                      }),
                  )
                : null,
                lobby.when(lobby.derive(state => !state.roomAvailable || state.room!.phase === "finished" || (state.room!.phase === "playing" && state.match === null)), () =>
                  element("div", { class: "session-notice" },
                    p({ class: "eyebrow" }, "SESSION UPDATE"),
                    element("h3", lobby.derive(state => !state.roomAvailable ? "This session is no longer available." : state.room!.phase === "finished" ? "This match has ended." : "Preparing the arena…")),
                    p(lobby.derive(state => !state.roomAvailable ? "Your nickname and room code are kept. Return to join, and use Connect if the connection has closed." : state.room!.phase === "finished" ? "Leave this lobby to start a fresh session." : "Waiting for the match to arrive from the server.")),
                  )),
              ),
              element("section", { class: "lobby-sidebar", "aria-label": "Players, settings and chat" },
                element("section", { class: "crew-panel", "aria-label": "Players in this lobby" },
                  element("div", { class: "panel-heading" },
              p(
                { id: "lobby-count" },
                lobby.derive(
                  (state) =>
                    `Players ${state.room!.players.length} / ${MAX_PLAYERS}`,
                ),
              ),
              p(
                { id: "lobby-visibility" },
                lobby.derive((state) =>
                  state.room!.visibility === "private"
                    ? "Private lobby"
                    : "Public lobby",
                ),
              ),
              p(
                { id: "lobby-map-size" },
                lobby.derive((state) => `Map ${state.room!.mapSize} × ${state.room!.mapSize}`),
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
                      element("span", { class: "crew-avatar", "aria-hidden": true }, row.derive(() => row.value.nickname.slice(0, 1).toUpperCase())),
                      element(
                        "span",
                        { class: "lobby-nickname", dir: "auto", title: row.item.nickname },
                        row.item.nickname,
                      ),
                      row.when(
                        row.derive(
                          (state) => state.room!.hostPlayerId === row.value.id,
                        ),
                        () => element("span", { class: "host-badge" }, "Host"),
                      ),
                    ),
                ),
                lobby.keyed(
                  lobby.derive((state) =>
                    openSeats(state.room!.players.length),
                  ),
                  (seat) => seat,
                  () =>
                    element("li", { class: "lobby-open-seat" }, element("span", { class: "open-seat-icon", "aria-hidden": true }, "+"), "Open spot"),
                ),
              ),
                ),
              element(
                "div",
                { class: "lobby-options" },
                element(
                  "div",
                  { class: "lobby-option-group sizes", role: "group", "aria-labelledby": "lobby-map-size-label" },
                  element("h3", { id: "lobby-map-size-label" }, "Map"),
                  ...MAP_SIZES.map(mapSize => button({
                    id: `lobby-map-size-${mapSize}`,
                    type: "button",
                    "aria-pressed": lobby.derive(state => state.room!.mapSize === mapSize),
                    disabled: lobby.derive(state => !effects?.setMapSize || !canChooseMap(state)),
                    onClick: () => {
                      if (effects?.setMapSize && canChooseMap(lobby.state))
                        reportSend(effects.setMapSize(lobby.state.room!.id, mapSize));
                    },
                  }, `${mapSize}×${mapSize}`)),
                ),
                element(
                  "div",
                  { class: "lobby-option-group", role: "group", "aria-labelledby": "lobby-destination-label" },
                  element("h3", { id: "lobby-destination-label" }, "Destination"),
                  ...MAP_IDS.map(mapId => button({
                    id: `lobby-map-${mapId}`,
                    type: "button",
                    "aria-pressed": lobby.derive(state => state.room!.mapId === mapId),
                    disabled: lobby.derive(state => !effects?.setMap || !canChooseMap(state)),
                    onClick: () => {
                      if (effects?.setMap && canChooseMap(lobby.state))
                        reportSend(effects.setMap(lobby.state.room!.id, mapId));
                    },
                  }, MAP_LABELS[mapId])),
                ),
                element(
                  "div",
                  { class: "lobby-option-group", role: "group", "aria-labelledby": "lobby-room-label" },
                  element("h3", { id: "lobby-room-label" }, "Room"),
                  ...ROOM_VISIBILITIES.map(visibility => button({
                    id: `lobby-room-${visibility}`,
                    type: "button",
                    "aria-pressed": lobby.derive(state => state.room!.visibility === visibility),
                    disabled: lobby.derive(state => !effects?.setVisibility || !canChangeVisibility(state)),
                    onClick: () => {
                      if (effects?.setVisibility && canChangeVisibility(lobby.state))
                        reportSend(effects.setVisibility(lobby.state.room!.id, visibility));
                    },
                  }, visibility === "public" ? "Public" : "Private")),
                ),
                p({ id: "lobby-options-help" }, lobby.derive(state => {
                  if (state.room!.phase === "playing" || state.room!.phase === "finished")
                    return "Lobby options are closed for this match.";
                  if (state.room!.phase === "countdown")
                    return isHost(state) ? "Map size and destination are locked. You can still change room visibility." : "Map size and destination are locked. Only the Host can change room visibility.";
                  return isHost(state) ? "You are the Host. Choose the map size, destination, and room visibility." : "Only the Host can change lobby options.";
                })),
              ),
              element(
                "section", { class: "room-chat", "aria-label": "Room chat" },
                element("h3", "Room chat"),
                element("ol", { id: "chat-messages", role: "log", "aria-live": "polite", "aria-relevant": "additions" },
                  lobby.when(lobby.derive(state => state.chat.messages.length === 0), () => element("li", { class: "chat-empty" }, element("strong", "Say hello to the crew."), element("span", "Messages stay in this room."))),
                  lobby.keyed(lobby.bind.chat.messages, entry => entry.messageId, row =>
                    element("li", { class: "chat-message" },
                      element("strong", { class: "chat-nickname", dir: "auto" }, row.item.nickname),
                      ": ", element("span", { class: "chat-text", dir: "auto" }, row.item.text),
                    ),
                  ),
                ),
                form({
                  id: "chat-form",
                  on: {
                    submit: event => { event.preventDefault(); sendChat(); },
                    focusin: () => { effects?.clearGameplayInput?.(); lobby.actions.focusChat(true); },
                    focusout: event => {
                      const target = (event.nativeEvent as FocusEvent).relatedTarget;
                      if (target instanceof Node && (event.currentTarget as HTMLElement).contains(target)) return;
                      composing = false;
                      effects?.clearGameplayInput?.();
                      lobby.actions.focusChat(false);
                    },
                  },
                  // Framework-owned events stay inside chat. Gameplay scopes
                  // must also honor chat.focused and clearGameplayInput.
                  onKey: (key, event) => {
                    // Reset is delivered by focusout/blur, whose propagation
                    // must continue so the focus lifecycle can clear chat focus.
                    if (key.type === "reset") {
                      // Focusout handles subtree exits below. Window blur/hidden
                      // resets also retire the movement owner's held intentions.
                      if (key.reason !== "focus") effects?.clearGameplayInput?.();
                      return;
                    }
                    event.stopPropagation();
                    if (key.type !== "keydown" || key.isComposing || composing) return;
                    if (key.key === "Enter") {
                      event.preventDefault();
                      if (!key.shiftKey && !key.repeat) sendChat();
                    }
                    if (key.key === "Escape") {
                      event.preventDefault();
                      const chatForm = event.currentTarget as HTMLElement;
                      const roomId = lobby.state.room!.id;
                      // Focus emits native focusout/reset events. Run after this
                      // keyboard event ends, using the scope-owned timer lane.
                      cancelReturnFocus?.();
                      cancelReturnFocus = lobby.schedule("normal", () => {
                        if (lobby.state.room?.id === roomId && chatForm.contains(document.activeElement))
                          (chatForm.closest(".waiting-lobby") as HTMLElement | null)?.focus();
                      });
                    }
                  },
                },
                  label({ for: "chat-input" }, "Message"),
                  input({ id: "chat-input", type: "text", autocomplete: "off", placeholder: "Message your crew…", dir: "auto", value: lobby.bind.chat.draft,
                    "aria-describedby": "chat-feedback",
                    onText: text => { composing = text.isComposing; lobby.actions.editChat(text.value); },
                  }),
                  button({ id: "chat-send", type: "submit", disabled: lobby.derive(state => !state.roomAvailable || !effects?.sendChat || state.chat.pending !== null || !validateChatText(state.chat.draft).ok) }, "Send"),
                ),
                p({ id: "chat-feedback", role: "status" }, lobby.bind.chat.feedback),
              ),
              ),
              element("footer", { class: "lobby-footer" },
              p(
                { id: "lobby-phase" },
                lobby.derive((state) => {
                  const room = state.room!;
                  if (room.phase === "playing")
                    return "Admission closed. Match in progress.";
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
              effects
                ? button(
                    {
                      type: "button", class: "leave-button",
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
              effects ? lobby.when(lobby.derive(state => !state.roomAvailable), recovery => button({ type: "button", onClick: () => {
                effects.leave();
                recovery.actions.exitRoom("Your nickname and last room code have been kept. Use Connect, then join explicitly.");
              } }, "Back to join")) : null,
              ),
              // One display ticker per active countdown deadline. The keyed scope
              // stops it on cancellation, a replaced deadline, the phase change to
              // playing, leaving the page, and disposal, so ticks never overlap.
              lobby.keyed(
                lobby.derive((state) =>
                  state.roomAvailable && state.room!.phase === "countdown" &&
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
            );
          },
        ),
        element("footer", { class: "app-footer" },
        p(
          { id: "nickname-feedback", role: "status", "aria-live": "polite" },
          context.bind.feedback,
        ),
        element("span", { class: "footer-note" }, effects?.development ? "LOCAL DEVELOPMENT · MOVEMENT PREVIEW" : "BOMBING BAD · MULTIPLAYER PREVIEW"),
        ),
      ),
      ),
      p({ class: "viewport-hint" }, "For the best view, use a larger window or enter fullscreen."),
      ),
  };
}

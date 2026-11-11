import { button, div, element, input as textInput, p, span, type Definitions, type ViewContext } from "Rel3c";
import type { RoomPlayerSummary, ChatMessageSummary } from "../session/lifecycle.js";
import { createLobbyWorld, type LobbyWorldState } from "./lobby-world.js";
import { fitStage } from "../arena/geometry.js";
import type { keyboardScope } from "../input/rel3c.js";
import type { KeyboardPartnerView } from "../state.js";
import { LOCAL_KEY_LINE, PARTNER_KEY_LINE, TESTING_DISCLAIMER } from "../testing/same-keyboard.js";
import { MAP_IDS, MAP_LABELS, MAP_SIZES, type MapId, type MapSize, type RoomVisibility } from "../../shared/constants.js";

export interface LobbyCommands {
  leaveRoom(): void;
  sendChat(text: string): boolean;
  setChatDraft(draft: string): void;
  input: ReturnType<typeof keyboardScope>;
  addKeyboardPartner(): void;
  setMapSize(size: MapSize): boolean;
  setMap(mapId: MapId): boolean;
  setVisibility(visibility: RoomVisibility): boolean;
}

export interface LobbyStateProps extends LobbyWorldState {
  layout: { width: number; height: number };
  visibility: "public" | "private";
  mapId: MapId;
  mapSize: MapSize;
  isHost: boolean;
  roomCode: string | null;
  roomId: string | null;
  phase: "waiting" | "countdown";
  countdownSeconds: number;
  players: RoomPlayerSummary[];
  chatMessages: ChatMessageSummary[];
  chatDraft: string;
  error: string | null;
  keyboardPartner: KeyboardPartnerView;
}

export function createLobbyScreen<TState extends LobbyStateProps, D extends Definitions<TState>>(
  context: ViewContext<TState, D>,
  commands: LobbyCommands,
) {
  const { derive, keyed } = context;

  const copyCode = () => {
    const code = context.state.roomCode;
    if (code && typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
  };

  const handleSendChat = () => {
    const text = context.state.chatDraft.trim();
    if (text.length > 0) {
      commands.sendChat(text);
      commands.setChatDraft("");
    }
  };

  return element("div", { class: "lobby-screen-wrapper", style: {
    transform: derive(s => { const fit = fitStage(s.layout.width, s.layout.height, 840); return `translate(${fit.left}px, ${fit.top}px) scale(${fit.scale})`; }),
  } },
    div({ class: "lobby-container" },
      // Top header band
      div({ class: "lobby-header" },
        div({ class: "lobby-brand" },
          element("h1", { class: "lobby-title" }, "Los Pollos Hermanos"),
          p({ class: "lobby-subtitle" }, "PRE-MATCH GATHERING LOBBY · WAITING FOR RV BOARDING"),
        ),
        div({ class: "lobby-room-badge" },
          span({ class: "room-code-label" }, "ROOM CODE"),
          span({ class: "room-code-value" }, derive(s => s.roomCode ?? "------")),
          button({
            type: "button",
            class: "btn-copy-code",
            title: "Copy room code to clipboard",
            onClick: copyCode,
          }, "Copy"),
        ),
      ),

      div({ class: "test-tools" },
        p({ class: "test-disclaimer" }, TESTING_DISCLAIMER),
        p({ class: "test-keys" }, LOCAL_KEY_LINE),
        p({ class: "test-keys" }, PARTNER_KEY_LINE),
        button({
          type: "button",
          class: "btn-copy-code test-partner-button",
          disabled: derive(s => {
            const partner = s.keyboardPartner.status;
            return !s.roomCode || partner === "connecting" || partner === "joined" || partner === "in_match";
          }),
          onClick: () => commands.addKeyboardPartner(),
        }, derive(s => {
          if (s.keyboardPartner.status === "connecting") return "Connecting arrow-key player...";
          if (s.keyboardPartner.status === "joined" || s.keyboardPartner.status === "in_match") {
            return "Arrow-key player connected";
          }
          return "Add second player on this keyboard";
        })),
        p({ class: "test-keys", "aria-live": "polite" }, derive(s => s.keyboardPartner.detail)),
      ),

      div({ class: "lobby-map-options", "aria-label": "Lobby options" },
        div({ class: "lobby-option-group", role: "group", "aria-label": "Map size" },
          span({ class: "lobby-option-label" }, "MAP SIZE"),
          ...MAP_SIZES.map(size => button({
            type: "button",
            class: "lobby-option-button",
            "aria-pressed": derive(s => s.mapSize === size),
            disabled: derive(s => !s.isHost || s.phase !== "waiting"),
            onClick: () => commands.setMapSize(size),
          }, `${size}×${size}`)),
        ),
        div({ class: "lobby-option-group", role: "group", "aria-label": "Destination" },
          span({ class: "lobby-option-label" }, "DESTINATION"),
          ...MAP_IDS.map(mapId => button({
            type: "button",
            class: "lobby-option-button",
            "aria-pressed": derive(s => s.mapId === mapId),
            disabled: derive(s => !s.isHost || s.phase !== "waiting"),
            onClick: () => commands.setMap(mapId),
          }, MAP_LABELS[mapId])),
        ),
        div({ class: "lobby-option-group", role: "group", "aria-label": "Room visibility" },
          span({ class: "lobby-option-label" }, "ROOM"),
          ...(["public", "private"] as const).map(visibility => button({
            type: "button",
            class: "lobby-option-button",
            "aria-pressed": derive(s => s.visibility === visibility),
            disabled: derive(s => !s.isHost),
            onClick: () => commands.setVisibility(visibility),
          }, visibility === "public" ? "Public" : "Private")),
        ),
      ),

      // Countdown / Departure Notice Banner
      context.when(derive(s => s.phase === "countdown"), () =>
        div({ class: "lobby-countdown-banner" },
          div({ class: "countdown-digits-box" },
            span({ class: "countdown-label" }, "MATCH STARTS IN"),
            span({ class: "countdown-number" }, derive(s => `${s.countdownSeconds}s`)),
          ),
          context.when(derive(s => s.countdownSeconds <= 3), () =>
            div({ class: "rv-departure-cue" },
              span({ class: "rv-icon", "aria-hidden": "true" }, "RV"),
              p({ class: "rv-text" }, "ALL ABOARD · NEXT STOP: THE ARENA"),
            ), () =>
            div({ class: "countdown-ready-cue" },
              p({ class: "ready-text" }, "Meet your crew · The RV leaves soon"),
            ),
          ),
        ), () =>
        div({ class: "lobby-waiting-banner" },
          p({ class: "waiting-text" }, derive(s =>
            s.players.length < 2
              ? "Waiting for at least 2 players to join... Share room code with friends!"
              : `${s.players.length}/4 players joined · Waiting for match countdown...`,
          )),
        ),
      ),

      // Middle content: Roster Grid + Lobby Chat Column
      div({ class: "lobby-content-split" },
        div({ class: "lobby-world-column" },
          element("h2", { class: "column-heading" }, derive(s => `YOUR CREW · ${s.players.length} / 4 · ${s.visibility.toUpperCase()}`)),
          createLobbyWorld(context, commands.input),
        ),
        // Right Column: Lobby Chat Stream
        div({ class: "lobby-chat-column" },
          element("h2", { class: "column-heading" }, "LOBBY CHAT"),
          div({ class: "chat-stream-box" },
            keyed(context.bind.chatMessages, msg => msg.id, msg =>
              div({ class: "chat-message-row", "data-msg-id": msg.key },
                span({ class: "chat-sender", dir: "auto" }, msg.derive(() => `${msg.value.senderNickname}: `)),
                span({ class: "chat-text", dir: "auto" }, msg.derive(() => msg.value.text)),
              ),
            ),
            context.when(derive(s => s.chatMessages.length === 0), () =>
              p({ class: "empty-chat-notice" }, "No messages yet. Say hello to your rivals!"),
            ),
          ),
          div({ class: "chat-input-row" },
            textInput({
              id: "lobby-chat-input",
              class: "lobby-chat-input",
              type: "text",
              maxLength: 200,
              placeholder: "Type a message...",
              dir: "auto",
              value: derive(s => s.chatDraft),
              on: {
                input: e => { if (e.target instanceof HTMLInputElement) commands.setChatDraft(e.target.value); },
                keydown: e => {
                  if (e.nativeEvent instanceof KeyboardEvent && e.nativeEvent.key === "Enter" && !e.nativeEvent.isComposing) handleSendChat();
                },
              },
            }),
            button({
              type: "button",
              class: "btn-send-chat",
              onClick: handleSendChat,
            }, "Send"),
          ),
        ),
      ),

      // Bottom control bar
      context.when(derive(s => s.error !== null), () =>
        div({ class: "entry-error-banner", role: "alert" },
          p({ class: "error-message" }, derive(s => s.error ?? "")),
        )),
      div({ class: "lobby-bottom-bar" },
        button({
          type: "button",
          class: "btn-leave-lobby",
          onClick: commands.leaveRoom,
        }, "Leave Lobby"),
      ),
    ),
  );
}

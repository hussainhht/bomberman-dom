import { button, div, element, input as textInput, p, span, type ViewContext } from "Rel3c";
import type { RoomPlayerSummary, ChatMessageSummary } from "../session/lifecycle.js";

export interface LobbyCommands {
  leaveRoom(): void;
  sendChat(text: string): void;
  setChatDraft(draft: string): void;
}

export interface LobbyStateProps {
  roomCode: string | null;
  roomId: string | null;
  phase: "waiting" | "countdown";
  countdownSeconds: number;
  players: RoomPlayerSummary[];
  chatMessages: ChatMessageSummary[];
  chatDraft: string;
  error: string | null;
}

export function createLobbyScreen<TState extends LobbyStateProps>(
  context: ViewContext<TState, any>,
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
    const input = typeof document !== "undefined"
      ? (document.getElementById("lobby-chat-input") as HTMLInputElement | null)
      : null;
    const text = (input?.value?.trim() || context.state.chatDraft.trim());
    if (text.length > 0) {
      commands.sendChat(text);
      commands.setChatDraft("");
      if (input) input.value = "";
    }
  };

  const slots = [0, 1, 2, 3];

  return element("div", { class: "lobby-screen-wrapper" },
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

      // Countdown / Departure Notice Banner
      context.when(derive(s => s.phase === "countdown"), () =>
        div({ class: "lobby-countdown-banner" },
          div({ class: "countdown-digits-box" },
            span({ class: "countdown-label" }, "MATCH STARTS IN"),
            span({ class: "countdown-number" }, derive(s => `${s.countdownSeconds}s`)),
          ),
          context.when(derive(s => s.countdownSeconds <= 3), () =>
            div({ class: "rv-departure-cue" },
              span({ class: "rv-icon", "aria-hidden": "true" }, "🚐"),
              p({ class: "rv-text" }, "BOARDING THE RV... DEPARTING FOR THE DESERT ARENA!"),
            ), () =>
            div({ class: "countdown-ready-cue" },
              p({ class: "ready-text" }, "All players assembled · Starting simulation..."),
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
        // Left Column: 4 Player Slots
        div({ class: "lobby-roster-column" },
          element("h2", { class: "column-heading" },
            derive(s => `PLAYERS (${s.players.length} / 4)`)),
          div({ class: "roster-grid" },
            slots.map(slotIdx => {
              return context.when(derive(s => s.players[slotIdx] != null), () =>
                div({ class: "roster-slot occupied" },
                  div({ class: derive(s => `player-slot-content ${s.players[slotIdx]?.appearance ?? "walter"}`) },
                    span({ class: derive(s => `slot-avatar identity ${s.players[slotIdx]?.appearance ?? "walter"}`), "aria-hidden": "true" }),
                    div({ class: "slot-info" },
                      div({ class: "slot-name-row" },
                        span({ class: "slot-nickname", dir: "auto" }, derive(s => s.players[slotIdx]?.nickname ?? "")),
                        context.when(derive(s => Boolean(s.players[slotIdx]?.isHost)), () =>
                          span({ class: "host-badge" }, "HOST")),
                      ),
                      span({ class: "slot-character" }, derive(s => {
                        const charId = s.players[slotIdx]?.characterId ?? "";
                        return charId.includes("walter") ? "Walter White"
                          : charId.includes("jesse") ? "Jesse Pinkman"
                          : charId.includes("hank") ? "Hank Schrader"
                          : charId.includes("mike") ? "Mike Ehrmantraut"
                          : "Gus Fring";
                      })),
                      span({ class: "slot-ready-tag" }, "● READY"),
                    ),
                  ),
                ), () =>
                div({ class: "roster-slot empty" },
                  div({ class: "empty-slot-content" },
                    span({ class: "empty-avatar-icon", "aria-hidden": "true" }, "👤"),
                    span({ class: "empty-slot-text" }, `Slot ${slotIdx + 1} · Waiting...`),
                  ),
                ),
              );
            }),
          ),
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
                input: (e: any) => commands.setChatDraft(e.target?.value ?? ""),
                keydown: (e: any) => {
                  if (e.nativeEvent.key === "Enter" && !e.nativeEvent.isComposing) handleSendChat();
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

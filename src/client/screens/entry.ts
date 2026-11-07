import { button, div, element, input as textInput, label, p, span, type ViewContext } from "Rel3c";
import { TESTING_DISCLAIMER } from "../testing/same-keyboard.js";

export interface EntryCommands {
  joinQuickPlay(nickname: string): void;
  createLobby(nickname: string): void;
  joinByCode(nickname: string, code: string): void;
  setNickname(nickname: string): void;
  setRoomCode(code: string): void;
}

export interface EntryStateProps {
  nickname: string;
  roomCodeInput: string;
  connectionStatus: string;
  error: string | null;
}

export function createEntryScreen<TState extends EntryStateProps>(
  context: ViewContext<TState, any>,
  commands: EntryCommands,
) {
  const { derive } = context;

  const isValidNick = (nick: string) => nick.trim().length >= 1 && nick.trim().length <= 16;
  const isValidCode = (code: string) => /^[ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/.test(code.trim().toUpperCase());

  return element("div", { class: "entry-screen-wrapper" },
    div({ class: "entry-card" },
      div({ class: "entry-header" },
        element("h1", { class: "entry-title" }, "Bombing Bad"),
        p({ class: "entry-subtitle" }, "LOS POLLOS HERMANOS · MULTIPLAYER ARENA"),
        p({ class: "test-disclaimer" }, TESTING_DISCLAIMER),
      ),

      div({ class: "entry-field-group" },
        label({ htmlFor: "nickname-input", class: "field-label" }, "PLAYER NICKNAME"),
        textInput({
          id: "nickname-input",
          class: "entry-input",
          type: "text",
          maxLength: 16,
          placeholder: "e.g. Walter or Jesse",
          value: derive(s => s.nickname),
          dir: "auto",
          on: {
            input: (e: any) => commands.setNickname(e.target?.value ?? ""),
            keydown: (e: any) => {
              if (
                e.nativeEvent.key === "Enter" && !e.nativeEvent.isComposing
                && isValidNick(context.state.nickname)
                && context.state.connectionStatus === "open"
              ) {
                commands.joinQuickPlay(context.state.nickname);
              }
            },
          },
        }),
        p({ class: "field-hint" }, "1–16 characters · supports Arabic & Latin"),
      ),

      div({ class: "entry-actions" },
        button({
          type: "button",
          class: "btn-entry btn-quick-play",
          disabled: derive(s => s.connectionStatus !== "open" || !isValidNick(s.nickname)),
          onClick: () => commands.joinQuickPlay(context.state.nickname),
        }, derive(s => s.connectionStatus !== "open" ? "Connecting to server..." : "Quick Play (Matchmaking)")),
        button({
          type: "button",
          class: "btn-entry btn-code-join btn-create-lobby",
          disabled: derive(s => s.connectionStatus !== "open" || !isValidNick(s.nickname)),
          onClick: () => commands.createLobby(context.state.nickname),
        }, "Create Lobby"),
      ),

      div({ class: "entry-divider" },
        span({ class: "divider-line" }),
        span({ class: "divider-text" }, "OR JOIN WITH CODE"),
        span({ class: "divider-line" }),
      ),

      div({ class: "code-join-row" },
        textInput({
          id: "room-code-input",
          class: "entry-input code-input",
          type: "text",
          maxLength: 6,
          placeholder: "CODE",
          value: derive(s => s.roomCodeInput),
          on: {
            input: (e: any) => commands.setRoomCode((e.target?.value ?? "").toUpperCase()),
            keydown: (e: any) => {
              if (
                e.nativeEvent.key === "Enter" && !e.nativeEvent.isComposing
                && isValidNick(context.state.nickname)
                && isValidCode(context.state.roomCodeInput)
                && context.state.connectionStatus === "open"
              ) {
                commands.joinByCode(context.state.nickname, context.state.roomCodeInput);
              }
            },
          },
        }),
        button({
          type: "button",
          class: "btn-entry btn-code-join",
          disabled: derive(s => s.connectionStatus !== "open" || !isValidNick(s.nickname) || !isValidCode(s.roomCodeInput)),
          onClick: () => commands.joinByCode(context.state.nickname, context.state.roomCodeInput),
        }, "Join Code"),
      ),

      context.when(derive(s => s.error !== null), () =>
        div({ class: "entry-error-banner", role: "alert" },
          p({ class: "error-message" }, derive(s => s.error ?? "")),
        )),

      div({ class: "entry-status-footer" },
        span({
          class: derive(s => `status-dot ${s.connectionStatus === "open" ? "connected" : s.connectionStatus === "connecting" ? "connecting" : "offline"}`),
          "aria-hidden": "true",
        }),
        span({ class: "status-text" }, derive(s =>
          s.connectionStatus === "open"
            ? "Server connected"
            : s.connectionStatus === "connecting"
              ? "Connecting to server..."
              : "Server offline (run npm start)",
        )),
      ),
    ),
  );
}

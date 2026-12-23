import { button, div, element, input as textInput, label, p, span, type ViewContext } from "Rel3c";
import { validateNickname } from "../../shared/nickname.js";
import { displayKey, movementHint, type PlayerSettings } from "../input/settings.js";
import "./entry.css";

export interface EntryCommands {
  connect(): void;
  joinQuickPlay(nickname: string): void;
  createLobby(nickname: string): void;
  joinByCode(nickname: string, code: string): void;
  setNickname(nickname: string): void;
  setRoomCode(code: string): void;
  toggleSound(): void;
}

export interface EntryStateProps {
  nickname: string;
  roomCodeInput: string;
  connectionStatus: string;
  error: string | null;
  settings: PlayerSettings;
}

const isValidCode = (code: string) => /^[ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/.test(code.trim().toUpperCase());

export function createEntryScreen<TState extends EntryStateProps>(
  context: ViewContext<TState, any>,
  commands: EntryCommands,
) {
  const { derive } = context;

  const nickname = context.computed(state => validateNickname(state.nickname));
  const ready = (state: Pick<EntryStateProps, "connectionStatus">) => state.connectionStatus === "open" && nickname.value.ok;
  const submitted = (event: any) => event.nativeEvent.key === "Enter" && !event.nativeEvent.isComposing;
  const joinByCode = () => {
    const { state } = context;
    if (!ready(state) || !isValidCode(state.roomCodeInput)) return false;
    commands.joinByCode(state.nickname, state.roomCodeInput);
    return true;
  };

  return element("div", { class: "entry-screen-wrapper" },
    div({ class: "entry-scene", "aria-hidden": "true" }, span({ class: "entry-scene-rv" })),
    div({ class: "entry-layout" },
      element("header", { class: "entry-header" },
        element("h1", { class: "entry-title" }, span("Bombing"), " ", span({ class: "entry-title-accent" }, "Bad")),
        p({ class: "entry-subtitle" }, "Drop bombs. Grab power-ups. Be the last one standing."),
        element("ul", { class: "entry-controls", "aria-label": "Controls" },
          element("li", span({ class: "entry-key" }, derive(state => movementHint(state.settings))), "Move"),
          element("li", span({ class: "entry-key" }, derive(state => displayKey(state.settings.bindings.bomb[0]!))), "Drop a bomb"),
          element("li", span({ class: "entry-key" }, derive(state => displayKey(state.settings.bindings.chat[0]!))), "Chat"),
        ),
        p({ class: "entry-facts" }, "2–4 players · 3 lives · 5-minute rounds"),
      ),

      div({ class: "entry-card" },
        div({ class: "entry-field-group" },
          label({ htmlFor: "nickname-input", class: "field-label" }, "Your nickname"),
          textInput({
            id: "nickname-input",
            class: "entry-input",
            type: "text",
            placeholder: "Type a name to play",
            autocomplete: "off",
            value: derive(s => s.nickname),
            dir: "auto",
            on: {
              input: (e: any) => commands.setNickname(e.target?.value ?? ""),
              keydown: (e: any) => {
                // An invite link fills the code, so Enter goes to that room.
                if (!submitted(e) || joinByCode()) return;
                if (ready(context.state)) commands.joinQuickPlay(context.state.nickname);
              },
            },
          }),
          p({ class: "field-hint" }, derive(state => {
            const validation = nickname.value;
            return state.nickname && !validation.ok ? validation.message : "1–16 characters, Arabic or Latin";
          })),
        ),

        div({ class: "entry-actions" },
          button({
            type: "button",
            class: "btn-entry btn-quick-play",
            disabled: derive(s => !ready(s)),
            onClick: () => commands.joinQuickPlay(context.state.nickname),
          }, "Quick Play"),
          button({
            type: "button",
            class: "btn-entry btn-secondary btn-create-lobby",
            disabled: derive(s => !ready(s)),
            onClick: () => commands.createLobby(context.state.nickname),
          }, "Create Lobby"),
        ),

        div({ class: "entry-divider" }, span({ class: "divider-text" }, "Have a room code?")),

        div({ class: "code-join-row" },
          textInput({
            id: "room-code-input",
            class: "entry-input code-input",
            type: "text",
            maxLength: 6,
            placeholder: "CODE",
            autocomplete: "off",
            "aria-label": "Room code",
            value: derive(s => s.roomCodeInput),
            on: {
              input: (e: any) => commands.setRoomCode((e.target?.value ?? "").toUpperCase()),
              keydown: (e: any) => { if (submitted(e)) joinByCode(); },
            },
          }),
          button({
            type: "button",
            class: derive(s => `btn-entry btn-secondary btn-code-join${isValidCode(s.roomCodeInput) ? " is-ready" : ""}`),
            disabled: derive(s => !ready(s) || !isValidCode(s.roomCodeInput)),
            onClick: joinByCode,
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
              : s.connectionStatus === "closed"
                ? "Can't reach the game server"
                : "Connecting to server...",
          )),
          context.when(derive(s => s.connectionStatus === "closed"), () =>
            button({ type: "button", class: "entry-link-button", onClick: commands.connect }, "Connect")),
          button({
            type: "button", class: "entry-link-button entry-sound",
            "aria-pressed": derive(s => s.settings.display.sound),
            onClick: commands.toggleSound,
          }, derive(s => s.settings.display.sound ? "Sound on" : "Sound off")),
        ),
      ),
    ),
  );
}

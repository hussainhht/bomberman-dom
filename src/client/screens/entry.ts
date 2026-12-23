import { isMapId, isMapSize, MAP_IDS, MAP_LABELS, MAP_SIZES, type CharacterId, type MapId } from "../../shared/constants.js";
import type { LocalOptions } from "../local/connection.js";
import { localPlay } from "../local/mode.js";
import { button, div, element, input as textInput, label, p, span, type FrameworkEvent, type ViewContext } from "Rel3c";
import { validateNickname } from "../../shared/nickname.js";
import { instructionsPanel } from "./arena-menu.js";
import { touchEnabled } from "../input/touch.js";
import type { PlayerSettings } from "../input/settings.js";
import { createEntryCharacterPicker } from "./character-picker.js";
import "./entry.css";

export interface EntryCommands {
  localOptions?: LocalOptions;
  preloadArt?(id: MapId): void;
  connect(): void;
  joinQuickPlay(nickname: string): void;
  createLobby(nickname: string): void;
  joinByCode(nickname: string, code: string): void;
  setNickname(nickname: string): void;
  setCharacter(characterId: CharacterId): void;
  setRoomCode(code: string): void;
  toggleSound(): void;
  playIntro(): void;
}

export interface EntryStateProps {
  nickname: string;
  preferredCharacterId: CharacterId;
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
  const options = commands.localOptions;

  const nickname = context.computed(state => validateNickname(state.nickname));
  const ready = (state: Pick<EntryStateProps, "connectionStatus">) => state.connectionStatus === "open" && nickname.value.ok;
  const primary = localPlay ? commands.createLobby : commands.joinQuickPlay;
  const submitted = (event: any) => event.nativeEvent.key === "Enter" && !event.nativeEvent.isComposing;
  const joinByCode = () => {
    const { state } = context;
    if (!ready(state) || !isValidCode(state.roomCodeInput)) return false;
    commands.joinByCode(state.nickname, state.roomCodeInput);
    return true;
  };

  const playIntro = (event: FrameworkEvent) => {
    if (event.target instanceof Element && event.target.closest(".entry-sound")) return;
    commands.playIntro();
  };
  return element("div", { class: "entry-screen-wrapper",
    on: { pointerdown: playIntro, keydown: playIntro, click: playIntro },
  },
    div({ class: "entry-scene", "aria-hidden": "true",
      "data-still": derive(state => state.settings.display.reducedMotion ? "true" : null),
    },
      span({ class: "entry-land entry-mesas" }),
      span({ class: "entry-land entry-hills" }),
      span({ class: "entry-land entry-scrub" }),
      span({ class: "entry-road" }),
      span({ class: "entry-drive" },
        span({ class: "entry-scene-rv" },
          span({ class: "entry-wheel rear" }), span({ class: "entry-wheel front" }),
          span({ class: "entry-headlight" }),
        ),
      ),
    ),
    div({ class: "entry-layout" },
      element("header", { class: "entry-header" },
        element("h1", { class: "entry-title" }, span("Bombing"), " ", span({ class: "entry-title-accent" }, "Bad")),
        div({ class: "entry-tools" },
          button({ type: "button", class: "entry-help-button", popovertarget: "entry-help",
            "aria-haspopup": "dialog" }, span({ "aria-hidden": "true" }, "?"), "Help"),
          button({
            type: "button", class: "entry-sound",
            "aria-pressed": derive(s => s.settings.display.sound),
            onClick: commands.toggleSound,
          }, span({ class: "entry-levels", "aria-hidden": "true" }, span(), span(), span(), span()),
          derive(s => s.settings.display.sound ? "Sound on" : "Sound off")),
        ),
      ),
      div({ id: "entry-help", role: "dialog", popover: "auto", class: "entry-help arena-menu-panel arena-menu-instructions",
        "aria-labelledby": "entry-help-title" },
        div({ class: "entry-help-heading" },
          element("h2", { id: "entry-help-title" }, "How to Play"),
          button({ type: "button", class: "entry-help-close", popovertarget: "entry-help", popovertargetaction: "hide", autofocus: true,
            "aria-label": "Close help" }, "Close"),
        ),
        p({ class: "entry-help-start" }, localPlay
          ? "Enter Lobby to explore with three bots, or choose Start to jump straight into a match."
          : "Choose Quick Play to find a crew, create a lobby for friends, or join with a room code."),
        ...instructionsPanel(context),
        p({ class: "entry-help-menu" }, touchEnabled ? "Tap Menu during a match for settings and help." :
          "Press Esc during a match to open the menu and change your controls."),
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
            "aria-describedby": "nickname-hint",
            "aria-invalid": derive(s => !!s.nickname && !nickname.value.ok),
            value: derive(s => s.nickname),
            dir: "auto",
            on: {
              input: (e: any) => commands.setNickname(e.target?.value ?? ""),
              keydown: (e: any) => {
                // An invite link fills the code, so Enter goes to that room.
                if (!submitted(e) || joinByCode()) return;
                if (ready(context.state)) primary(context.state.nickname);
              },
            },
          }),
          p({ id: "nickname-hint", class: "field-hint", role: "status" }, derive(state => {
            const validation = nickname.value;
            return state.nickname && !validation.ok ? validation.message : "";
          })),
        ),

        div({ class: "entry-field-group" },
          span({ class: "field-label" }, "Character"),
          createEntryCharacterPicker(context, commands.setCharacter),
        ),

        localPlay && options ? div({ class: "entry-match-options" },
          label({ class: "entry-field-group field-label" }, "Arena",
            element("select", { class: "entry-input", value: options.mapId,
              on: { change: e => {
                if (e.target instanceof HTMLSelectElement && isMapId(e.target.value)) {
                  options.mapId = e.target.value;
                  commands.preloadArt?.(options.mapId);
                }
              } },
            }, MAP_IDS.map(id => element("option", { value: id }, MAP_LABELS[id])))),
          label({ class: "entry-field-group field-label" }, "Size",
            element("select", { class: "entry-input", value: String(options.mapSize),
              on: { change: e => {
                const size = e.target instanceof HTMLSelectElement ? Number(e.target.value) : null;
                if (isMapSize(size)) options.mapSize = size;
              } },
            }, MAP_SIZES.map(size => element("option", { value: String(size) }, `${size} × ${size}`)))),
        ) : null,
        div({ class: "entry-actions" },
          button({
            type: "button",
            class: "btn-entry btn-quick-play",
            disabled: derive(s => !ready(s)),
            onClick: () => primary(context.state.nickname),
          }, localPlay ? "Enter Lobby" : "Quick Play"),
          button({
            type: "button",
            class: "btn-entry btn-secondary btn-create-lobby",
            disabled: derive(s => !ready(s)),
            onClick: () => (localPlay ? commands.joinQuickPlay : commands.createLobby)(context.state.nickname),
          }, localPlay ? "Start" : "Create Lobby"),
        ),

        ...(!localPlay ? [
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
        ] : []),
        context.when(derive(s => s.error !== null), () =>
          div({ class: "entry-error-banner", role: "alert" },
            p({ class: "error-message" }, derive(s => s.error ?? "")),
          )),

        localPlay ? null : div({ class: "entry-status-footer", role: "status" },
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
        ),
      ),
    ),
  );
}

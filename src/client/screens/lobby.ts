import { localPlay } from "../local/mode.js";
import { button, div, element, p, span, type Definitions, type ViewContext } from "Rel3c";
import type { RoomPlayerSummary } from "../session/lifecycle.js";
import { MAP_IDS, MAP_LABELS, MAP_SIZES, isMapId, type MapId, type MapSize, type RoomVisibility } from "../../shared/constants.js";
import { createLobbyWorld, type LobbyWorldState } from "./lobby-world.js";
import { createLobbyEnvironment } from "./lobby-environment.js";
import { fitLobbyViewport, LOBBY_WORLD_WIDTH, LOBBY_WORLD_HEIGHT } from "./lobby-viewport.js";
import type { keyboardScope } from "../input/rel3c.js";
import type { KeyboardPartnerView } from "../state.js";
import { PARTNER_KEY_LINE, TESTING_DISCLAIMER } from "../testing/same-keyboard.js";
import { displayKey, movementHint } from "../input/settings.js";
import { createRoomChat, type RoomChatCommands, type RoomChatState } from "./room-chat.js";
import "./lobby.css";
import { touchControls, touchEnabled, type TouchCommands } from "./touch.js";
import type { Direction } from "../input/controller.js";

export interface LobbyCommands extends RoomChatCommands, Pick<TouchCommands, "pad"> {
  startMatch?(): void;
  leaveRoom(): void;
  setCopyFeedback(message: string | null): void;
  inviteLink(code: string): string;
  toggleSound(): void;
  setMapSize(size: MapSize): boolean;
  setMap(mapId: MapId): boolean;
  setVisibility(visibility: RoomVisibility): boolean;
  input: ReturnType<typeof keyboardScope>;
  addKeyboardPartner(): void;
}

export interface LobbyStateProps extends LobbyWorldState, RoomChatState {
  padDirection: Direction;
  layout: { width: number; height: number };
  visibility: RoomVisibility;
  mapId: MapId;
  mapSize: MapSize;
  isHost: boolean;
  connectionStatus: string;
  roomCode: string | null;
  roomId: string | null;
  countdownSeconds: number;
  players: RoomPlayerSummary[];
  copyFeedback: string | null;
  error: string | null;
  keyboardPartner: KeyboardPartnerView;
}

export function createLobbyScreen<S extends LobbyStateProps, D extends Definitions<S>>(
  context: ViewContext<S, D>, commands: LobbyCommands,
) {
  const { derive } = context;
  const chat = createRoomChat(context, commands);
  const localKeys = context.computed(state => movementHint(state.settings, ["joined", "in_match"].includes(state.keyboardPartner.status)));
  let live = true;
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  const copy = (what: "code" | "link") => {
    const code = context.state.roomCode;
    if (!code) return;
    const text = what === "link" ? commands.inviteLink(code) : code;
    // Browsers expose the clipboard on HTTPS and localhost only, so a guest on
    // a plain network address sees the text to copy by hand.
    const fallback = what === "link" ? text : "Select the code to copy it.";
    const report = (message: string) => {
      if (!live) return;
      commands.setCopyFeedback(message);
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => { if (live) commands.setCopyFeedback(null); }, message === text ? 20_000 : 3500);
    };
    if (!navigator.clipboard) { report(fallback); return; }
    navigator.clipboard.writeText(text).then(() => report(what === "link" ? "Invite link copied. Send it to your friends." : "Code copied"), () => report(fallback));
  };

  context.onDispose(() => {
    live = false;
    clearTimeout(copyTimer);
  });

  return element("section", { class: "lobby-screen-wrapper", "data-local": localPlay ? "true" : null,
    "data-touch": touchEnabled ? "true" : null,
    "aria-label": localPlay ? "Los Pollos Hermanos lobby" : "Los Pollos Hermanos multiplayer lobby",
    on: commands.input.on,
    onKey: (key, event) => { if (!chat.handleKey(key, event)) commands.input.onKey(key, event); },
  },
    div({ class: "lobby-camera", style: derive(s => {
      const fit = fitLobbyViewport(s.layout.width, s.layout.height);
      return { width: `${LOBBY_WORLD_WIDTH}px`, height: `${LOBBY_WORLD_HEIGHT}px`,
        transform: `translate(${fit.left}px, ${fit.top}px) scale(${fit.scale})` };
    }) }, createLobbyEnvironment(context), createLobbyWorld(context)),
    div({ class: "lobby-atmosphere", "aria-hidden": "true" }),
    element("header", { class: "lobby-hud" },
      localPlay ? div({ class: "lobby-venue" },
        element("h1", "Los Pollos Hermanos"),
        p({ role: "status" }, derive(s => `${s.players.length} / 4 players · ${Math.max(0, s.players.length - 1)} bots`)),
      ) : div({ class: "lobby-hud-room hud-plate" },
        span({ class: "lobby-hud-label" }, "ROOM CODE"),
        div({ class: "lobby-code-row" },
          span({ class: "room-code-value" }, derive(s => s.roomCode ?? "------")),
          button({ type: "button", class: "lobby-hud-button", onClick: () => copy("code"), title: "Copy room code" }, "Copy"),
          button({ type: "button", class: "lobby-hud-button lobby-invite-button", onClick: () => copy("link"), title: "Copy a link that opens this room" }, "Invite link"),
        ),
        div({ class: "lobby-room-meta" },
          span({ class: "lobby-visibility" }, derive(s => s.visibility === "private" ? "PRIVATE · CODE ONLY" : "PUBLIC · OPEN TO CREW")),
          context.when(derive(s => s.isHost), () => button({ type: "button", class: "lobby-visibility-button",
            disabled: derive(s => s.connectionStatus !== "open"), onClick: () => commands.setVisibility(context.state.visibility === "private" ? "public" : "private"),
          }, derive(s => s.visibility === "private" ? "Make public" : "Make private"))),
        ),
        span({ class: "lobby-copy-feedback", role: "status" }, derive(s => s.copyFeedback ?? "")),
      ),
      localPlay ? null : div({ class: "lobby-hud-status hud-plate", role: "status" },
        div({ class: "lobby-crew-count" }, span(derive(s => `${s.players.length} / 4`)), span({ class: "lobby-hud-label" }, "CREW CONNECTED")),
        div({ class: "lobby-crew-slots", "aria-hidden": "true" }, [0, 1, 2, 3].map(index => span({ class: derive(s => index < s.players.length ? "is-filled" : "") }))),
        p({ class: "lobby-wait-state" }, derive(s => s.phase === "countdown" ? s.countdownSeconds <= 3 ? "ALL ABOARD · RV DEPARTING" : "DEPARTURE IN" : s.lobbyDeadlineMs !== null ? "MORE CREW CAN JOIN FOR" : "WAITING FOR THE CREW")),
        context.when(derive(s => s.lobbyDeadlineMs !== null), () => span({ class: derive(s => `countdown-number${s.phase === "waiting" ? " is-waiting" : ""}`), role: "timer", "aria-label": derive(s => `${s.countdownSeconds} seconds`) }, derive(s => String(s.countdownSeconds)))),
      ),
      div({ class: localPlay ? "lobby-round" : "lobby-hud-destination hud-plate" },
        context.when(derive(s => s.isHost), () => element("label", { class: "lobby-map-control" },
          span({ class: "lobby-hud-label" }, derive(s => s.phase === "waiting" ? "Arena" : "Arena locked")),
          element("select", { id: "lobby-map-select", value: derive(s => {
            // Reassert the confirmed value after a rejected browser-edited choice.
            void s.error;
            return s.mapId;
          }), disabled: derive(s => s.phase !== "waiting" || s.connectionStatus !== "open"),
            on: { change: e => { if (e.target instanceof HTMLSelectElement && isMapId(e.target.value)) commands.setMap(e.target.value); } },
          }, MAP_IDS.map(id => element("option", { value: id }, MAP_LABELS[id]))),
        ), () => div(
          span({ class: "lobby-hud-label" }, "CHOSEN BY THE HOST"),
          p({ class: "lobby-destination-name" }, derive(s => MAP_LABELS[s.mapId])),
        )),
        context.when(derive(s => s.isHost), () => div({ class: "lobby-size-control", role: "group", "aria-label": "Map size" },
          span({ class: "lobby-hud-label" }, "Size"),
          div({ class: "lobby-size-row" }, MAP_SIZES.map(size => button({ type: "button", class: "lobby-hud-button lobby-size-button",
            "aria-pressed": derive(s => s.mapSize === size), disabled: derive(s => s.phase !== "waiting" || s.connectionStatus !== "open"),
            onClick: () => commands.setMapSize(size) }, `${size}×${size}`))),
        ), () => span({ class: "lobby-hud-label lobby-size-readout" }, derive(s => `MAP ${s.mapSize} × ${s.mapSize}`))),
        localPlay ? button({ type: "button", class: "lobby-start",
          disabled: derive(s => !s.isHost || s.phase !== "waiting" || s.connectionStatus !== "open"),
          onClick: () => commands.startMatch?.(),
        }, "Start") : null,
      ),
    ),
    touchEnabled ? context.when(derive(s => !s.chatOpen && s.connectionStatus === "open" &&
      (s.phase !== "countdown" || s.countdownSeconds > 3)), pad =>
      touchControls(commands, pad.derive(s => s.padDirection), false)) : null,
    chat.overlay,
    context.when(derive(s => s.error !== null || s.connectionStatus !== "open"), () => div({ class: "lobby-error", role: "alert" }, derive(s => s.error ?? "Connection lost. Leave the lobby to reconnect."))),
    element("footer", { class: "lobby-footer-hud" },
      div({ class: "lobby-key-hints" }, span({ class: "lobby-move-hint" }, element("span", { class: "lobby-keycap" }, derive(() => localKeys.value)), " Move"), chat.trigger),
      localPlay ? null : div({ class: "lobby-location", "aria-hidden": "true" }, span("LOS POLLOS HERMANOS"), element("small", "ALBUQUERQUE, NEW MEXICO")),
      div({ class: "lobby-footer-actions" },
        button({ type: "button", class: "lobby-hud-button lobby-sound-button", "aria-pressed": derive(s => s.settings.display.sound),
          onClick: commands.toggleSound }, derive(s => s.settings.display.sound ? "Sound on" : "Sound off")),
        // A development aid: players each bring their own keyboard.
        !import.meta.env?.DEV ? null : element("details", { class: "lobby-test-tools" }, element("summary", "Keyboard test"),
          div({ class: "lobby-test-popover" }, p(TESTING_DISCLAIMER),
            p(derive(state => `You: ${localKeys.value} move, ${displayKey(state.settings.bindings.bomb[0]!)} bomb in combat`)),
            p(PARTNER_KEY_LINE),
            button({ type: "button", class: "lobby-hud-button", "aria-disabled": derive(s => !s.roomCode || ["connecting", "joined", "in_match"].includes(s.keyboardPartner.status)),
              onClick: () => { if (context.state.roomCode && !["connecting", "joined", "in_match"].includes(context.state.keyboardPartner.status)) commands.addKeyboardPartner(); },
            }, "Add second player on this keyboard"),
            p({ role: "status" }, derive(s => s.keyboardPartner.detail)),
          )),
        button({ type: "button", class: "btn-leave-lobby", onClick: commands.leaveRoom }, "Leave Lobby"),
      ),
    ),
  );
}

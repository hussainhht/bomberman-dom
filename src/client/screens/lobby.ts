import { button, div, element, p, span, type Definitions, type KeyboardHandler, type ViewContext } from "Rel3c";
import type { RoomPlayerSummary } from "../session/lifecycle.js";
import { BOT_COUNTS, type BotCount, type BotDifficulty } from "../../shared/bots.js";
import type { JoinRequestSummary } from "../../shared/protocol/rooms.js";
import { MAP_SIZES, type CharacterId, type MapId, type MapSize, type RoomVisibility } from "../../shared/constants.js";
import type { MapVoteState } from "../../shared/map-vote.js";
import { createLobbyWorld, type LobbyWorldState } from "./lobby-world.js";
import { fitLobbyViewport, LOBBY_WORLD_WIDTH, LOBBY_WORLD_HEIGHT } from "./lobby-viewport.js";
import type { keyboardScope } from "../input/rel3c.js";
import type { KeyboardPartnerView } from "../state.js";
import { PARTNER_KEY_LINE, TESTING_DISCLAIMER } from "../testing/same-keyboard.js";
import { displayKey, movementHint } from "../input/settings.js";
import { createRoomChat, type RoomChatCommands, type RoomChatState } from "./room-chat.js";
import { settingsPanel, type SettingsCommands } from "./arena-menu.js";
import type { ArenaMenuState } from "./arena-menu-state.js";
import { createLobbyCharacterPicker } from "./character-picker.js";
import { createMapVoteOverlay } from "./map-vote.js";
import { createModePlate, createModeSelect, modePickerVisible, type ModeSelectCommands } from "./mode-select.js";
import type { GameMode } from "../../shared/game-mode.js";
import { createDifficultyControl, createJoinRequests, createReadyControl, createVisibilityControl, waitLine } from "./lobby-controls.js";
import "./lobby.css";
import { touchControls, touchEnabled, type TouchCommands } from "./touch.js";
import type { Direction } from "../input/controller.js";

export interface LobbyCommands extends RoomChatCommands, SettingsCommands, Pick<TouchCommands, "pad">, ModeSelectCommands {
  startMatch?(): void;
  leaveRoom(): void;
  setCopyFeedback(message: string | null): void;
  inviteLink(code: string): string;
  handleMenuKey: KeyboardHandler;
  setMapSize(size: MapSize): boolean;
  setBotCount(count: BotCount): boolean;
  setBotDifficulty(difficulty: BotDifficulty): boolean;
  setReady(ready: boolean): boolean;
  answerJoin(joinRequestId: string, accept: boolean): boolean;
  setVisibility(visibility: RoomVisibility): boolean;
  voteMap(mapId: MapId): boolean;
  selectCharacter(characterId: CharacterId): boolean;
  input: ReturnType<typeof keyboardScope>;
  addKeyboardPartner(): void;
}

export interface LobbyStateProps extends LobbyWorldState, RoomChatState {
  solo: boolean;
  arenaMenu: ArenaMenuState;
  padDirection: Direction;
  layout: { width: number; height: number };
  visibility: RoomVisibility;
  mapSize: MapSize;
  gameMode: GameMode | null;
  botCount: BotCount;
  botDifficulty: BotDifficulty;
  joinRequests: JoinRequestSummary[];
  modePickerOpen: boolean;
  mapVote: MapVoteState | null;
  isHost: boolean;
  connectionStatus: string;
  resuming: boolean;
  roomCode: string | null;
  roomId: string | null;
  playerId: string | null;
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
  // Fixed for the life of a lobby.
  const { solo } = context.state;
  const chat = createRoomChat(context, commands);
  const shortcuts = div({ class: "lobby-shortcuts" }, chat.trigger,
    button({ type: "button", class: "lobby-settings-button", "aria-label": "Settings", "aria-keyshortcuts": "Escape",
      title: touchEnabled ? "Settings" : "Settings (Esc)", disabled: derive(s => s.chatOpen),
      onClick: () => commands.showMenu("settings") }),
  );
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

  return element("section", { class: "lobby-screen-wrapper", "data-local": solo ? "true" : null,
    "data-touch": touchEnabled ? "true" : null,
    "aria-label": solo ? "Los Pollos Hermanos lobby" : "Los Pollos Hermanos multiplayer lobby",
    on: commands.input.on,
    onKey: (key, event) => {
      if (context.state.chatOpen && key.type !== "reset") { chat.handleKey(key, event); return; }
      if (commands.handleMenuKey(key, event)) return;
      if (key.type === "keydown" && !key.repeat && context.state.arenaMenu.page === null &&
        context.state.phase === "countdown" && context.state.mapVote !== null &&
        (key.key === "1" || key.key === "2" || key.key === "3")) {
        const chosen = context.state.mapVote.candidates[Number(key.key) - 1];
        if (chosen) {
          event.preventDefault();
          commands.voteMap(chosen);
          return;
        }
      }
      if (key.type === "reset" || (context.state.arenaMenu.page === null && !chat.handleKey(key, event))) commands.input.onKey(key, event);
    },
  },
    div({ class: "lobby-camera", style: derive(s => {
      const fit = fitLobbyViewport(s.layout.width, s.layout.height, solo, s.lobbyAvatars.find(player => player.local));
      return { width: `${LOBBY_WORLD_WIDTH}px`, height: `${LOBBY_WORLD_HEIGHT}px`,
        transform: `translate(${fit.left}px, ${fit.top}px) scale(${fit.scale})` };
    }) }, createLobbyWorld(context)),
    element("header", { class: "lobby-hud" },
      solo ? div({ class: "lobby-venue" },
        element("h1", "Los Pollos Hermanos"),
        shortcuts,
        p({ role: "status" }, derive(s => `${s.players.length} / 4 players · ${Math.max(0, s.players.length - 1)} bots`)),
      ) : div({ class: "lobby-hud-room hud-plate" },
        div({ class: "lobby-room-title" }, span({ class: "lobby-hud-label" }, "ROOM CODE"), shortcuts),
        div({ class: "lobby-code-row" },
          span({ class: "room-code-value" }, derive(s => s.roomCode ?? "------")),
          button({ type: "button", class: "lobby-hud-button", onClick: () => copy("code"), title: "Copy room code" }, "Copy"),
          button({ type: "button", class: "lobby-hud-button lobby-invite-button", onClick: () => copy("link"), title: "Copy a link that opens this room" }, "Invite link"),
        ),
        createVisibilityControl(context, commands.setVisibility),
        span({ class: "lobby-copy-feedback", role: "status" }, derive(s => s.copyFeedback ?? "")),
      ),
      solo ? null : div({ class: "lobby-hud-center" },
        div({ class: "lobby-hud-status hud-plate" },
          div({ class: "lobby-status-text", role: "status" },
            div({ class: "lobby-crew-count" }, span(derive(s => `${s.players.length} / 4`)), span({ class: "lobby-hud-label" }, "CREW CONNECTED")),
            div({ class: "lobby-crew-slots", "aria-hidden": "true" }, [0, 1, 2, 3].map(index => span({ class: derive(s => index < s.players.length ? "is-filled" : "") }))),
            p({ class: "lobby-wait-state" }, derive(s => s.phase === "countdown" ? s.countdownSeconds <= 3 ? "ALL ABOARD · RV DEPARTING" : "DEPARTURE IN" : waitLine(s.players))),
          ),
          context.when(derive(s => s.lobbyDeadlineMs !== null), () => span({ class: derive(s => `countdown-number${s.phase === "waiting" ? " is-waiting" : ""}`), role: "timer", "aria-label": derive(s => `${s.countdownSeconds} seconds`) }, derive(s => String(s.countdownSeconds)))),
          createReadyControl(context, commands.setReady),
        ),
        div({ class: "lobby-hud-slot" },
          createModePlate(context, commands),
          createJoinRequests(context, commands.answerJoin),
        ),
      ),
      div({ class: solo ? "lobby-round" : "lobby-hud-destination hud-plate" },
        context.when(derive(s => s.isHost), () => div({ class: "lobby-size-control", role: "group", "aria-label": "Map size" },
          span({ class: "lobby-hud-label" }, "Map size"),
          div({ class: "lobby-size-row" }, MAP_SIZES.map(size => button({ type: "button", class: "lobby-hud-button lobby-size-button",
            "aria-pressed": derive(s => s.mapSize === size), disabled: derive(s => s.phase !== "waiting" || s.connectionStatus !== "open"),
            onClick: () => commands.setMapSize(size) }, `${size}×${size}`))),
        ), () => span({ class: "lobby-hud-label lobby-size-readout" }, derive(s => `MAP ${s.mapSize} × ${s.mapSize}`))),
        // People always come first: a bot leaves when someone needs its seat.
        solo ? null : context.when(derive(s => s.isHost), () => div({ class: "lobby-size-control", role: "group", "aria-label": "Bots" },
          span({ class: "lobby-hud-label" }, "Bots"),
          div({ class: "lobby-size-row" }, BOT_COUNTS.map(count => button({ type: "button", class: "lobby-hud-button lobby-size-button",
            "aria-pressed": derive(s => s.botCount === count), disabled: derive(s => s.phase !== "waiting" || s.connectionStatus !== "open"),
            onClick: () => commands.setBotCount(count) }, String(count)))),
        ), () => span({ class: "lobby-hud-label lobby-size-readout" }, derive(s => `BOTS ${s.players.filter(player => player.isBot).length}`))),
        createDifficultyControl(context, commands.setBotDifficulty),
        solo ? createModePlate(context, commands) : null,
        solo ? button({ type: "button", class: "lobby-start",
          disabled: derive(s => !s.isHost || s.phase !== "waiting" || s.connectionStatus !== "open"),
          onClick: () => commands.startMatch?.(),
        }, "Start") : null,
      ),
    ),
    context.when(derive(s => !s.chatOpen && !modePickerVisible(s) && s.arenaMenu.page === null && s.mapVote === null && s.connectionStatus === "open" &&
      (s.phase !== "countdown" || s.countdownSeconds > 3)), () =>
      createLobbyCharacterPicker(context, commands.selectCharacter, solo)),
    createMapVoteOverlay(context, commands.voteMap),
    createModeSelect(context, commands),
    touchEnabled ? context.when(derive(s => !s.chatOpen && !modePickerVisible(s) && s.arenaMenu.page === null && s.mapVote === null && s.connectionStatus === "open" &&
      (s.phase !== "countdown" || s.countdownSeconds > 3)), pad =>
      touchControls(commands, pad.derive(s => s.padDirection), false)) : null,
    chat.overlay,
    context.when(derive(s => s.error !== null || s.connectionStatus !== "open"), () => div({ class: "lobby-error", role: "alert" }, derive(s => s.error ?? (s.resuming ? "Connection lost. Getting you back into the lobby…" : "Connection lost. Leave the lobby to reconnect.")))),
    context.when(derive(s => s.arenaMenu.page === "settings"), menu =>
      div({ class: "arena-menu-layer is-open" },
        element("section", { id: "arena-menu-panel", class: "arena-menu-panel arena-menu-settings lobby-settings",
          role: "dialog", "aria-modal": "true", "aria-labelledby": "arena-menu-heading" },
          div({ class: "lobby-settings-title" },
            element("h2", { id: "arena-menu-heading", tabindex: -1 }, "Settings"),
            button({ type: "button", class: "arena-menu-button", onClick: commands.backMenu },
              menu.derive(s => s.arenaMenu.capture ? "Cancel Rebind" : "Back")),
          ),
          div({ class: "arena-settings-sections" }, settingsPanel(menu, commands, "lobby")),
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
          button({ type: "button", class: "arena-menu-button btn-leave-lobby", onClick: commands.leaveRoom }, "Leave Lobby"),
        ),
      )),
  );
}

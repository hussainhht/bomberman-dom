import { button, div, element, input as textInput, p, span, type Definitions, type ViewContext } from "Rel3c";
import type { ChatMessageSummary, ChatSubmission, RoomPlayerSummary } from "../session/lifecycle.js";
import { MAP_IDS, MAP_LABELS, MAP_SIZES, isMapId, type MapId, type MapSize, type RoomVisibility } from "../../shared/constants.js";
import { createLobbyWorld, type LobbyWorldState } from "./lobby-world.js";
import { createLobbyEnvironment } from "./lobby-environment.js";
import { fitLobbyViewport, LOBBY_WORLD_WIDTH, LOBBY_WORLD_HEIGHT } from "./lobby-viewport.js";
import { departurePresentation } from "./lobby-scene.js";
import { editable, type keyboardScope } from "../input/rel3c.js";
import type { KeyboardPartnerView } from "../state.js";
import { LOCAL_KEY_LINE, PARTNER_KEY_LINE, TESTING_DISCLAIMER } from "../testing/same-keyboard.js";
import "./lobby.css";

export interface LobbyCommands {
  leaveRoom(): void;
  sendChat(text: string, complete?: (result: ChatSubmission) => void): boolean;
  setChatDraft(draft: string): void;
  setChatUI(value: { open?: boolean; pending?: boolean; feedback?: string | null }): void;
  setChatPreviews(messages: ChatMessageSummary[]): void;
  setCopyFeedback(message: string | null): void;
  setMapSize(size: MapSize): boolean;
  setMap(mapId: MapId): boolean;
  setVisibility(visibility: RoomVisibility): boolean;
  resetInput(): void;
  focus(target: "world" | "chat"): void;
  input: ReturnType<typeof keyboardScope>;
  addKeyboardPartner(): void;
}

export interface LobbyStateProps extends LobbyWorldState {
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
  chatMessages: ChatMessageSummary[];
  chatDraft: string;
  chatOpen: boolean;
  chatPending: boolean;
  chatFeedback: string | null;
  chatPreviews: ChatMessageSummary[];
  copyFeedback: string | null;
  error: string | null;
  keyboardPartner: KeyboardPartnerView;
}

export function createLobbyScreen<S extends LobbyStateProps, D extends Definitions<S>>(
  context: ViewContext<S, D>, commands: LobbyCommands,
) {
  const { derive } = context;
  let live = true;
  let composing = false;
  let previewTimer: ReturnType<typeof setTimeout> | undefined;
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  const gathering = () => departurePresentation({ phase: context.state.phase, deadlineMs: context.state.lobbyDeadlineMs }, context.state.sceneTimeMs).stage === "gathering";
  // Native focus emits focusin/out. Defer until Rel3c has finished its render
  // callback so those events enter the normal public event lane.
  const focus = (target: "world" | "chat") => context.schedule("frame", () => {
    queueMicrotask(() => { if (live) commands.focus(target); });
  });
  const closeChat = () => {
    commands.resetInput();
    // Move focus before the conditional composer is removed. Removing a focused
    // input during rendering would emit a nested native blur/focusout event.
    queueMicrotask(() => {
      if (!live) return;
      commands.focus("world");
      composing = false;
      commands.setChatUI({ open: false });
    });
  };
  const openChat = () => {
    if (context.state.chatOpen || context.state.connectionStatus !== "open" || !gathering()) return;
    // Release while the old movement destination is still usable, before the
    // state switch suppresses it. This sends the established sequenced stop.
    commands.resetInput();
    commands.setChatUI({ open: true });
    focus("chat");
  };
  const sendChat = () => {
    if (context.state.chatPending || composing) return;
    commands.setChatUI({ pending: true, feedback: null });
    const sent = commands.sendChat(context.state.chatDraft, result => {
      if (!live) return;
      commands.setChatUI({ pending: false, feedback: result.ok ? null : result.message });
      if (result.ok) { commands.setChatDraft(""); closeChat(); }
      else if (context.state.chatOpen) focus("chat");
    });
    if (!sent && context.state.chatPending) commands.setChatUI({ pending: false, feedback: "Message could not be sent. Try again when connected." });
  };
  const copyCode = () => {
    const code = context.state.roomCode;
    if (!code) return;
    const report = (message: string) => {
      if (!live) return;
      commands.setCopyFeedback(message);
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => { if (live) commands.setCopyFeedback(null); }, 3500);
    };
    if (!navigator.clipboard) { report("Select the code to copy it."); return; }
    navigator.clipboard.writeText(code).then(() => report("Code copied"), () => report("Select the code to copy it."));
  };

  // One timer per view, bounded to three recent live messages. Existing retained
  // history is not replayed as a notification when the screen mounts.
  const messages = context.observe(s => s.chatMessages.at(-1)?.id, () => {
    queueMicrotask(() => {
      if (!live) return;
      context.schedule("normal", () => {
        messages.read();
        commands.setChatPreviews(context.state.chatMessages.slice(-3).map(message => ({ ...message })));
        clearTimeout(previewTimer);
        previewTimer = setTimeout(() => { if (live) commands.setChatPreviews([]); }, 7000);
        context.schedule("frame", () => {
          if (context.state.chatOpen) document.getElementById("lobby-chat-latest")?.scrollIntoView({ block: "nearest" });
        });
      });
    });
  });
  context.onDispose(() => {
    live = false;
    clearTimeout(previewTimer); clearTimeout(copyTimer);
    commands.resetInput();
  });
  focus("world");

  const messageRows = (owner: ViewContext<S, D>, preview: boolean) => owner.keyed(
    owner.derive(s => preview ? s.chatPreviews : s.chatMessages), message => message.id, row => div({ class: "chat-message-row", "data-msg-id": row.key },
      span({ class: "chat-sender", dir: "auto" }, row.derive(() => `${row.value.senderNickname}: `)),
      span({ class: "chat-text", dir: "auto" }, row.item.text),
    ));

  return element("section", { class: "lobby-screen-wrapper", "aria-label": "Los Pollos Hermanos multiplayer lobby",
    "data-chat-open": derive(s => s.chatOpen), on: commands.input.on,
    onKey: (key, event) => {
      if (key.type === "keydown" && !key.repeat && !key.isComposing && !key.altKey && !key.ctrlKey && !key.metaKey) {
        if (context.state.chatOpen && key.key === "Escape") { event.preventDefault(); closeChat(); return; }
        if (!context.state.chatOpen && !editable(event.target) && (key.code === "KeyT" || key.key.toLowerCase() === "t")) {
          event.preventDefault(); openChat(); return;
        }
      }
      if (context.state.chatOpen) { commands.resetInput(); return; }
      commands.input.onKey(key, event);
    },
  },
    div({ class: "lobby-camera", style: derive(s => {
      const fit = fitLobbyViewport(s.layout.width, s.layout.height);
      return { width: `${LOBBY_WORLD_WIDTH}px`, height: `${LOBBY_WORLD_HEIGHT}px`,
        transform: `translate(${fit.left}px, ${fit.top}px) scale(${fit.scale})` };
    }) }, createLobbyEnvironment(context), createLobbyWorld(context)),
    div({ class: "lobby-atmosphere", "aria-hidden": "true" }),
    element("header", { class: "lobby-hud" },
      div({ class: "lobby-hud-room hud-plate" },
        span({ class: "lobby-hud-label" }, "ROOM CODE"),
        div({ class: "lobby-code-row" },
          span({ class: "room-code-value" }, derive(s => s.roomCode ?? "------")),
          button({ type: "button", class: "lobby-hud-button", onClick: copyCode, title: "Copy room code" }, "Copy"),
        ),
        div({ class: "lobby-room-meta" },
          span({ class: "lobby-visibility" }, derive(s => s.visibility === "private" ? "PRIVATE · CODE ONLY" : "PUBLIC · OPEN TO CREW")),
          context.when(derive(s => s.isHost), () => button({ type: "button", class: "lobby-visibility-button",
            disabled: derive(s => s.connectionStatus !== "open"), onClick: () => commands.setVisibility(context.state.visibility === "private" ? "public" : "private"),
          }, derive(s => s.visibility === "private" ? "Make public" : "Make private"))),
        ),
        span({ class: "lobby-copy-feedback", role: "status" }, derive(s => s.copyFeedback ?? "")),
      ),
      div({ class: "lobby-hud-status hud-plate", role: "status" },
        div({ class: "lobby-crew-count" }, span(derive(s => `${s.players.length} / 4`)), span({ class: "lobby-hud-label" }, "CREW CONNECTED")),
        div({ class: "lobby-crew-slots", "aria-hidden": "true" }, [0, 1, 2, 3].map(index => span({ class: derive(s => index < s.players.length ? "is-filled" : "") }))),
        p({ class: "lobby-wait-state" }, derive(s => s.phase === "countdown" ? s.countdownSeconds <= 3 ? "ALL ABOARD · RV DEPARTING" : "DEPARTURE IN" : "WAITING FOR THE CREW")),
        context.when(derive(s => s.phase === "countdown"), () => span({ class: "countdown-number" }, derive(s => `${s.countdownSeconds}s`))),
      ),
      div({ class: "lobby-hud-destination hud-plate" },
        span({ class: "lobby-hud-label" }, "NEXT STOP"),
        p({ class: "lobby-destination-name" }, derive(s => MAP_LABELS[s.mapId])),
        context.when(derive(s => s.isHost), () => element("label", { class: "lobby-map-control" },
          span({ class: "lobby-hud-label" }, derive(s => s.phase === "waiting" ? "HOST · DESTINATION" : "DESTINATION LOCKED")),
          element("select", { id: "lobby-map-select", "aria-label": "Destination", value: derive(s => {
            // Reassert the confirmed value after a rejected browser-edited choice.
            void s.error;
            return s.mapId;
          }), disabled: derive(s => s.phase !== "waiting" || s.connectionStatus !== "open"),
            on: { change: e => { if (e.target instanceof HTMLSelectElement && isMapId(e.target.value)) commands.setMap(e.target.value); } },
          }, MAP_IDS.map(id => element("option", { value: id }, MAP_LABELS[id]))),
        ), () => span({ class: "lobby-hud-label" }, "CHOSEN BY THE HOST")),
        context.when(derive(s => s.isHost), () => div({ class: "lobby-size-control", role: "group", "aria-label": "Map size" },
          span({ class: "lobby-hud-label" }, "MAP SIZE"),
          div({ class: "lobby-size-row" }, MAP_SIZES.map(size => button({ type: "button", class: "lobby-hud-button lobby-size-button",
            "aria-pressed": derive(s => s.mapSize === size), disabled: derive(s => s.phase !== "waiting" || s.connectionStatus !== "open"),
            onClick: () => commands.setMapSize(size) }, `${size}×${size}`))),
        ), () => span({ class: "lobby-hud-label lobby-size-readout" }, derive(s => `MAP ${s.mapSize} × ${s.mapSize}`))),
      ),
    ),
    div({ class: "lobby-chat-preview", hidden: derive(s => s.chatOpen), "aria-live": "polite", "aria-relevant": "additions" }, messageRows(context, true)),
    context.when(derive(s => s.chatOpen), chat => div({ class: "lobby-chat-overlay", role: "region", "aria-label": "Room chat" },
      div({ class: "lobby-chat-heading" }, span("CREW CHAT"), button({ type: "button", class: "lobby-hud-button", onClick: closeChat, "aria-label": "Close chat" }, "Esc · Close")),
      div({ class: "chat-stream-box", tabindex: 0, "aria-label": "Chat history" },
        messageRows(chat, false), chat.when(derive(s => s.chatMessages.length === 0), () => p({ class: "empty-chat-notice" }, "You're on the crew channel. Say hello.")), span({ id: "lobby-chat-latest" })),
      element("form", { class: "chat-input-row", on: { submit: e => { e.preventDefault(); sendChat(); } } },
        element("label", { class: "lobby-sr-only", htmlFor: "lobby-chat-input" }, "Message to your crew"),
        textInput({ id: "lobby-chat-input", class: "lobby-chat-input", type: "text", placeholder: "Message your crew…", dir: "auto", autoComplete: "off",
          value: derive(s => s.chatDraft), readOnly: derive(s => s.chatPending), "aria-describedby": "lobby-chat-feedback", onText: text => commands.setChatDraft(text.value),
          on: { compositionstart: () => { composing = true; }, compositionend: () => { composing = false; } },
          onKey: (key, event) => {
            if (key.type === "keydown" && key.key === "Enter") {
              if (composing || key.isComposing) { event.stopPropagation(); return; }
              event.preventDefault(); event.stopPropagation();
              if (!key.repeat && !key.isComposing && !key.altKey && !key.ctrlKey && !key.metaKey) sendChat();
            }
          },
        }),
        // Keep the focused submit button mounted/focusable while sending. The
        // synchronous pending guard prevents duplicates without native disabled
        // blurring the button inside the framework's render callback.
        button({ type: "submit", class: "btn-send-chat", "aria-disabled": derive(s => s.chatPending) }, derive(s => s.chatPending ? "Sending…" : "Send")),
      ),
      p({ id: "lobby-chat-feedback", role: "status" }, derive(s => s.chatFeedback ?? "Enter to send · Esc to return to the floor")),
    )),
    context.when(derive(s => s.error !== null || s.connectionStatus !== "open"), () => div({ class: "lobby-error", role: "alert" }, derive(s => s.error ?? "Connection lost. Leave the lobby to reconnect."))),
    element("footer", { class: "lobby-footer-hud" },
      div({ class: "lobby-key-hints" }, span(element("span", { class: "lobby-keycap" }, "WASD"), " / arrows · Move"),
        button({ type: "button", onClick: openChat, "aria-label": "Open chat", "aria-disabled": derive(s => s.connectionStatus !== "open" || (s.phase === "countdown" && s.countdownSeconds <= 3)) }, element("span", { class: "lobby-keycap" }, "T"), " Chat")),
      div({ class: "lobby-location", "aria-hidden": "true" }, span("LOS POLLOS HERMANOS"), element("small", "ALBUQUERQUE, NEW MEXICO")),
      div({ class: "lobby-footer-actions" },
        element("details", { class: "lobby-test-tools" }, element("summary", "Keyboard test"),
          div({ class: "lobby-test-popover" }, p(TESTING_DISCLAIMER), p(LOCAL_KEY_LINE), p(PARTNER_KEY_LINE),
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

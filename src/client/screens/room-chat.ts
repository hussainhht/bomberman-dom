import { button, div, element, input, p, span, type DeepReadonly, type Definitions, type KeyboardHandler, type ViewContext } from "Rel3c";
import { editable } from "../input/rel3c.js";
import { touchEnabled } from "../input/touch.js";
import { chatShortcut, displayKey, matchesChatKey, type PlayerSettings } from "../input/settings.js";
import type { ChatMessageSummary, ChatSubmission, ScreenId } from "../session/lifecycle.js";
import "./room-chat.css";

const PREVIEW_LIMIT = 3;
const PREVIEW_LIFETIME_MS = 7000;

export interface RoomChatState {
  settings: PlayerSettings;
  screen: ScreenId;
  roomId: string | null;
  connectionStatus: string;
  countdownSeconds: number;
  postMatch: { replayActive: boolean };
  chatMessages: readonly ChatMessageSummary[];
  chatPreviews: readonly ChatMessageSummary[];
  chatDraft: string;
  chatOpen: boolean;
  chatPending: boolean;
  chatFeedback: string | null;
}

export type RoomChatPatch = Partial<{ open: boolean; pending: boolean; feedback: string | null }>;

export interface RoomChatCommands {
  sendChat(text: string, complete: (result: ChatSubmission) => void): boolean;
  setChatDraft(draft: string): void;
  setChatUI(patch: RoomChatPatch): void;
  setChatPreviews(messages: ChatMessageSummary[]): void;
  resetInput(): void;
  focusChatTarget(target: "game" | "composer"): void;
  scrollChatHistory(): void;
}

function available(state: RoomChatState): boolean {
  return state.roomId !== null && state.connectionStatus === "open" && !state.postMatch.replayActive &&
    (state.screen === "waiting" || state.screen === "countdown" || state.screen === "arena" || state.screen === "results");
}

function canOpen(state: RoomChatState): boolean {
  return available(state) && (state.screen !== "countdown" || state.countdownSeconds > 3);
}

export function createRoomChat<S extends RoomChatState, D extends Definitions<S>>(
  context: ViewContext<S, D>, commands: RoomChatCommands,
  allowOpen: (state: DeepReadonly<S>) => boolean = () => true,
) {
  let live = true;
  let composing = false;
  let openingKey: string | null = null;
  let closing = false;
  let roomId = context.state.roomId;
  let showingResults = context.state.screen === "results";
  let lastId = context.state.chatMessages.at(-1)?.id;
  let previews: { message: ChatMessageSummary; expiresAt: number }[] = [];
  let previewTimer: ReturnType<typeof setTimeout> | undefined;

  const clearPreviews = () => {
    clearTimeout(previewTimer);
    previews = [];
  };
  const publishPreviews = () => {
    clearTimeout(previewTimer);
    const now = performance.now();
    previews = previews.filter(item => item.expiresAt > now);
    commands.setChatPreviews(previews.map(item => item.message));
    if (previews[0]) {
      previewTimer = setTimeout(() => {
        if (live && context.state.roomId === roomId && available(context.state)) publishPreviews();
      }, Math.ceil(previews[0].expiresAt - now));
    }
  };

  // The scheduled frame mounts the composer first. Native focus runs after the
  // render callback so its focus events enter Rel3c through the normal lane.
  const afterFrame = (effect: () => void) => context.schedule("frame", () => queueMicrotask(() => {
    if (live) effect();
  }));
  const focusComposer = () => afterFrame(() => {
    if (!available(context.state) || !context.state.chatOpen) return;
    commands.focusChatTarget("composer");
    commands.scrollChatHistory();
  });
  const closeChat = () => {
    if (closing) return;
    closing = true;
    const closingRoom = context.state.roomId;
    commands.resetInput();
    queueMicrotask(() => {
      closing = false;
      if (!live || !context.state.chatOpen || context.state.roomId !== closingRoom) return;
      // Move focus before Rel3c removes the focused input or close button.
      commands.focusChatTarget("game");
      composing = false;
      commands.setChatUI({ open: false });
    });
  };
  const openChat = () => {
    if (context.state.chatOpen || !canOpen(context.state) || !allowOpen(context.state)) return;
    commands.resetInput();
    commands.setChatUI({ open: true });
    focusComposer();
  };
  const sendChat = () => {
    const state = context.state;
    if (composing || !available(state) || !state.chatOpen || state.chatPending) return;
    const submittedRoom = state.roomId;
    commands.setChatUI({ pending: true, feedback: null });
    const sent = commands.sendChat(state.chatDraft, result => {
      if (!live || context.state.roomId !== submittedRoom || !context.state.chatPending) return;
      commands.setChatUI({ pending: false, feedback: result.ok ? null : result.message });
      if (result.ok) {
        commands.setChatDraft("");
        if (context.state.chatOpen) closeChat();
      } else if (context.state.chatOpen) focusComposer();
    });
    if (!sent && context.state.chatPending) {
      commands.setChatUI({ pending: false, feedback: "Message could not be sent. Try again when connected." });
    }
  };

  const handleKey = (...[key, event]: Parameters<KeyboardHandler>): boolean => {
    if (key.type === "reset") {
      composing = false;
      openingKey = null;
      return false;
    }
    const identity = key.code && key.code !== "Unidentified" ? key.code : key.key.toLowerCase();
    if (openingKey === identity) {
      if (key.type === "keydown" && key.repeat) { event.preventDefault(); return true; }
      openingKey = null;
    }
    const state = context.state;
    if (key.type === "keydown" && !key.repeat && !key.isComposing && !composing && !key.altKey && !key.ctrlKey && !key.metaKey) {
      if (state.chatOpen && key.key === "Escape") {
        event.preventDefault();
        closeChat();
        return true;
      }
      const activatingButton = key.key === " " && event.target instanceof Element && event.target.closest("button") !== null;
      if (!state.chatOpen && canOpen(state) && allowOpen(state) && !activatingButton && !editable(event.target) && matchesChatKey(key, state.settings)) {
        event.preventDefault();
        openingKey = identity;
        openChat();
        return true;
      }
    }
    // Leave ordinary text and browser shortcuts alone while gameplay is gated.
    return state.chatOpen;
  };

  const history = context.observe(state => ({ room: state.roomId, available: available(state), results: state.screen === "results", last: state.chatMessages.at(-1)?.id }), () => {
    queueMicrotask(() => {
      if (!live) return;
      const current = history.read();
      const previousId = lastId;
      lastId = current.last;
      if (current.room !== roomId || current.results !== showingResults || !current.available) {
        roomId = current.room;
        showingResults = current.results;
        clearPreviews();
        return;
      }
      if (previousId === current.last || current.last === undefined) return;
      const state = context.state;
      if (state.chatOpen) {
        afterFrame(() => { if (context.state.chatOpen) commands.scrollChatHistory(); });
      }
      const from = previousId === undefined ? 0 : state.chatMessages.findIndex(message => message.id === previousId) + 1;
      const incoming = state.chatMessages.slice(from);
      if (!incoming.length) return;
      const expiresAt = performance.now() + PREVIEW_LIFETIME_MS;
      previews = [...previews, ...incoming.slice(-PREVIEW_LIMIT).map(message => ({ message, expiresAt }))].slice(-PREVIEW_LIMIT);
      publishPreviews();
    });
  });

  context.onDispose(() => {
    live = false;
    clearPreviews();
    commands.resetInput();
  });
  afterFrame(() => { if (available(context.state) && !context.state.chatOpen) commands.focusChatTarget("game"); });

  const rows = (owner: ViewContext<S, D>, preview: boolean) => owner.keyed(
    owner.derive(state => preview ? state.chatPreviews : state.chatMessages), message => message.id,
    row => div({ class: "room-chat-message", "data-msg-id": row.key },
      span({ class: "room-chat-sender", dir: "auto" }, row.derive(() => `${row.value.senderNickname}: `)),
      span({ class: "room-chat-text", dir: "auto" }, row.item.text),
    ),
  );

  return {
    handleKey,
    openChat,
    trigger: context.when(context.derive(state => available(state) && allowOpen(state)), trigger =>
      button({ type: "button", class: "room-chat-toggle", onClick: openChat, "aria-label": "Open chat",
        "aria-keyshortcuts": trigger.derive(state => chatShortcut(state.settings)),
        "aria-expanded": trigger.bind.chatOpen, "aria-disabled": trigger.derive(state => !canOpen(state) || state.chatOpen) },
      span({ class: "lobby-keycap" }, trigger.derive(state => displayKey(state.settings.bindings.chat[0]!))), " Chat")),
    overlay: context.when(context.derive(available), online => [
      // Keep the preview rows mounted so their fade continues under the composer.
      online.when(online.derive(state => state.settings.display.chatHud), hud =>
        div({ class: "room-chat-preview", "aria-hidden": hud.bind.chatOpen, "aria-live": "polite", "aria-relevant": "additions" }, rows(hud, true))),
      online.when(online.bind.chatOpen, chat => div({ class: "room-chat-overlay", role: "region", "aria-label": "Room chat" },
        div({ class: "room-chat-heading" }, span("CREW CHAT"),
          button({ type: "button", class: "room-chat-close", onClick: closeChat, "aria-label": "Close chat" }, touchEnabled ? "Close" : "Esc · Close")),
        div({ id: "room-chat-history", class: "room-chat-history", tabindex: 0, role: "log", "aria-label": "Chat history", "aria-relevant": "additions" },
          rows(chat, false),
          chat.when(chat.derive(state => state.chatMessages.length === 0), () => p({ class: "room-chat-empty" }, "You're on the crew channel. Say hello."))),
        element("form", { class: "room-chat-form", on: { submit: event => { event.preventDefault(); sendChat(); } } },
          element("label", { class: "room-chat-label", htmlFor: "room-chat-input" }, "Message to your crew"),
          input({ id: "room-chat-input", class: "room-chat-input", dir: "auto", type: "text", autoComplete: "off",
            placeholder: "Message your crew…", value: chat.bind.chatDraft, readOnly: chat.bind.chatPending, "aria-describedby": "room-chat-feedback",
            onText: text => commands.setChatDraft(text.value), on: {
              compositionstart: () => { composing = true; },
              compositionend: () => { composing = false; },
              blur: () => { composing = false; },
            },
            onKey: (key, event) => {
              if (key.type !== "keydown" || key.key !== "Enter") return;
              event.stopPropagation();
              if (composing || key.isComposing) return;
              event.preventDefault();
              if (!key.repeat && !key.altKey && !key.ctrlKey && !key.metaKey) sendChat();
            },
          }),
          button({ type: "submit", class: "room-chat-send", "aria-disabled": chat.bind.chatPending },
            chat.derive(state => state.chatPending ? "Sending…" : "Send")),
        ),
        p({ id: "room-chat-feedback", role: "status" }, chat.derive(state => state.chatFeedback ?? (touchEnabled ? "" : "Enter to send · Esc to close"))),
      )),
    ]),
  };
}

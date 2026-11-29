import { button, element, form, input, label, p, type ViewContext } from "Rel3c";
import { MAP_IDS, MAP_LABELS, MAP_SIZES, ROOM_VISIBILITIES } from "../../shared/constants.js";
import { validateNickname } from "../../shared/nickname.js";
import { departurePresentation } from "./lobby-scene.js";
import type { ClientAppState } from "../state.js";
import type { EntryCommands } from "./entry.js";
import type { LobbyCommands } from "./lobby.js";

type Context = ViewContext<ClientAppState, any>;

function shell(context: Context, content: ReturnType<typeof element>, entryFeedback = () => "") {
  return element("div", { class: "game-viewport" },
    element("div", { class: "game-frame" },
      element("main", { class: "nickname-screen" },
        element("header", { class: "app-header" },
          element("div", { class: "brand" },
            element("span", { class: "brand-element", "aria-hidden": true }, element("small", "56"), "Ba"),
            element("div", element("h1", "Bombing Bad"), p("A dangerous little multiplayer game.")),
          ),
          element("div", { class: "header-meta" },
            element("span", { class: "player-limit" }, "2–4 players"),
            element("span", { class: "build-badge" }, "Dev build"),
          ),
        ),
        content,
        element("footer", { class: "app-footer" },
          p({ id: "nickname-feedback", role: "status", "aria-live": "polite" }, context.derive(s => s.error ?? entryFeedback())),
          element("span", { class: "footer-note" }, "BOMBING BAD · CONNECTED LOBBY"),
        ),
      ),
    ),
  );
}

export function createClassicEntryScreen(context: Context, commands: EntryCommands) {
  const nickname = context.computed(state => validateNickname(state.nickname));
  const validCode = (code: string) => /^[ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/.test(code.trim().toUpperCase());
  const canJoin = () => context.state.connectionStatus === "open" && nickname.value.ok;
  return shell(context, element("div", { class: "entry-layout" },
    element("section", { class: "entry-hero", "aria-label": "Welcome to Bombing Bad" },
      element("img", { class: "entry-art", src: "/assets/lobby/los_pollos_sample.png", alt: "Los Pollos Hermanos in the New Mexico desert", draggable: false }),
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
      form({ class: "nickname-form join-form", on: { submit: event => { event.preventDefault(); if (canJoin()) commands.joinQuickPlay(context.state.nickname); } } },
        label({ for: "nickname" }, "What is your nickname?"),
        input({ id: "nickname", name: "nickname", type: "text", autocomplete: "nickname", placeholder: "e.g. Heisenberg", dir: "auto",
          value: context.derive(s => s.nickname), onText: value => commands.setNickname(value.value) }),
        p({ class: "field-help" }, "Your name is visible to everyone in the room."),
        button({ type: "submit", class: "primary-button", disabled: context.derive(() => !canJoin()) }, "Quick play"),
        button({ type: "button", class: "secondary-button", disabled: context.derive(() => !canJoin()),
          onClick: () => { if (canJoin()) commands.createLobby(context.state.nickname); } }, "Create lobby"),
      ),
      element("div", { class: "entry-divider" }, element("span", "Have an invite?")),
      form({ class: "nickname-form code-form", on: { submit: event => {
        event.preventDefault(); if (canJoin() && validCode(context.state.roomCodeInput)) commands.joinByCode(context.state.nickname, context.state.roomCodeInput);
      } } },
        label({ for: "room-code" }, "Six-letter room code"),
        input({ id: "room-code", name: "code", type: "text", maxlength: 6, autocomplete: "off", placeholder: "ABCDEF", dir: "ltr",
          value: context.derive(s => s.roomCodeInput), onText: value => commands.setRoomCode(value.value.toUpperCase()) }),
        button({ type: "submit", class: "secondary-button", disabled: context.derive(s => !canJoin() || !validCode(s.roomCodeInput)) }, "Join by code"),
      ),
      element("div", { class: "connection-options" },
        p(context.derive(s => s.connectionStatus === "open" ? "Connected to server."
          : s.connectionStatus === "closed" ? "Disconnected from server." : "Connecting to server…")),
        context.when(context.derive(s => s.connectionStatus === "closed"), () =>
          button({ type: "button", class: "secondary-button", onClick: commands.connect }, "Connect")),
      ),
    ),
  ), () => {
    const validation = nickname.value;
    return context.state.nickname && !validation.ok ? validation.message : "";
  });
}

export function createClassicLobbyScreen(context: Context, commands: LobbyCommands) {
  const { derive } = context;
  const presentation = () => departurePresentation({ phase: context.state.phase, deadlineMs: context.state.lobbyDeadlineMs }, context.state.sceneTimeMs);
  const copyCode = () => {
    const code = context.state.roomCode;
    if (code) void navigator.clipboard?.writeText(code).catch(() => {});
  };
  const sendChat = () => {
    const text = context.state.chatDraft.trim();
    if (text && commands.sendChat(text)) commands.setChatDraft("");
  };
  return shell(context, element("section", { class: "waiting-lobby", "aria-label": "Waiting lobby", tabindex: -1 },
    element("div", { class: "lobby-toolbar" },
      element("div", { class: "lobby-heading" },
        p({ class: "eyebrow" }, "THE GATHERING POINT"),
        element("h2", "Waiting for players"),
      ),
      element("div", { class: "lobby-code-panel" },
        p({ id: "lobby-code-label" }, "Room code"),
        element("strong", { id: "lobby-code" }, derive(s => s.roomCode ?? "------")),
        button({ id: "lobby-copy", type: "button", onClick: copyCode }, "Copy code"),
      ),
    ),
    element("div", { class: "lobby-stage" },
      element("section", { class: "lobby-scene-panel", "aria-label": "Los Pollos Hermanos lobby" },
        element("div", { class: "scene-heading" }, element("h3", "Los Pollos Hermanos"), element("span", { class: "scene-sample-label" }, "Art & character preview")),
        element("div", { id: "lobby-scene", class: "lobby-scene", tabindex: 0, role: "group", "aria-label": "Lobby walking area",
          "data-stage": derive(() => presentation().stage), ...commands.input },
          element("img", { class: "lobby-environment", src: "/assets/lobby/los_pollos_sample.png", alt: "", draggable: false }),
          element("div", { class: "lobby-rv", style: { transform: derive(() => `translateX(${presentation().vehicle * 230}%)`) } },
            element("img", { src: "/assets/lobby/cooking_rv_sample.png", alt: "Cooking RV art sample", draggable: false }),
            element("div", { class: "lobby-rv-door", "aria-hidden": true }),
          ),
          context.keyed(context.bind.lobbyAvatars, avatar => avatar.id, row => element("div", { class: "lobby-avatar", "data-player-id": row.key,
            style: { left: row.derive(() => `${20 + row.value.x / 12 * 58 + (82 - (20 + row.value.x / 12 * 58)) * presentation().boarding}%`),
              top: row.derive(() => `${42 + row.value.y / 8 * 38 + (65 - (42 + row.value.y / 8 * 38)) * presentation().boarding}%`),
              opacity: row.derive(() => row.value.boarded ? 0 : 1) } },
            element("span", { class: "lobby-avatar-token", "aria-hidden": true }, row.derive(() => row.value.nickname.slice(0, 1))),
            element("span", { class: "lobby-avatar-name", dir: "auto" }, row.derive(() => row.value.nickname)),
          )),
        ),
        p({ class: "scene-status", role: "status" }, derive(() => presentation().stage === "gathering" ? "Click the gathering area, then use WASD or arrows to walk."
          : presentation().stage === "boarding" ? "All aboard the RV." : "RV departing. Waiting for the server to start the match.")),
      ),
    ),
    element("section", { class: "lobby-sidebar", "aria-label": "Players, settings and chat" },
      element("section", { class: "crew-panel", "aria-label": "Players in this lobby" },
        element("div", { class: "panel-heading" },
          p({ id: "lobby-count" }, derive(s => `Players ${s.players.length} / 4`)),
          p({ id: "lobby-visibility" }, derive(s => s.visibility === "private" ? "Private lobby" : "Public lobby")),
          p({ id: "lobby-map-size" }, derive(s => `Map ${s.mapSize} × ${s.mapSize}`)),
        ),
        element("ul", { id: "lobby-players" },
          context.keyed(context.bind.players, player => player.id, row => element("li", { class: "lobby-player" },
            element("span", { class: "crew-avatar", "aria-hidden": true }, row.derive(() => row.value.nickname.slice(0, 1))),
            element("span", { class: "lobby-nickname", dir: "auto" }, row.derive(() => row.value.nickname)),
            row.when(row.derive(() => row.value.isHost), () => element("span", { class: "host-badge" }, "Host")),
          )),
          context.keyed(derive(s => Array.from({ length: 4 - s.players.length }, (_, index) => s.players.length + index)), seat => seat,
            () => element("li", { class: "lobby-open-seat" }, element("span", { class: "open-seat-icon", "aria-hidden": true }, "+"), "Open spot")),
        ),
      ),
      element("div", { class: "lobby-options" },
        element("div", { class: "lobby-option-group sizes", role: "group", "aria-labelledby": "lobby-map-size-label" },
          element("h3", { id: "lobby-map-size-label" }, "Map"),
          ...MAP_SIZES.map(size => button({ id: `lobby-map-size-${size}`, type: "button", "aria-pressed": derive(s => s.mapSize === size),
            disabled: derive(s => !s.isHost || s.phase !== "waiting"), onClick: () => commands.setMapSize(size) }, `${size}×${size}`)),
        ),
        element("div", { class: "lobby-option-group", role: "group", "aria-labelledby": "lobby-destination-label" },
          element("h3", { id: "lobby-destination-label" }, "Destination"),
          ...MAP_IDS.map(mapId => button({ id: `lobby-map-${mapId}`, type: "button", "aria-pressed": derive(s => s.mapId === mapId),
            disabled: derive(s => !s.isHost || s.phase !== "waiting"), onClick: () => commands.setMap(mapId) }, MAP_LABELS[mapId])),
        ),
        element("div", { class: "lobby-option-group", role: "group", "aria-labelledby": "lobby-room-label" },
          element("h3", { id: "lobby-room-label" }, "Room"),
          ...ROOM_VISIBILITIES.map(visibility => button({ id: `lobby-room-${visibility}`, type: "button", "aria-pressed": derive(s => s.visibility === visibility),
            disabled: derive(s => !s.isHost), onClick: () => commands.setVisibility(visibility) }, visibility === "public" ? "Public" : "Private")),
        ),
        p({ id: "lobby-options-help" }, derive(s => s.isHost ? s.phase === "waiting" ? "You are the Host. Choose the map size, destination, and room visibility."
          : "Map size and destination are locked. You can still change room visibility." : "Only the Host can change lobby options.")),
      ),
      element("section", { class: "room-chat", "aria-label": "Room chat" },
        element("h3", "Room chat"),
        element("ol", { id: "chat-messages", role: "log", "aria-live": "polite" },
          context.when(derive(s => s.chatMessages.length === 0), () => element("li", { class: "chat-empty" }, "Say hello to the crew.")),
          context.keyed(context.bind.chatMessages, message => message.id, row => element("li", { class: "chat-message" },
            element("strong", { class: "chat-nickname", dir: "auto" }, row.derive(() => row.value.senderNickname)), ": ",
            element("span", { class: "chat-text", dir: "auto" }, row.derive(() => row.value.text)),
          )),
        ),
        form({ id: "chat-form", on: { submit: event => { event.preventDefault(); sendChat(); } } },
          label({ for: "chat-input" }, "Message"),
          input({ id: "chat-input", type: "text", autocomplete: "off", placeholder: "Message your crew…", dir: "auto",
            value: derive(s => s.chatDraft), onText: value => commands.setChatDraft(value.value) }),
          button({ id: "chat-send", type: "submit", disabled: derive(s => !s.chatDraft.trim()) }, "Send"),
        ),
      ),
    ),
    element("footer", { class: "lobby-footer" },
      p({ id: "lobby-phase" }, derive(s => s.phase === "countdown" ? `Game starts in ${s.countdownSeconds}`
        : s.players.length < 2 ? "Waiting for another player." : "Waiting for more players.")),
      button({ type: "button", class: "classic-partner-button", disabled: derive(s => s.keyboardPartner.status !== "off" && s.keyboardPartner.status !== "failed"),
        onClick: commands.addKeyboardPartner }, derive(s => s.keyboardPartner.status === "joined" || s.keyboardPartner.status === "in_match"
          ? "Arrow-key player connected" : s.keyboardPartner.status === "connecting" ? "Connecting player…" : "Add second player on this keyboard")),
      button({ type: "button", class: "leave-button", onClick: commands.leaveRoom }, "Leave lobby"),
    ),
  ));
}

import {
  button,
  div,
  element,
  input as textInput,
  label,
  li,
  p,
  span,
  ul,
  type DeepReadonly,
  type ViewContext,
} from "Rel3c";
import { GAME_MODE_LABELS, type GameMode } from "../../shared/game-mode.js";
import { validateNickname } from "../../shared/nickname.js";
import type { RoomListing } from "../../shared/protocol/rooms.js";
import { assetRoot } from "../local/mode.js";
import "./room-browser.css";

export interface RoomBrowserState {
  nickname: string;
  rooms: RoomListing[];
  roomSearch: string;
  askingRoomId: string | null;
  connectionStatus: string;
}

export interface RoomBrowserCommands {
  joinRoom(nickname: string, roomId: string): void;
  cancelJoin(): void;
  setRoomSearch(text: string): void;
}

export type RoomRowAction = "asking" | "playing" | "full" | "join" | "ask";

const SEAT_INDICES = [0, 1, 2, 3] as const;

const modeEmblem = (mode: GameMode) => `${assetRoot}modes/emblem-${mode}.svg`;

function modeBadgeText(mode: GameMode | null): string {
  if (mode === "bad_blood") return `${GAME_MODE_LABELS.bad_blood} · Abilities`;
  if (mode === "classic") return `${GAME_MODE_LABELS.classic} · No abilities`;
  return "Choosing mode";
}

function modeMatches(gameMode: GameMode | null, query: string): boolean {
  if (gameMode === "bad_blood") {
    return (
      GAME_MODE_LABELS.bad_blood.toLowerCase().includes(query) ||
      "bad_blood".includes(query) ||
      "abilities".includes(query) ||
      "ability".includes(query) ||
      "bad blood · abilities".includes(query) ||
      "bad blood abilities".includes(query)
    );
  }
  if (gameMode === "classic") {
    if (GAME_MODE_LABELS.classic.toLowerCase().includes(query)) return true;
    if (/^no\b/.test(query)) return "no abilities".includes(query) || "no ability".includes(query);
    if (/^classic\b/.test(query)) {
      return "classic · no abilities".includes(query) || "classic no abilities".includes(query);
    }
    return false;
  }
  return "choosing mode".includes(query);
}

/** Bots yield seats to people, so only `people` determines whether a lobby is full. */
function isRoomJoinable(room: Pick<RoomListing, "phase" | "people" | "maxPlayers">): boolean {
  return room.phase !== "playing" && room.people < room.maxPlayers;
}

function roomOrderRank(room: Pick<RoomListing, "phase" | "people" | "maxPlayers" | "visibility">): number {
  if (!isRoomJoinable(room)) return 2;
  return room.visibility === "public" ? 0 : 1;
}

export function roomRowAction(
  room: Pick<RoomListing, "roomId" | "visibility" | "people" | "maxPlayers" | "phase">,
  askingRoomId: string | null,
): RoomRowAction {
  if (askingRoomId === room.roomId) return "asking";
  if (room.phase === "playing") return "playing";
  if (room.people >= room.maxPlayers) return "full";
  return room.visibility === "private" ? "ask" : "join";
}

/**
 * Filters rooms live by host name or mode name (case-insensitive, trimmed),
 * then stably orders joinable public, joinable private, and in-match/full lobbies.
 */
export function visibleRooms(rooms: readonly RoomListing[], search: string): RoomListing[] {
  const query = search.trim().toLowerCase();
  const matching = query
    ? rooms.filter(room => room.hostNickname.toLowerCase().includes(query) || modeMatches(room.gameMode, query))
    : [...rooms];
  return matching.sort((a, b) => roomOrderRank(a) - roomOrderRank(b));
}

function formatRoomCount(total: number, shown: number, search: string): string {
  if (total === 0) return "0 lobbies";
  const noun = total === 1 ? "lobby" : "lobbies";
  if (search.trim()) return `${shown} of ${total} ${noun}`;
  return `${total} ${noun}`;
}

function seatPipClass(room: DeepReadonly<RoomListing>, index: number): string {
  if (index >= room.maxPlayers) return "room-pip is-hidden";
  if (index < room.people) return "room-pip is-person";
  if (index < room.people + room.bots) return "room-pip is-bot";
  return "room-pip is-open";
}

function seatSummary(room: DeepReadonly<RoomListing>): string {
  const occupied = Math.min(room.maxPlayers, room.people + room.bots);
  if (room.bots > 0) {
    const peopleLabel = room.people === 1 ? "player" : "players";
    const botsLabel = room.bots === 1 ? "bot" : "bots";
    return `${occupied} of ${room.maxPlayers} seats (${room.people} ${peopleLabel}, ${room.bots} ${botsLabel})`;
  }
  return `${occupied} of ${room.maxPlayers} players`;
}

export function createRoomBrowser<S extends RoomBrowserState>(
  context: ViewContext<S, any>,
  commands: RoomBrowserCommands,
) {
  const { derive } = context;
  const nickname = context.computed(state => validateNickname(state.nickname));
  const filtered = context.computed(state => visibleRooms(state.rooms as readonly RoomListing[], state.roomSearch));
  const visibleList = derive(() => filtered.value);
  const ready = (state: Pick<RoomBrowserState, "connectionStatus">) =>
    state.connectionStatus === "open" && nickname.value.ok;

  return element("section", { class: "room-browser", "aria-labelledby": "room-browser-heading" },
    div({ class: "room-browser-header" },
      element("h2", { id: "room-browser-heading", class: "room-browser-heading" }, "Open lobbies"),
      p({ class: "room-browser-count", "aria-live": "polite" },
        derive(s => formatRoomCount(s.rooms.length, filtered.value.length, s.roomSearch))),
    ),

    div({ class: "room-browser-search" },
      label({ htmlFor: "room-search-input", class: "room-browser-sr-only" }, "Search open lobbies by host or mode"),
      span({ class: "room-search-icon", "aria-hidden": "true" }),
      textInput({
        id: "room-search-input",
        class: "room-search-input",
        type: "search",
        placeholder: "Search host or mode",
        autocomplete: "off",
        dir: "auto",
        value: derive(s => s.roomSearch),
        on: {
          input: (e: any) => commands.setRoomSearch(e.target?.value ?? ""),
        },
      }),
      context.when(derive(s => s.roomSearch.length > 0), () =>
        button({
          type: "button",
          class: "room-search-clear",
          "aria-label": "Clear lobby search",
          onClick: () => commands.setRoomSearch(""),
        }, "Clear")),
    ),

    context.when(derive(s => !nickname.value.ok || s.connectionStatus !== "open"), () =>
      p({ class: "room-browser-notice", role: "note" }, derive(s => {
        if (!nickname.value.ok) {
          return s.nickname.trim()
            ? "Enter a valid nickname first to join a lobby."
            : "Enter a nickname first to join a lobby.";
        }
        return s.connectionStatus === "closed"
          ? "Connect to the server to join a lobby."
          : "Connecting to server…";
      }))),

    div({ class: "room-browser-body" },
      context.when(derive(() => filtered.value.length > 0), () =>
        ul({ class: "room-browser-list" },
          context.keyed(visibleList, room => room.roomId, row =>
            li({
              class: row.derive(s => {
                const action = roomRowAction(row.value, s.askingRoomId);
                return `room-row${action === "asking" ? " is-asking" : ""}${action === "playing" || action === "full" ? " is-closed" : ""}`;
              }),
            },
              div({ class: "room-row-top" },
                div({ class: "room-row-identity" },
                  span({
                    class: "room-row-host",
                    dir: "auto",
                    title: row.derive(() => row.value.hostNickname),
                  }, row.derive(() => row.value.hostNickname)),
                  row.when(row.derive(() => row.value.phase === "countdown"), () =>
                    span({ class: "room-starting-hint" },
                      span({ class: "room-starting-dot", "aria-hidden": "true" }),
                      "Starting",
                    )),
                ),
                span({
                  class: row.derive(() => `room-visibility is-${row.value.visibility}`),
                },
                  span({ class: "room-visibility-icon", "aria-hidden": "true" }),
                  span({ class: "room-visibility-label" },
                    row.derive(() => row.value.visibility === "private" ? "Private" : "Public")),
                ),
              ),

              div({ class: "room-row-bottom" },
                span({
                  class: row.derive(() => `room-mode-badge is-${row.value.gameMode ?? "pending"}`),
                },
                  row.when(row.derive(() => row.value.gameMode !== null), () =>
                    element("img", {
                      class: "room-mode-emblem",
                      src: row.derive(() => modeEmblem(row.value.gameMode ?? "classic")),
                      alt: "",
                      width: 18,
                      height: 18,
                      draggable: false,
                    }),
                    () => span({ class: "room-mode-pending-mark", "aria-hidden": "true" }),
                  ),
                  span({ class: "room-mode-label" }, row.derive(() => modeBadgeText(row.value.gameMode))),
                ),

                div({ class: "room-row-meta" },
                  span({
                    class: "room-seats",
                    title: row.derive(() => seatSummary(row.value)),
                    "aria-label": row.derive(() => seatSummary(row.value)),
                  },
                    span({ class: "room-seats-pips", "aria-hidden": "true" },
                      SEAT_INDICES.map(index =>
                        span({ class: row.derive(() => seatPipClass(row.value, index)) }))),
                    span({ class: "room-seats-text", "aria-hidden": "true" },
                      row.derive(() => `${Math.min(row.value.maxPlayers, row.value.people + row.value.bots)} / ${row.value.maxPlayers}`)),
                  ),

                  row.when(row.derive(s => roomRowAction(row.value, s.askingRoomId) === "join" || roomRowAction(row.value, s.askingRoomId) === "ask"), () =>
                    button({
                      type: "button",
                      class: row.derive(() => `room-action-btn ${row.value.visibility === "private" ? "is-ask" : "is-join"}`),
                      disabled: row.derive(s => !ready(s) || s.askingRoomId !== null),
                      onClick: () => {
                        if (!ready(context.state) || context.state.askingRoomId !== null) return;
                        commands.joinRoom(context.state.nickname, row.value.roomId);
                      },
                    }, row.derive(() => row.value.visibility === "private" ? "Ask to join" : "Join")),
                    () => row.when(row.derive(s => roomRowAction(row.value, s.askingRoomId) === "playing" || roomRowAction(row.value, s.askingRoomId) === "full"), () =>
                      span({
                        class: row.derive(s => `room-status-tag is-${roomRowAction(row.value, s.askingRoomId)}`),
                      }, row.derive(() => row.value.phase === "playing" ? "In match" : "Full"))),
                  ),
                ),
              ),

              row.when(row.derive(s => s.askingRoomId === row.value.roomId), () =>
                div({ class: "room-asking-bar" },
                  span({ class: "room-asking-text" },
                    span({ class: "room-asking-dot", "aria-hidden": "true" }),
                    "Waiting for the host…",
                  ),
                  button({
                    type: "button",
                    class: "room-cancel-btn",
                    disabled: row.derive(s => s.connectionStatus !== "open"),
                    onClick: () => commands.cancelJoin(),
                  }, "Cancel"),
                )),
            )),
        ),
        () => div({ class: "room-browser-empty" },
          p({ class: "room-browser-empty-title" },
            derive(s => s.rooms.length === 0
              ? "No open lobbies yet. Create one and it shows up here."
              : "No lobbies match your search.")),
          context.when(derive(s => s.rooms.length > 0 && s.roomSearch.trim().length > 0), () =>
            button({
              type: "button",
              class: "room-browser-reset",
              onClick: () => commands.setRoomSearch(""),
            }, "Clear search")),
        ),
      ),
    ),
  );
}

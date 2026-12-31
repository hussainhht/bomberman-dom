import { MAX_PLAYERS } from "../shared/constants.js";
import { createRoomList, type RoomListing } from "../shared/protocol/rooms.js";
import { isOpen } from "./realtime/replies.js";
import { hostOf, type ConnectedClient, type ServerRoom } from "./room.js";

const MAX_LISTED_ROOMS = 50;
const ROOM_LIST_DELAY_MS = 200;

function listing(room: ServerRoom): RoomListing[] {
  const { id, visibility, gameMode, phase, players, bots } = room;
  const host = hostOf(room);
  if (phase === "results" || !host) return [];
  return [{ roomId: id, hostNickname: host.nickname, visibility, gameMode, people: players.length, bots: bots.length, maxPlayers: MAX_PLAYERS, phase }];
}

/** The list of open rooms, for people on the start screen. */
export function createRoomListPublisher({ rooms, clients }: {
  rooms(): Iterable<ServerRoom>;
  clients(): Iterable<ConnectedClient>;
}) {
  /** What each watcher saw last, so nobody gets the same list twice. */
  const seen = new WeakMap<ConnectedClient, string>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const listText = () => JSON.stringify(createRoomList([...rooms()].flatMap(listing).slice(0, MAX_LISTED_ROOMS)));
  function show(client: ConnectedClient, text: string): void {
    if (text === seen.get(client) || !isOpen(client.socket)) return;
    seen.set(client, text);
    client.socket.send(text);
  }

  return {
    watch(client: ConnectedClient): void {
      if (!seen.has(client)) seen.set(client, "");
      show(client, listText());
    },
    /** Watchers without a room get one update for a burst of changes. */
    changed(): void {
      if (timer) return;
      timer = setTimeout(() => {
        timer = undefined;
        const watchers = [...clients()].filter(client => seen.has(client) && !client.roomId);
        if (!watchers.length) return;
        const text = listText();
        for (const client of watchers) show(client, text);
      }, ROOM_LIST_DELAY_MS);
      timer.unref();
    },
    dispose: () => clearTimeout(timer),
  };
}

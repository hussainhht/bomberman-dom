import { isRoomCode } from "../../shared/room-code.js";
import type { ScreenId } from "./lifecycle.js";

/** What this tab needs to sit down again after a refresh. */
export interface Seat {
  token: string;
  roomCode: string | null;
}

export interface SeatStore {
  load(): Seat | null;
  save(seat: Seat): void;
  clear(): void;
}

type TabStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const SEAT_KEY = "bombing-bad:seat";

/** Session storage lives as long as the tab, so two tabs never share one seat by accident. */
export function createSeatStore(storage?: TabStorage): SeatStore {
  const use = <T>(read: (store: TabStorage) => T, fallback: T): T => {
    try { return read(storage ?? window.sessionStorage); } catch { return fallback; }
  };
  return {
    load: () => use(store => {
      const saved: unknown = JSON.parse(store.getItem(SEAT_KEY) ?? "null");
      if (typeof saved !== "object" || saved === null || !("token" in saved) || typeof saved.token !== "string") return null;
      return { token: saved.token, roomCode: "roomCode" in saved && isRoomCode(saved.roomCode) ? saved.roomCode : null };
    }, null),
    save: seat => use(store => store.setItem(SEAT_KEY, JSON.stringify(seat)), undefined),
    clear: () => use(store => store.removeItem(SEAT_KEY), undefined),
  };
}

const PLACES: Record<ScreenId, string | null> = {
  entry: null, waiting: "lobby", countdown: "lobby", arena: "match", results: "results", replay: "results",
};

/** The address that names what the player is looking at. */
export function screenPath(state: { screen: ScreenId; roomCode: string | null; solo: boolean }): string {
  const place = PLACES[state.screen];
  if (place === null) return "/";
  if (state.solo) return "/solo";
  return state.roomCode ? `/${place}/${state.roomCode}` : "/";
}

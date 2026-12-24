import { DEFAULT_CHARACTER_ID, isCharacterId, type CharacterId } from "../shared/constants.js";
import { isRoomCode } from "../shared/room-code.js";

const NICKNAME_KEY = "bombing-bad:nickname";
const CHARACTER_KEY = "bombing-bad:character";

/** Room code carried by an invite link or by the address of a lobby or match, or an empty string. */
export function invitedRoomCode(search: string, pathname = "/"): string {
  const asked = new URLSearchParams(search).get("room") ?? /^\/(?:lobby|match|results)\/([a-z]{6})\/?$/i.exec(pathname)?.[1];
  const code = asked?.trim().toUpperCase() ?? "";
  return isRoomCode(code) ? code : "";
}

/** Links opened on the server's own computer need the address other people can reach. */
export function inviteLink(pageOrigin: string, sharedOrigin: string | null, code: string): string {
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(new URL(pageOrigin).hostname);
  return `${local && sharedOrigin ? sharedOrigin : pageOrigin}/?room=${code}`;
}

export async function fetchSharedOrigin(): Promise<string | null> {
  try {
    const response = await fetch("/share-origin");
    const body: unknown = response.ok ? await response.json() : null;
    return typeof body === "object" && body !== null && "origin" in body && typeof body.origin === "string" ? body.origin : null;
  } catch {
    return null; // The development server has no such route.
  }
}

export function loadNickname(storage?: Pick<Storage, "getItem">): string {
  try { return (storage ?? window.localStorage).getItem(NICKNAME_KEY)?.slice(0, 32) ?? ""; } catch { return ""; }
}

export function saveNickname(nickname: string, storage?: Pick<Storage, "setItem">): void {
  try { (storage ?? window.localStorage).setItem(NICKNAME_KEY, nickname); } catch { /* The name still works for this visit. */ }
}

export function loadCharacter(storage?: Pick<Storage, "getItem">): CharacterId {
  try {
    const saved = (storage ?? window.localStorage).getItem(CHARACTER_KEY);
    return isCharacterId(saved) ? saved : DEFAULT_CHARACTER_ID;
  } catch {
    return DEFAULT_CHARACTER_ID;
  }
}

export function saveCharacter(characterId: CharacterId, storage?: Pick<Storage, "setItem">): void {
  try { (storage ?? window.localStorage).setItem(CHARACTER_KEY, characterId); } catch { /* Choice still works for this visit. */ }
}

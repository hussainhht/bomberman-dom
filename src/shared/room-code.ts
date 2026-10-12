export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";

export function isRoomCode(value: unknown): value is string {
  return typeof value === "string" && /^[A-HJ-NP-Z]{6}(?![\s\S])/.test(value);
}

export function normalizeRoomCode(draft: string): string {
  return draft.trim().replace(/[a-z]/g, (letter) => letter.toUpperCase());
}

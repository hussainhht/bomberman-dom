import { utf8Bytes, visibleCharacters } from "./text.js";

export const CHAT_HISTORY_LIMIT = 100;
export type ChatTextCode =
  | "CHAT_EMPTY"
  | "CHAT_TOO_LONG"
  | "CHAT_TOO_MANY_BYTES"
  | "CHAT_INVALID_TEXT";
export const CHAT_TEXT_FEEDBACK: Record<ChatTextCode, string> = {
  CHAT_EMPTY: "Enter a message before sending.",
  CHAT_TOO_LONG: "Use at most 200 visible characters.",
  CHAT_TOO_MANY_BYTES: "Use at most 800 UTF-8 bytes. Shorten the message or combining sequences.",
  CHAT_INVALID_TEXT: "Chat cannot contain controls, direction overrides, or invalid Unicode.",
};
export type ChatTextResult =
  | { ok: true; text: string }
  | { ok: false; code: ChatTextCode };

export function validateChatText(draft: string): ChatTextResult {
  // Reject invalid Unicode before NFC; permit line breaks/tabs and joining marks.
  const spaced = draft.replace(/[\t\n\v\f\r\u0085\u2028\u2029]/gu, " ");
  if (/[\p{Cc}\p{Cf}\p{Cs}]/u.test(spaced.replace(/[\u200C\u200D]/gu, "")))
    return { ok: false, code: "CHAT_INVALID_TEXT" };
  const text = spaced.normalize("NFC").replace(/\s+/gu, " ").trim();
  if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(text))
    return { ok: false, code: "CHAT_EMPTY" };
  if (visibleCharacters(text) > 200)
    return { ok: false, code: "CHAT_TOO_LONG" };
  if (utf8Bytes(text) > 800)
    return { ok: false, code: "CHAT_TOO_MANY_BYTES" };
  return { ok: true, text };
}

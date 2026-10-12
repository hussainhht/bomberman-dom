const graphemes = new Intl.Segmenter("und", { granularity: "grapheme" });
const encoder = new TextEncoder();

export type NicknameResult =
  | { ok: true; nickname: string }
  | { ok: false; message: string };

// Reject forbidden input before normalization can hide it. Zs covers allowed
// horizontal Unicode spaces; tabs, newlines and formatting controls are invalid.
export function validateNickname(draft: string): NicknameResult {
  if (/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(draft)) {
    return {
      ok: false,
      message:
        "Nicknames cannot contain controls, line breaks, or invalid Unicode.",
    };
  }
  const nickname = draft
    .normalize("NFC")
    .replace(/\p{Zs}+/gu, " ")
    .trim();
  if (!nickname)
    return { ok: false, message: "Enter a nickname before joining." };
  if (
    !/^[\p{L}\p{M}\p{N} _.\-]+$/u.test(nickname) ||
    !/[\p{L}\p{N}]/u.test(nickname)
  ) {
    return {
      ok: false,
      message:
        "Use letters, numbers, spaces, _, - or ., including at least one letter or number.",
    };
  }
  if (
    [...graphemes.segment(nickname)].length > 16 ||
    encoder.encode(nickname).byteLength > 96
  ) {
    return {
      ok: false,
      message: "Use 1–16 visible characters and no more than 96 UTF-8 bytes.",
    };
  }
  return { ok: true, nickname };
}

export function nicknameKey(nickname: string): string {
  return nickname
    .normalize("NFC")
    .replace(/\p{Zs}+/gu, " ")
    .trim()
    .toLowerCase();
}

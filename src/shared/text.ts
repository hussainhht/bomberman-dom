// The same Unicode/byte measurement applies to nicknames and room chat.
const graphemes = new Intl.Segmenter("und", { granularity: "grapheme" });
const encoder = new TextEncoder();

export function visibleCharacters(text: string): number {
  let count = 0;
  for (const _ of graphemes.segment(text)) count++;
  return count;
}

export function utf8Bytes(text: string): number {
  return encoder.encode(text).byteLength;
}

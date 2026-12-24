import type { CharacterAppearance } from "../../shared/constants.js";

/**
 * One victory scene per character. A scene lists the sprite sheets and props it
 * needs; its choreography lives in victory.css under `.vp-<appearance>`.
 *
 * To add a character: add an entry here (the type requires one) and a block in
 * victory.css. Every animation there starts at `--vp-start`, so the same scene
 * serves as the full performance and, started in the past, as the calm loop
 * beside the ranking.
 */
export interface VictoryScene {
  title: string;
  /** Sprite layers, back to front. `alt` is a character's special pose sheet. */
  sprites: readonly ("walk" | "idle" | "alt")[];
  /** Props behind and in front of the winner. `*n` makes copies. Anything that
      drifts across the face belongs behind. */
  back: readonly string[];
  front: readonly string[];
  /** Lettering drawn inside a prop. */
  words?: Readonly<Record<string, string>>;
}

export const VICTORY_SCENES: Record<CharacterAppearance, VictoryScene> = {
  walter: {
    title: "Perfect yield", sprites: ["alt"],
    back: ["glow", "crystal*7", "orbit*3"], front: ["flash", "shard*4"],
  },
  jesse: {
    title: "Sound check", sprites: ["walk", "alt"],
    back: ["floor*5", "speaker*2", "wave*2", "beat*6"], front: [],
  },
  mike: {
    title: "Clocking off", sprites: ["walk", "idle"],
    back: ["smoke*3", "blast*3", "ember*6"], front: ["mug", "steam"],
  },
  hank: {
    title: "Case closed", sprites: ["walk", "idle"],
    back: ["sweep*2", "beacon*2", "file", "paper*6"], front: ["stamp"],
    words: { stamp: "Case closed" },
  },
  gus: {
    title: "Table service", sprites: ["alt", "alt"],
    back: ["drape*2", "candle*4"], front: ["pedestal", "prize", "shine", "cloche"],
  },
  saul: {
    title: "Grand opening", sprites: ["walk", "idle"],
    back: ["spot*2", "marquee", "bulbs*2", "card*8", "fan*7", "signature"], front: [],
    words: { marquee: "Case won" },
  },
  tuco: {
    title: "Aftershock", sprites: ["walk", "idle"],
    back: ["fury", "cracks", "ring*2"], front: ["rock*7"],
  },
  skyler: {
    title: "Full service", sprites: ["walk", "idle"],
    back: ["gleam", "bubble*8", "coins*2"], front: ["brush*2", "foam", "sparkle*5"],
  },
};

export interface VictoryProp { name: string; index: number; word?: string }

export function expandProps(scene: VictoryScene, side: "back" | "front"): VictoryProp[] {
  return scene[side].flatMap(entry => {
    const [name, copies] = entry.split("*") as [string, string | undefined];
    const word = scene.words?.[name];
    return Array.from({ length: Number(copies ?? 1) }, (_, index) => ({ name, index, ...(word ? { word } : {}) }));
  });
}

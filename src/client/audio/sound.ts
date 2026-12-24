import type { SceneEvent } from "../arena/scene-events.js";

import type { CharacterAppearance } from "../../shared/constants.js";

export type SoundCue = SceneEvent | "join" | "tick" | "start" | "win" | "lose" | "draw"
  | "ready" | "refused" | "finale" | `victory_${CharacterAppearance}`;

type Note = readonly [startSeconds: number, fromHz: number, toHz: number, seconds: number, gain: number, wave: OscillatorType];

// Every effect is synthesized here, so the game ships no audio files or samples.
const cues: Record<SoundCue, readonly Note[]> = {
  bomb: [[0, 210, 95, 0.11, 0.3, "sine"], [0.02, 900, 620, 0.03, 0.05, "square"]],
  explosion: [[0, 130, 34, 0.42, 0.6, "sine"]],
  pickup: [[0, 620, 620, 0.07, 0.13, "triangle"], [0.07, 930, 930, 0.13, 0.13, "triangle"]],
  poison: [[0, 420, 150, 0.34, 0.09, "sawtooth"]],
  hurt: [[0, 330, 105, 0.2, 0.14, "sawtooth"]],
  eliminated: [[0, 392, 370, 0.13, 0.13, "square"], [0.14, 294, 277, 0.13, 0.13, "square"], [0.28, 196, 98, 0.36, 0.15, "square"]],
  join: [[0, 494, 494, 0.06, 0.1, "triangle"], [0.07, 740, 740, 0.1, 0.1, "triangle"]],
  tick: [[0, 880, 880, 0.05, 0.1, "sine"]],
  start: [[0, 440, 440, 0.08, 0.12, "square"], [0.1, 440, 440, 0.08, 0.12, "square"], [0.2, 880, 880, 0.26, 0.13, "square"]],
  win: [[0, 523, 523, 0.12, 0.14, "triangle"], [0.13, 698, 698, 0.12, 0.14, "triangle"], [0.26, 880, 880, 0.12, 0.14, "triangle"], [0.39, 1175, 1175, 0.42, 0.16, "triangle"]],
  lose: [[0, 349, 349, 0.18, 0.12, "triangle"], [0.2, 277, 277, 0.18, 0.12, "triangle"], [0.4, 208, 196, 0.5, 0.13, "triangle"]],
  ability: [[0, 260, 880, 0.16, 0.1, "sawtooth"], [0.05, 520, 1320, 0.14, 0.08, "triangle"]],
  defuse: [[0, 1400, 1400, 0.03, 0.09, "square"], [0.09, 980, 980, 0.03, 0.09, "square"], [0.2, 420, 180, 0.24, 0.12, "sine"]],
  smoke: [[0, 520, 120, 0.3, 0.13, "sine"], [0.04, 300, 90, 0.26, 0.08, "triangle"]],
  frost: [[0, 1760, 2100, 0.09, 0.08, "triangle"], [0.07, 2350, 1500, 0.16, 0.07, "triangle"], [0.16, 1180, 640, 0.3, 0.07, "sine"]],
  delivery: [[0, 1320, 260, 0.5, 0.07, "sine"], [0.52, 160, 80, 0.12, 0.2, "sine"]],
  ready: [[0, 660, 660, 0.05, 0.09, "triangle"], [0.06, 990, 990, 0.05, 0.1, "triangle"], [0.12, 1320, 1320, 0.16, 0.09, "triangle"]],
  refused: [[0, 190, 150, 0.07, 0.1, "square"], [0.09, 150, 120, 0.1, 0.09, "square"]],
  finale: [[0, 92, 30, 0.95, 0.6, "sine"], [0, 1500, 180, 0.34, 0.05, "sawtooth"], [0.6, 60, 120, 1.0, 0.12, "triangle"]],
  // One short original tune per winner, in the mood of their scene.
  victory_walter: [[0, 147, 147, 0.4, 0.15, "sawtooth"], [0.4, 220, 220, 0.18, 0.12, "triangle"], [0.6, 294, 294, 0.18, 0.12, "triangle"], [0.8, 349, 349, 0.2, 0.13, "triangle"], [1.05, 587, 587, 0.8, 0.13, "triangle"], [1.05, 147, 147, 0.8, 0.1, "sawtooth"]],
  victory_jesse: [[0, 110, 110, 0.12, 0.2, "square"], [0.25, 110, 110, 0.08, 0.18, "square"], [0.38, 131, 131, 0.12, 0.18, "square"], [0.6, 659, 659, 0.08, 0.1, "square"], [0.72, 784, 784, 0.08, 0.1, "square"], [0.84, 988, 988, 0.1, 0.1, "square"], [1.0, 880, 880, 0.4, 0.11, "square"], [1.0, 110, 110, 0.3, 0.18, "square"]],
  victory_mike: [[0, 196, 196, 0.5, 0.13, "sine"], [0.55, 233, 233, 0.4, 0.12, "sine"], [1.0, 175, 175, 0.4, 0.12, "sine"], [1.45, 196, 196, 0.9, 0.14, "sine"], [1.45, 98, 98, 0.9, 0.12, "triangle"]],
  victory_hank: [[0, 392, 392, 0.12, 0.12, "sawtooth"], [0.14, 392, 392, 0.06, 0.1, "sawtooth"], [0.22, 392, 392, 0.06, 0.1, "sawtooth"], [0.32, 523, 523, 0.24, 0.12, "sawtooth"], [0.6, 659, 659, 0.2, 0.12, "sawtooth"], [0.84, 784, 784, 0.7, 0.12, "sawtooth"], [0.84, 392, 392, 0.7, 0.08, "sawtooth"]],
  victory_gus: [[0, 262, 262, 0.35, 0.1, "triangle"], [0.35, 330, 330, 0.35, 0.1, "triangle"], [0.7, 415, 415, 0.35, 0.1, "triangle"], [1.05, 523, 523, 0.3, 0.1, "triangle"], [1.55, 1568, 1568, 0.9, 0.09, "sine"]],
  victory_saul: [[0, 523, 523, 0.09, 0.12, "square"], [0.1, 587, 587, 0.09, 0.12, "square"], [0.2, 659, 659, 0.12, 0.12, "square"], [0.38, 523, 523, 0.09, 0.12, "square"], [0.5, 880, 880, 0.2, 0.12, "square"], [0.75, 784, 784, 0.12, 0.12, "square"], [0.92, 1047, 1047, 0.5, 0.12, "square"], [0.92, 262, 262, 0.5, 0.1, "triangle"]],
  victory_tuco: [[0, 82, 82, 0.16, 0.24, "sawtooth"], [0.2, 82, 82, 0.16, 0.24, "sawtooth"], [0.4, 98, 98, 0.12, 0.22, "sawtooth"], [0.55, 82, 82, 0.3, 0.24, "sawtooth"], [0.95, 330, 160, 0.5, 0.12, "square"], [0.95, 65, 40, 0.7, 0.36, "sine"]],
  victory_skyler: [[0, 494, 494, 0.14, 0.1, "triangle"], [0.16, 659, 659, 0.14, 0.1, "triangle"], [0.32, 740, 740, 0.14, 0.1, "triangle"], [0.48, 988, 988, 0.28, 0.11, "triangle"], [0.86, 2093, 2093, 0.06, 0.08, "sine"], [0.96, 2637, 2637, 0.7, 0.09, "sine"]],
  draw: [[0, 440, 440, 0.16, 0.12, "triangle"], [0.19, 440, 440, 0.3, 0.12, "triangle"]],
};

const MASTER_GAIN = 0.55;
const MIN_REPEAT_SECONDS = 0.045;

export interface SoundPlayer {
  play(cue: SoundCue): void;
  dispose(): void;
}

export function createSoundPlayer(enabled: () => boolean): SoundPlayer {
  let audio: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let disposed = false;
  const lastPlayed = new Map<SoundCue, number>();

  // Browsers block audio before the first click or key press. Entering a room
  // always needs one, so opening the context on demand is enough.
  function open(): AudioContext | null {
    if (disposed || typeof AudioContext === "undefined") return null;
    if (typeof navigator !== "undefined" && navigator.userActivation?.hasBeenActive === false) return null;
    if (!audio) {
      try { audio = new AudioContext(); } catch { return null; }
      master = audio.createGain();
      master.gain.value = MASTER_GAIN;
      // Several explosions in one chain stay below clipping.
      master.connect(audio.createDynamicsCompressor()).connect(audio.destination);
    }
    if (audio.state === "suspended") audio.resume().catch(() => {});
    return audio;
  }

  function tone(context: AudioContext, output: GainNode, [delay, from, to, seconds, gain, wave]: Note): void {
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(gain, start + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(envelope).connect(output);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  }

  function blast(context: AudioContext, output: GainNode): void {
    if (!noise) {
      noise = context.createBuffer(1, Math.floor(context.sampleRate * 0.5), context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
    }
    const start = context.currentTime;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    source.buffer = noise;
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2400, start);
    filter.frequency.exponentialRampToValueAtTime(130, start + 0.42);
    envelope.gain.setValueAtTime(0.42, start);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.46);
    source.connect(filter).connect(envelope).connect(output);
    source.start(start);
  }

  return {
    play(cue) {
      if (!enabled()) return;
      const context = open();
      if (!context || !master) return;
      const now = context.currentTime;
      if (now - (lastPlayed.get(cue) ?? -1) < MIN_REPEAT_SECONDS) return;
      lastPlayed.set(cue, now);
      for (const note of cues[cue]) tone(context, master, note);
      if (cue === "explosion" || cue === "finale") blast(context, master);
    },
    dispose() {
      disposed = true;
      audio?.close().catch(() => {});
      audio = null;
      master = null;
    },
  };
}

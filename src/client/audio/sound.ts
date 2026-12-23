import type { SceneEvent } from "../arena/scene-events.js";

export type SoundCue = SceneEvent | "join" | "tick" | "start" | "win" | "lose" | "draw";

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
      if (cue === "explosion") blast(context, master);
    },
    dispose() {
      disposed = true;
      audio?.close().catch(() => {});
      audio = null;
      master = null;
    },
  };
}

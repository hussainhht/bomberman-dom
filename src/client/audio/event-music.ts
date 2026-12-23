import type { MatchEventKind } from "../arena/match-events.js";

// Public-domain Jingle Bells (James Lord Pierpont, 1857) synthesized via Web Audio
// celesta bells + sleigh-bell jingles + warm triangle bass, plus brief cues for
// the Blue Sky Shower and Desert Dust Storm mid-match events.

const BEAT_SEC = 0.27;

// [semitone MIDI note (0 = rest), duration in beats]
const JINGLE_BELLS_MELODY: readonly (readonly [number, number])[] = [
  // E E E - | E E E - | E G C D | E - - -
  [76, 1], [76, 1], [76, 2],
  [76, 1], [76, 1], [76, 2],
  [76, 1], [79, 1], [72, 1.5], [74, 0.5],
  [76, 4],
  // F F F F | F E E E | E D D E | D - G -
  [77, 1], [77, 1], [77, 1.5], [77, 0.5],
  [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5],
  [76, 1], [74, 1], [74, 1], [76, 1],
  [74, 2], [79, 2],
  // E E E - | E E E - | E G C D | E - - -
  [76, 1], [76, 1], [76, 2],
  [76, 1], [76, 1], [76, 2],
  [76, 1], [79, 1], [72, 1.5], [74, 0.5],
  [76, 4],
  // F F F F | F E E E | G G F D | C - - -
  [77, 1], [77, 1], [77, 1.5], [77, 0.5],
  [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5],
  [79, 1], [79, 1], [77, 1], [74, 1],
  [72, 4],
];

// Bass roots per 4-beat bar (MIDI notes, 16 bars total)
const JINGLE_BELLS_BASS: readonly number[] = [
  48, 48, 48, 48, // C C C C
  53, 48, 50, 55, // F C D G
  48, 48, 48, 48, // C C C C
  53, 48, 55, 48, // F C G C
];

function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export interface EventMusicPlayer {
  sync(kind: MatchEventKind | null, active: boolean): void;
  dispose(): void;
}

export function createEventMusic(enabled: () => boolean): EventMusicPlayer {
  let audio: AudioContext | null = null;
  let master: GainNode | null = null;
  let noiseBuffer: AudioBuffer | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let playingSnow = false;
  let lastCueKind: MatchEventKind | null = null;
  let stepIndex = 0;
  let beatCursor = 0;
  let nextTime = 0;
  let disposed = false;

  function open(): AudioContext | null {
    if (disposed || typeof AudioContext === "undefined") return null;
    if (typeof navigator !== "undefined" && navigator.userActivation?.hasBeenActive === false) return null;
    if (!audio) {
      try { audio = new AudioContext(); } catch { return null; }
      master = audio.createGain();
      master.gain.value = 0.22;
      master.connect(audio.destination);
    }
    if (audio.state === "suspended") audio.resume().catch(() => {});
    return audio;
  }

  function ensureNoise(ctx: AudioContext): AudioBuffer {
    if (!noiseBuffer) {
      noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.14), ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return noiseBuffer;
  }

  function playBell(ctx: AudioContext, out: GainNode, midi: number, at: number, durationSec: number): void {
    const hz = midiToHz(midi);
    const fundamental = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const env = ctx.createGain();
    const overEnv = ctx.createGain();

    fundamental.type = "sine";
    fundamental.frequency.setValueAtTime(hz, at);
    overtone.type = "triangle";
    overtone.frequency.setValueAtTime(hz * 2, at);

    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(0.38, at + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(0.18, durationSec * 0.96));

    overEnv.gain.setValueAtTime(0.0001, at);
    overEnv.gain.exponentialRampToValueAtTime(0.11, at + 0.006);
    overEnv.gain.exponentialRampToValueAtTime(0.0001, at + Math.min(0.22, durationSec * 0.65));

    fundamental.connect(env).connect(out);
    overtone.connect(overEnv).connect(out);
    fundamental.start(at);
    overtone.start(at);
    fundamental.stop(at + durationSec + 0.05);
    overtone.stop(at + durationSec + 0.05);
  }

  function playBass(ctx: AudioContext, out: GainNode, midi: number, at: number, durationSec: number): void {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(midiToHz(midi), at);
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(0.2, at + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, at + durationSec * 0.92);
    osc.connect(env).connect(out);
    osc.start(at);
    osc.stop(at + durationSec + 0.04);
  }

  function playSleighJingle(ctx: AudioContext, out: GainNode, at: number, accent: boolean): void {
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    src.buffer = ensureNoise(ctx);
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(accent ? 7400 : 6200, at);
    filter.Q.setValueAtTime(4.2, at);
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(accent ? 0.14 : 0.08, at + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.095);
    src.connect(filter).connect(out);
    src.start(at);
    src.stop(at + 0.11);
  }

  function playOneShotCue(kind: Exclude<MatchEventKind, "snowfall">): void {
    const ctx = open();
    if (!ctx || !master) return;
    const now = ctx.currentTime + 0.02;
    if (kind === "blue_sky") {
      [74, 78, 81, 86, 90].forEach((midi, i) => playBell(ctx, master!, midi, now + i * 0.09, 0.45));
    } else {
      const src = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();
      src.buffer = ensureNoise(ctx);
      src.loop = true;
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.exponentialRampToValueAtTime(980, now + 0.45);
      filter.frequency.exponentialRampToValueAtTime(340, now + 1.1);
      filter.Q.setValueAtTime(2.5, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.28, now + 0.35);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
      src.connect(filter).connect(env).connect(master);
      src.start(now);
      src.stop(now + 1.2);
    }
  }

  function scheduleAhead(): void {
    if (!playingSnow || !enabled() || !audio || !master) return;
    const lookAhead = audio.currentTime + 0.32;
    while (nextTime < lookAhead) {
      const [midi, beats] = JINGLE_BELLS_MELODY[stepIndex]!;
      const durationSec = beats * BEAT_SEC;
      if (midi > 0) playBell(audio, master, midi, nextTime, durationSec);

      // Trigger bass note at the start of each 4-beat bar and sleigh bells on every beat.
      const startBeat = Math.floor(beatCursor + 0.001);
      const endBeat = Math.floor(beatCursor + beats - 0.001);
      for (let b = startBeat; b <= endBeat; b++) {
        const beatAt = nextTime + (b - beatCursor) * BEAT_SEC;
        if (beatAt >= nextTime - 0.005) {
          playSleighJingle(audio, master, Math.max(nextTime, beatAt), b % 2 === 0);
          if (b % 4 === 0) {
            const bar = Math.floor(b / 4) % JINGLE_BELLS_BASS.length;
            playBass(audio, master, JINGLE_BELLS_BASS[bar]!, Math.max(nextTime, beatAt), BEAT_SEC * 3.8);
          }
        }
      }

      nextTime += durationSec;
      beatCursor = (beatCursor + beats) % (JINGLE_BELLS_BASS.length * 4);
      stepIndex = (stepIndex + 1) % JINGLE_BELLS_MELODY.length;
    }
  }

  function startSnowMusic(): void {
    if (playingSnow || !enabled()) return;
    const ctx = open();
    if (!ctx || !master) return;
    playingSnow = true;
    stepIndex = 0;
    beatCursor = 0;
    nextTime = ctx.currentTime + 0.04;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + 0.25);
    scheduleAhead();
    timer = setInterval(scheduleAhead, 90);
  }

  function stopSnowMusic(): void {
    if (!playingSnow) return;
    playingSnow = false;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    if (audio && master) {
      const now = audio.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(0.001, master.gain.value), now);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    }
  }

  return {
    sync(kind, active) {
      if (disposed || !active || !kind || !enabled()) {
        stopSnowMusic();
        if (!active || !kind) lastCueKind = null;
        return;
      }
      if (kind === "snowfall") {
        lastCueKind = "snowfall";
        startSnowMusic();
      } else {
        stopSnowMusic();
        if (lastCueKind !== kind) {
          lastCueKind = kind;
          playOneShotCue(kind);
        }
      }
    },
    dispose() {
      disposed = true;
      stopSnowMusic();
      audio?.close().catch(() => {});
      audio = null;
      master = null;
    },
  };
}

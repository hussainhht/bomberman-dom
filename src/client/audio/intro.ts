import { assetRoot } from "../local/mode.js";

// Seconds inside home-music.mp3 (see scripts/art/build-home-music.py). The loop is padded on both
// sides with its own audio, so decoder delay cannot open a gap.
export const LOOP_START = 0.5;
export const LOOP_END = 32.5;
export const ENDING_AT = 33.5;
export const ENDING_LEAD = 0.02; // fade-in before the ending's downbeat
export const BEAT = 2 / 3; // 90 BPM, four beats to a bar
const VOLUME = 0.55;
const FADE = 0.02;
const MAX_WAIT = 1.2;

type MusicContext = Pick<
  AudioContext,
  "currentTime" | "state" | "destination" | "resume" | "createGain" | "createBufferSource" | "decodeAudioData"
>;
type Voice = { source: AudioBufferSourceNode; gain: GainNode };

async function fetchMusic(): Promise<ArrayBuffer> {
  const response = await fetch(`${assetRoot}audio/home-music.mp3`);
  if (!response.ok) throw new Error(`music ${response.status}`);
  return response.arrayBuffer();
}

// Keep media and its promises outside Rel3c state/actions.
export function createIntroMusic(
  createContext: () => MusicContext = () => new AudioContext(),
  load: () => Promise<ArrayBuffer> = fetchMusic,
) {
  let context: MusicContext | undefined;
  let buffer: AudioBuffer | undefined;
  let loading: Promise<void> | undefined;
  let loop: (Voice & { startedAt: number }) | undefined;
  let endings: Voice[] = []; // voices already scheduled to finish
  let wanted = false;

  function voice(ctx: MusicContext): Voice {
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer!;
    gain.gain.value = VOLUME;
    source.connect(gain);
    gain.connect(ctx.destination);
    return { source, gain };
  }

  function silence() {
    const now = context?.currentTime ?? 0;
    for (const { source, gain } of loop ? [loop, ...endings] : endings) {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + FADE);
      source.stop(now + FADE);
    }
    loop = undefined;
    endings = [];
  }

  function startLoop() {
    if (!wanted || loop || !context || !buffer) return;
    silence(); // an ending may still be ringing
    const next = voice(context);
    next.source.loop = true;
    next.source.loopStart = LOOP_START;
    next.source.loopEnd = LOOP_END;
    loop = { ...next, startedAt: context.currentTime };
    next.source.start(loop.startedAt, LOOP_START);
  }

  return {
    play() {
      wanted = true;
      try {
        context ??= createContext();
      } catch {
        return;
      }
      const ctx = context;
      // Refused before a user gesture; every later call asks again.
      if (ctx.state !== "running") void ctx.resume().catch(() => {});
      if (buffer) return startLoop();
      loading ??= load()
        .then((data) => ctx.decodeAudioData(data))
        .then((decoded) => {
          buffer = decoded;
          startLoop();
        })
        .catch(() => {
          loading = undefined;
        });
    },
    finish() {
      wanted = false;
      if (!loop || !context) return;
      // Nothing is audible in a suspended context, so there is nothing to end.
      if (context.state !== "running") return silence();
      const now = context.currentTime;
      const earliest = now + ENDING_LEAD + 0.03;
      const nextLine = (step: number) =>
        loop!.startedAt + Math.ceil((earliest - loop!.startedAt) / step) * step;
      const bar = nextLine(4 * BEAT);
      const at = bar - now <= MAX_WAIT ? bar : nextLine(BEAT);
      loop.gain.gain.setValueAtTime(VOLUME, at - ENDING_LEAD);
      loop.gain.gain.linearRampToValueAtTime(0, at);
      loop.source.stop(at);
      const ending = voice(context);
      ending.source.start(at - ENDING_LEAD, ENDING_AT);
      endings = [loop, ending];
      loop = undefined;
    },
    stop() {
      wanted = false;
      silence();
    },
  };
}

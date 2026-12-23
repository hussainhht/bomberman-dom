import { assetRoot } from "../local/mode.js";

// One short cue per visit, shared by the entry screen and the waiting room.
// Keep media and the asynchronous play request outside Rel3c state/actions.
export function createIntroMusic(
  load: () => Pick<HTMLAudioElement, "play" | "pause" | "volume"> = () => new Audio(`${assetRoot}audio/desert-run.mp3`),
) {
  let track: ReturnType<typeof load> | undefined;
  return {
    play() {
      if (track) return;
      const current = load();
      track = current;
      current.volume = 0.55;
      void current.play().catch(() => {
        // A browser may require another gesture. A late rejection after stop
        // must not clear a newer track started by the sound switch.
        if (track === current) track = undefined;
      });
    },
    stop() {
      track?.pause();
      track = undefined;
    },
  };
}

import type { PlaybackRequest, PlaybackResponse } from "./playback-protocol.js";
import { createPlaybackWorkerHandler } from "./playback-worker.js";

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<PlaybackRequest>) => void) | null;
  postMessage(message: PlaybackResponse): void;
};

const handle = createPlaybackWorkerHandler(message => scope.postMessage(message));
scope.onmessage = event => { void handle(event.data); };

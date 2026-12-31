import { createReplay, readRecording } from "Rel3c";
import { authoritativeMatchSchema } from "./match-schema.js";
import { readMatchTimes } from "./match-times.js";
import {
  MAX_PLAYBACK_BATCH, PLAYBACK_PROTOCOL_VERSION, type PlaybackFailure, type PlaybackIdentity,
  type PlaybackRequest, type PlaybackResponse, type ReplayFrame,
} from "./playback-protocol.js";

// Retain only an early prefix of frozen, verified states while this replay is
// open. A longer run releases the prefix and uses canonical import on Restart.
const MAX_RESTART_PREFIX_ROOTS = 64;

const openController = (recording: string) => createReplay({ recording, schema: authoritativeMatchSchema });

/** Keep controller verification and its full decoded graph in the worker. */
export function createPlaybackWorkerHandler(send: (message: PlaybackResponse) => void) {
  let identity: PlaybackIdentity | null = null;
  let source: Blob | string | null = null;
  let durationMs = 0;
  let times: readonly number[] | null = null;
  let controller: ReturnType<typeof openController> | null = null;
  let baseline: ReplayFrame | null = null;
  let prefix: ReplayFrame[] | null = null;
  let position = 0;
  let lastSeq = 0;
  let lastTick = 0;
  let busy = false;

  const releaseController = (): void => {
    const previous = controller;
    controller = null;
    previous?.dispose();
  };

  const fail = (reason: PlaybackFailure): void => {
    releaseController();
    source = times = baseline = prefix = null;
    if (identity) send({ ...identity, kind: "failure", reason });
  };

  function ready(controllerMs: number, usedVerifiedPrefix: boolean): void {
    if (!identity || !baseline || !times) throw Error("Playback is not prepared.");
    position = 0;
    lastSeq = baseline.seq;
    lastTick = baseline.tick;
    send({ ...identity, kind: "ready", baseline, matchTimes: times, controllerMs, usedVerifiedPrefix });
  }

  async function prepare(): Promise<void> {
    if (source === null || !identity) throw Error("Playback recording is missing.");
    releaseController();
    prefix = [];
    const text = typeof source === "string" ? source : await source.text();
    const startedAt = performance.now();
    // A finished capture already read its timeline during the canonical preflight,
    // so there is no second decode here. Without one, read it from the recording.
    times ??= readMatchTimes(readRecording(text, { schemaVersion: authoritativeMatchSchema.version }));
    controller = openController(text);
    const state = controller.app.state;
    if (!times?.length || controller.status.total !== times.length || state.matchId !== identity.matchId ||
      state.matchTimeMs !== 0 || state.tick !== 0 || state.outcome !== null || times.at(-1) !== durationMs ||
      times.some((time, index) => !Number.isFinite(time) || time < (times?.[index - 1] ?? state.matchTimeMs))) {
      fail("invalid");
      return;
    }
    baseline = state;
    ready(performance.now() - startedAt, false);
  }

  function advance(message: Extract<PlaybackRequest, { kind: "advance" }>): void {
    if (!times || message.from !== position || !Number.isInteger(message.count) || message.count < 1 ||
      message.count > MAX_PLAYBACK_BATCH || position + message.count > times.length) {
      fail("invalid");
      return;
    }
    const frames: ReplayFrame[] = [];
    for (let index = 0; index < message.count; index++) {
      let frame = prefix?.[position];
      if (!frame) {
        if (!controller || controller.status.position !== position) {
          fail("invalid");
          return;
        }
        const result = controller.step(1);
        if (result.divergence || result.position !== position + 1) {
          fail("diverged");
          return;
        }
        frame = controller.app.state;
        if (prefix && prefix.length < MAX_RESTART_PREFIX_ROOTS) prefix.push(frame);
        else prefix = null;
      }
      if (frame.matchId !== message.matchId || frame.seq !== lastSeq + 1 || frame.tick < lastTick ||
        frame.matchTimeMs !== times[position] || (frame.outcome !== null) !== (position + 1 === times.length)) {
        fail("invalid");
        return;
      }
      lastSeq = frame.seq;
      lastTick = frame.tick;
      position++;
      frames.push(frame);
    }
    if (position === times.length) releaseController();
    send({ version: message.version, matchId: message.matchId, generation: message.generation,
      kind: "frames", from: message.from, frames });
  }

  return async (message: PlaybackRequest): Promise<void> => {
    if (message?.version !== PLAYBACK_PROTOCOL_VERSION || busy) return;
    try {
      if (message.kind === "open" && identity === null) {
        identity = { version: message.version, matchId: message.matchId, generation: message.generation };
        source = message.recording;
        times = message.matchTimes;
        durationMs = message.durationMs;
        busy = true;
        await prepare();
      } else if (source !== null && identity?.matchId === message.matchId) {
        if (message.kind === "advance" && identity.generation === message.generation) {
          advance(message);
        } else if (message.kind === "restart" && message.generation === identity.generation + 1) {
          identity = { ...identity, generation: message.generation };
          if (prefix) ready(0, true);
          else {
            busy = true;
            await prepare();
          }
        }
      }
    } catch (error) {
      const code = typeof error === "object" && error !== null && "code" in error ? error.code : null;
      fail(code === "RECORDING_INCOMPATIBLE" || code === "REPLAY_INCOMPATIBLE" ? "incompatible" : "invalid");
    } finally {
      busy = false;
    }
  };
}

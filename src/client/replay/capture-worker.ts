import type { RecordingOptions } from "Rel3c";
import { MatchCaptureSession } from "./capture.js";
import { CAPTURE_PROTOCOL_VERSION, type CaptureIdentity, type CaptureRequest, type CaptureResponse } from "./capture-protocol.js";
import type { RecordingFinalizationTiming } from "./recorder.js";
import type { ReplayFailureReason } from "./types.js";

/** One match per worker. Network/session/DOM state never enters this app. */
export function createCaptureWorkerHandler(
  postMessage: (message: CaptureResponse) => void,
  close: () => void,
  policy?: Partial<RecordingOptions>,
): (message: CaptureRequest) => void {
  let timing: RecordingFinalizationTiming = { exportMs: 0, validationMs: 0 };
  const capture = new MatchCaptureSession(policy, {
    retain: false,
    onFinalizationTiming: value => { timing = value; },
  });
  let identity: CaptureIdentity | null = null;
  let startSeq = 0;
  let lastSeq = 0;
  let lastTick = 0;
  let lastTimeMs = 0;
  let recordMs = 0;
  let ended = false;

  const finish = (message: CaptureResponse): void => {
    ended = true;
    try {
      capture.abortCapture();
      postMessage(message);
    } finally {
      close();
    }
  };

  const fail = (reason: NonNullable<ReplayFailureReason>): void => {
    if (identity) finish({ ...identity, kind: "failure", reason });
  };

  return message => {
    if (ended) return;
    const startedAt = performance.now();
    try {
      if (message.kind === "start" && identity === null) {
        identity = { version: CAPTURE_PROTOCOL_VERSION, generation: message.generation, matchId: message.matchId };
        if (message.version !== CAPTURE_PROTOCOL_VERSION || !Number.isSafeInteger(message.seq) || message.seq < 0 ||
          message.tick !== 0 || message.matchTimeMs !== 0) {
          fail("missing-start");
          return;
        }
        startSeq = message.seq;
        lastSeq = startSeq;
        capture.startCapture(message.matchId, message.seq, message.tick, message.matchTimeMs, message.payload);
      } else {
        if (!identity) return;
        if (message.version !== identity.version || message.generation !== identity.generation || message.matchId !== identity.matchId ||
          message.kind === "start" || !Number.isSafeInteger(message.seq) || message.seq !== lastSeq + 1 ||
          !Number.isSafeInteger(message.tick) || message.tick < lastTick ||
          !Number.isFinite(message.matchTimeMs) || message.matchTimeMs < lastTimeMs) {
          fail("sequence-gap");
          return;
        }
        lastSeq = message.seq;
        lastTick = message.tick;
        lastTimeMs = message.matchTimeMs;

        if (message.kind === "finalize") {
          const expectedRoots = message.seq - startSeq;
          const initialState = capture.getInitialState();
          const replay = capture.recordEnd(message.seq, message.tick, message.matchTimeMs, message.payload, false, expectedRoots);
          if (!initialState || !replay || replay.completeness !== "complete" || !replay.matchTimes) {
            fail(capture.getFailureReason() ?? "corrupt");
            return;
          }
          const { recordingText, matchTimes, ...metadata } = replay;
          const serializedAt = performance.now();
          const recordingBlob = new Blob([recordingText], { type: "application/json" });
          const completedAt = performance.now();
          finish({
            ...identity,
            kind: "completed",
            seq: message.seq,
            replay: { ...metadata, completeness: "complete", reason: null, recordingBlob, initialState, matchTimes },
            timing: { ...timing, recordMs, finalizeMs: completedAt - startedAt, blobMs: completedAt - serializedAt },
          });
          return;
        }

        if (!capture.recordUpdate(message.seq, message.tick, message.matchTimeMs, message.payload)) {
          fail(capture.getFailureReason() ?? "capture-failed");
          return;
        }
      }

      if (!capture.isRecording()) {
        fail(capture.getFailureReason() ?? "capture-failed");
        return;
      }
      recordMs += performance.now() - startedAt;
      postMessage({ ...identity, kind: "admitted", seq: message.seq });
    } catch {
      if (!ended) fail("capture-failed");
    }
  };
}

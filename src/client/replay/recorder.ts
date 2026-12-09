import { RECORDING_POLICY, type StoredReplay, type ReplayCompleteness, type ReplayFailureReason } from "./types.js";
import { replayStore } from "./store.js";
import { readRecording, type AppInstance, type RecordingOptions, type RecordingStatus } from "Rel3c";
import { readMatchTimes } from "./match-times.js";

export interface MatchRecorderOptions {
  matchId: string;
  protocolVersion?: string;
  frameworkVersion?: string;
  policy?: Partial<RecordingOptions>;
  /** The capture worker returns recordings to their owning session instead. */
  retain?: boolean;
  onFinalizationTiming?: (timing: RecordingFinalizationTiming) => void;
}

export interface RecordingFinalizationTiming {
  readonly exportMs: number;
  readonly validationMs: number;
}

export interface StopMatchRecordingMetadata {
  hasFinal: boolean;
  durationMs: number;
  capturedDurationMs?: number;
  expectedRoots?: number;
  incompleteReason?: ReplayFailureReason;
  finalHeading?: string;
  winnerName?: string | null;
}

export class MatchRecorder {
  private readonly app: AppInstance<any, any>;
  private readonly options: MatchRecorderOptions;
  private readonly policy: Required<RecordingOptions>;
  private recordingActive = false;

  constructor(app: AppInstance<any, any>, options: MatchRecorderOptions) {
    this.app = app;
    this.options = options;
    this.policy = {
      ...RECORDING_POLICY,
      ...(options.policy ?? {}),
    };
  }

  start(): RecordingStatus {
    if (this.recordingActive) {
      return this.app.recording;
    }
    // Clear any previous partial prefix before starting a new capture
    if (this.options.retain !== false) replayStore.clearCurrentPartial();
    const status = this.app.startRecording(this.policy);
    this.recordingActive = true;
    return status;
  }

  isRecording(): boolean {
    return this.recordingActive && this.getStatus().status === "active";
  }

  getStatus(): RecordingStatus {
    return this.app.recording;
  }

  stop(meta: StopMatchRecordingMetadata): StoredReplay | null {
    if (!this.recordingActive) return null;
    const status = this.app.stopRecording();
    this.recordingActive = false;

    const isComplete = status.status === "stopped" && status.reason === null && meta.hasFinal && !meta.incompleteReason;
    if (!isComplete && this.options.retain === false) return null;
    let recordingText = "";
    let matchTimes: StoredReplay["matchTimes"] = null;
    try {
      const start = performance.now();
      recordingText = this.app.exportRecording();
      const exported = performance.now();
      // Pull timing from the mandatory preflight import while it is available.
      const recording = readRecording(recordingText, { schemaVersion: this.app.schemaVersion });
      const validated = performance.now();
      matchTimes = readMatchTimes(recording);
      if (meta.expectedRoots !== undefined && (
        recording.status !== "stopped" || recording.reason !== null || recording.policy.mode !== "session" ||
        recording.evictedRecords !== 0 || recording.evictedActions !== 0 ||
        matchTimes?.length !== meta.expectedRoots || matchTimes.at(-1) !== meta.durationMs
      )) return null;
      this.options.onFinalizationTiming?.({ exportMs: exported - start, validationMs: validated - exported });
    } catch {
      return null;
    }

    const completeness: ReplayCompleteness = isComplete ? "complete" : "incomplete";
    let reason: ReplayFailureReason = null;
    if (meta.incompleteReason) {
      reason = meta.incompleteReason;
    } else if (status.reason !== null) {
      reason = status.reason;
    } else if (!meta.hasFinal) {
      reason = "missing-final";
    }

    const replay: StoredReplay = {
      matchId: this.options.matchId,
      completeness,
      reason,
      recordingText,
      matchTimes,
      capturedDurationMs: meta.capturedDurationMs ?? meta.durationMs,
      totalMatchDurationMs: meta.durationMs,
      protocolVersion: this.options.protocolVersion ?? "1.0",
      frameworkVersion: this.options.frameworkVersion ?? this.app.version,
      createdAt: Date.now(),
      finalHeading: meta.finalHeading,
      winnerName: meta.winnerName,
    };

    if (this.options.retain !== false) replayStore.saveReplay(replay);
    return replay;
  }
}

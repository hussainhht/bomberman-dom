import { RECORDING_POLICY, type StoredReplay, type ReplayCompleteness, type ReplayFailureReason } from "./types.js";
import { replayStore } from "./store.js";
import { readRecording, type AppInstance, type RecordingOptions, type RecordingStatus } from "Rel3c";
import { readMatchTimes } from "./match-times.js";

export interface MatchRecorderOptions {
  matchId: string;
  protocolVersion?: string;
  frameworkVersion?: string;
  policy?: Partial<RecordingOptions>;
}

export interface StopMatchRecordingMetadata {
  hasFinal: boolean;
  durationMs: number;
  capturedDurationMs?: number;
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
    replayStore.clearCurrentPartial();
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

    let recordingText = "";
    let matchTimes: StoredReplay["matchTimes"] = null;
    try {
      recordingText = this.app.exportRecording();
      // Pull timing from the mandatory preflight import while it is available.
      matchTimes = readMatchTimes(readRecording(recordingText));
    } catch {
      return null;
    }

    const isComplete = status.status === "stopped" && status.reason === null && meta.hasFinal && !meta.incompleteReason;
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

    replayStore.saveReplay(replay);
    return replay;
  }
}

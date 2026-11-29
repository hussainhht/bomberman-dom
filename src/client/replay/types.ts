import type { RecordingOptions, RecordingStatus } from "Rel3c";

/**
 * Existing Rel3c session recording settings (tuning remains Proposed in REPLAY.md):
 * - mode: 'session' (preserves initial baseline and ordered prefix; never evicts beginning)
 * - maxBytes: 67108864 (64 MiB canonical wire budget)
 * - maxActions: 100000 (maximum charged-slot budget)
 * - keyframeInterval: 600 (charged slots between state checkpoints)
 */
export const RECORDING_POLICY: Required<RecordingOptions> = {
  mode: "session",
  maxBytes: 67_108_864, // 64 MiB
  maxActions: 100_000,
  keyframeInterval: 600,
};

export type ReplayCompleteness = "complete" | "incomplete";

export type ReplayFailureReason =
  | RecordingStatus["reason"]
  | "missing-start"
  | "sequence-gap"
  | "missing-final"
  | "incompatible-version"
  | "corrupt"
  | "diverged"
  | null;

export interface StoredReplay {
  readonly matchId: string;
  readonly completeness: ReplayCompleteness;
  readonly reason: ReplayFailureReason;
  readonly recordingText: string;
  /** Match times of the admitted roots, extracted during canonical validation. */
  readonly matchTimes?: readonly number[] | null;
  readonly capturedDurationMs: number;
  readonly totalMatchDurationMs: number;
  readonly protocolVersion: string;
  readonly frameworkVersion: string;
  readonly createdAt: number;
  readonly finalHeading?: string | undefined;
  readonly winnerName?: string | null | undefined;
}

export interface ReplayAvailability {
  readonly available: boolean;
  readonly isPartial: boolean;
  readonly completeness: ReplayCompleteness | null;
  readonly reason: ReplayFailureReason;
  readonly replay: StoredReplay | null;
}

export type PlaybackStatus = "ready" | "playing" | "paused" | "complete" | "diverged" | "disposed";

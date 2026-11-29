import type { DeepReadonly, RecordingOptions, RecordingStatus } from "Rel3c";
import type { AuthoritativeMatchState } from "./match-schema.js";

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
  | "worker-backlog"
  | "worker-timeout"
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

/** The worker keeps canonical validation off-thread and hands off immutable bytes. */
export interface StoredWorkerReplay extends Omit<StoredReplay, "recordingText" | "matchTimes" | "completeness" | "reason"> {
  readonly completeness: "complete";
  readonly reason: null;
  readonly recordingBlob: Blob;
  readonly initialState: DeepReadonly<AuthoritativeMatchState>;
  readonly matchTimes: readonly number[];
}

export type RetainedReplay = StoredReplay | StoredWorkerReplay;

/** Readiness is small, match-scoped UI state. The recording stays in the store. */
export type ReplayReadiness =
  | { readonly matchId: string; readonly status: "recording" | "preparing" | "ready" }
  | { readonly matchId: string; readonly status: "unavailable"; readonly reason: NonNullable<ReplayFailureReason> };

export interface ReplayAvailability {
  readonly available: boolean;
  readonly isPartial: boolean;
  readonly completeness: ReplayCompleteness | null;
  readonly reason: ReplayFailureReason;
  readonly replay: RetainedReplay | null;
}

export type PlaybackStatus = "ready" | "playing" | "paused" | "complete" | "diverged" | "disposed";

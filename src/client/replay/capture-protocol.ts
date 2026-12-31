import type { GameEndPayload, GameStartPayload, GameUpdatePayload } from "../../shared/protocol/match.js";
import type { RecordingFinalizationTiming } from "./recorder.js";
import type { ReplayFailureReason, StoredWorkerReplay } from "./types.js";

export const CAPTURE_PROTOCOL_VERSION = 1;

export interface CaptureIdentity {
  readonly version: typeof CAPTURE_PROTOCOL_VERSION;
  readonly generation: number;
  readonly matchId: string;
}

interface Publication {
  readonly seq: number;
  readonly tick: number;
  readonly matchTimeMs: number;
}

export type CaptureRequest = CaptureIdentity & Publication & (
  | { readonly kind: "start"; readonly payload: GameStartPayload }
  | { readonly kind: "update"; readonly payload: GameUpdatePayload }
  | { readonly kind: "finalize"; readonly payload: GameEndPayload }
);

export interface CaptureWorkerTiming extends RecordingFinalizationTiming {
  readonly recordMs: number;
  readonly finalizeMs: number;
  readonly blobMs: number;
}

export type CaptureResponse = CaptureIdentity & (
  | { readonly kind: "admitted"; readonly seq: number }
  | { readonly kind: "completed"; readonly seq: number; readonly replay: StoredWorkerReplay; readonly timing: CaptureWorkerTiming }
  | { readonly kind: "failure"; readonly reason: NonNullable<ReplayFailureReason> }
);

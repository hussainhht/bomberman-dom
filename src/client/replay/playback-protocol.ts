import type { DeepReadonly } from "Rel3c";
import type { AuthoritativeMatchState } from "./match-schema.js";

export const PLAYBACK_PROTOCOL_VERSION = 1;
export const MAX_PLAYBACK_BATCH = 8;

export type ReplayFrame = DeepReadonly<AuthoritativeMatchState>;
export type PlaybackFailure = "invalid" | "incompatible" | "diverged" | "worker";

export interface PlaybackIdentity {
  readonly version: typeof PLAYBACK_PROTOCOL_VERSION;
  readonly matchId: string;
  readonly generation: number;
}

export type PlaybackRequest = PlaybackIdentity & (
  | { readonly kind: "open"; readonly recording: Blob | string; readonly matchTimes: readonly number[] | null;
      readonly durationMs: number }
  | { readonly kind: "advance"; readonly from: number; readonly count: number }
  | { readonly kind: "restart" }
);

export type PlaybackResponse = PlaybackIdentity & (
  | { readonly kind: "ready"; readonly baseline: ReplayFrame; readonly matchTimes: readonly number[];
      readonly controllerMs: number; readonly usedVerifiedPrefix: boolean }
  | { readonly kind: "frames"; readonly from: number; readonly frames: readonly ReplayFrame[] }
  | { readonly kind: "failure"; readonly reason: PlaybackFailure }
);

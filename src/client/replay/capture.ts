import { createApp, type AppInstance, type DeepReadonly, type RecordingOptions } from "Rel3c";
import {
  authoritativeMatchSchema,
  createMatchStateFromStart,
  createMatchPatch,
  type AuthoritativeMatchState,
  type AuthoritativeMatchActions,
} from "./match-schema.js";
import { MatchRecorder, type RecordingFinalizationTiming } from "./recorder.js";
import { RECORDING_POLICY, type ReplayFailureReason, type StoredReplay } from "./types.js";
import type { MatchCapturePort } from "../arena/match-consumer.js";
import type { GameEndPayload, GameStartPayload, GameUpdatePayload } from "../../shared/protocol/match.js";

export type MatchAppInstance = AppInstance<AuthoritativeMatchState, any> & {
  actions: AuthoritativeMatchActions;
};

interface MatchCaptureOptions {
  retain: boolean;
  onFinalizationTiming?: (timing: RecordingFinalizationTiming) => void;
}

export class MatchCaptureSession implements MatchCapturePort {
  private app: MatchAppInstance | null = null;
  private recorder: MatchRecorder | null = null;
  private initialState: AuthoritativeMatchState | null = null;
  private isCapturing = false;
  private capturedTimeMs = 0;
  private failureReason: ReplayFailureReason = null;

  constructor(
    private readonly policy: Partial<RecordingOptions> = RECORDING_POLICY,
    private readonly options: MatchCaptureOptions = { retain: true },
  ) {}

  startCapture(
    matchId: string,
    seq: number,
    tick: number,
    matchTimeMs: number,
    payload: GameStartPayload,
  ): boolean {
    this.abortCapture();
    this.failureReason = null;

    const initialState = createMatchStateFromStart(matchId, seq, tick, matchTimeMs, payload);
    this.initialState = initialState;
    this.app = createApp({
      schema: authoritativeMatchSchema,
      initialState,
    }) as unknown as MatchAppInstance;

    this.recorder = new MatchRecorder(this.app, {
      matchId,
      protocolVersion: payload.rulesVersion ?? "1.0",
      policy: this.policy,
      ...this.options,
    });

    this.recorder.start();
    this.isCapturing = true;
    this.capturedTimeMs = matchTimeMs;

    return true;
  }

  isRecording(): boolean {
    return this.isCapturing && this.recorder !== null && this.recorder.isRecording();
  }

  getFailureReason(): ReplayFailureReason {
    return this.failureReason ?? this.recorder?.getStatus().reason ?? null;
  }

  getInitialState(): DeepReadonly<AuthoritativeMatchState> | null {
    return this.initialState;
  }

  recordUpdate(
    seq: number,
    tick: number,
    matchTimeMs: number,
    payload: GameUpdatePayload,
  ): boolean {
    if (!this.isCapturing || !this.app || !this.recorder) {
      return false;
    }

    if (!this.recorder.isRecording()) {
      // Action limit or byte limit reached; live play continues, recording stopped cleanly
      return false;
    }

    this.app.actions.patchMatch({
      seq,
      tick,
      matchTimeMs,
      patch: createMatchPatch(this.app.state, payload),
    });
    if (!this.recorder.isRecording()) return false;
    this.capturedTimeMs = matchTimeMs;
    return true;
  }

  recordEnd(
    seq: number,
    tick: number,
    matchTimeMs: number,
    payload: GameEndPayload,
    isGapIncomplete = false,
    expectedRoots?: number,
  ): StoredReplay | null {
    if (!this.isCapturing || !this.app || !this.recorder) {
      return null;
    }

    try {
      // Apply the final snapshot before stopping.
      this.app.actions.endMatch({ seq, tick, matchTimeMs, payload });
      if (this.recorder.isRecording()) this.capturedTimeMs = matchTimeMs;

      const winnerId = payload.state.outcome.winnerPlayerId;
      const winnerName = winnerId ? payload.state.players[winnerId]?.nickname ?? "Winner" : null;
      const finalHeading = winnerName ? `Victory · ${winnerName}` : "Draw";
      const replay = this.recorder.stop({
        hasFinal: true,
        durationMs: matchTimeMs,
        capturedDurationMs: this.capturedTimeMs,
        incompleteReason: isGapIncomplete ? "sequence-gap" : null,
        finalHeading,
        winnerName,
        ...(expectedRoots === undefined ? {} : { expectedRoots }),
      });
      this.failureReason = replay ? replay.reason : this.recorder.getStatus().reason ?? "corrupt";
      return replay;
    } finally {
      this.cleanup();
    }
  }

  abortCapture(): void {
    // No usable completed match exists here. Disposing releases framework logs
    // without serializing/importing a growing recording just to throw it away
    // at the next start. Previously completed session replay stays in the store.
    this.cleanup();
  }

  private cleanup(): void {
    this.isCapturing = false;
    this.capturedTimeMs = 0;
    if (this.app) {
      try {
        this.app.dispose();
      } catch {
        // Ignored during dispose
      }
      this.app = null;
    }
    this.recorder = null;
    this.initialState = null;
  }
}

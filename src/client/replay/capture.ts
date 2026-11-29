import { createApp, type AppInstance, type RecordingOptions } from "Rel3c";
import {
  authoritativeMatchSchema,
  createMatchStateFromStart,
  createMatchPatch,
  type AuthoritativeMatchState,
  type AuthoritativeMatchActions,
} from "./match-schema.js";
import { MatchRecorder } from "./recorder.js";
import { RECORDING_POLICY, type StoredReplay } from "./types.js";
import type {
  GameEndPayload,
  GameStartPayload,
  GameUpdatePayload,
} from "../arena/match-consumer.js";

export type MatchAppInstance = AppInstance<AuthoritativeMatchState, any> & {
  actions: AuthoritativeMatchActions;
};

export class MatchCaptureSession {
  private app: MatchAppInstance | null = null;
  private recorder: MatchRecorder | null = null;
  private matchId: string | null = null;
  private isCapturing = false;
  private capturedTimeMs = 0;

  constructor(private readonly policy: Partial<RecordingOptions> = RECORDING_POLICY) {}

  startCapture(
    matchId: string,
    seq: number,
    tick: number,
    matchTimeMs: number,
    payload: GameStartPayload,
  ): boolean {
    this.abortCapture();

    this.matchId = matchId;
    this.app = createApp({
      schema: authoritativeMatchSchema,
      initialState: createMatchStateFromStart(matchId, seq, tick, matchTimeMs, payload),
    }) as unknown as MatchAppInstance;

    this.recorder = new MatchRecorder(this.app, {
      matchId,
      protocolVersion: payload.rulesVersion ?? "1.0",
      policy: this.policy,
    });

    this.recorder.start();
    this.isCapturing = true;
    this.capturedTimeMs = matchTimeMs;

    return true;
  }

  isRecording(): boolean {
    return this.isCapturing && this.recorder !== null && this.recorder.isRecording();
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
  ): StoredReplay | null {
    if (!this.isCapturing || !this.app || !this.recorder) {
      return null;
    }

    // Apply the final snapshot before stopping
    this.app.actions.endMatch({
      seq,
      tick,
      matchTimeMs,
      payload,
    });
    if (this.recorder.isRecording()) this.capturedTimeMs = matchTimeMs;

    let finalHeading = "Match Finished";
    let winnerName: string | null = null;

    if (payload.state.outcome.kind === "winner" && payload.state.outcome.winnerPlayerId) {
      const winner = payload.state.players[payload.state.outcome.winnerPlayerId];
      winnerName = winner?.nickname ?? "Winner";
      finalHeading = `Victory · ${winnerName}`;
    } else if (payload.state.outcome.kind === "draw") {
      finalHeading = "Draw";
    }

    const replay = this.recorder.stop({
      hasFinal: true,
      durationMs: matchTimeMs,
      capturedDurationMs: this.capturedTimeMs,
      incompleteReason: isGapIncomplete ? "sequence-gap" : null,
      finalHeading,
      winnerName,
    });

    this.cleanup();
    return replay;
  }

  abortCapture(reason: "missing-start" | "sequence-gap" | "missing-final" = "missing-final"): void {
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
    this.matchId = null;
  }
}

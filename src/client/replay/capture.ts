import { createApp, type AppInstance } from "Rel3c";
import {
  authoritativeMatchSchema,
  createMatchStateFromStart,
  type AuthoritativeMatchState,
  type AuthoritativeMatchActions,
} from "./match-schema.js";
import { MatchRecorder } from "./recorder.js";
import { replayStore } from "./store.js";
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
      policy: RECORDING_POLICY,
    });

    this.recorder.start();
    this.isCapturing = true;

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

    const status = this.recorder.getStatus();
    if (status.status === "stopped") {
      // Action limit or byte limit reached; live play continues, recording stopped cleanly
      return false;
    }

    this.app.actions.updateMatch({
      seq,
      tick,
      matchTimeMs,
      payload,
    });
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
      finalHeading,
      winnerName,
    });

    // If gap occurred during the match, enforce incomplete with reason: sequence-gap per MATCH_SYNC.md
    if (replay && isGapIncomplete) {
      const adjusted: StoredReplay = {
        ...replay,
        completeness: "incomplete",
        reason: "sequence-gap",
      };
      replayStore.saveReplay(adjusted);
      this.cleanup();
      return adjusted;
    }

    this.cleanup();
    return replay;
  }

  abortCapture(reason: "missing-start" | "sequence-gap" | "missing-final" = "missing-final"): void {
    if (this.isCapturing && this.recorder) {
      this.recorder.stop({
        hasFinal: false,
        durationMs: 0,
      });
    }
    this.cleanup();
  }

  private cleanup(): void {
    this.isCapturing = false;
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

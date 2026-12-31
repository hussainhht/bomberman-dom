import type { MatchCapturePort } from "../arena/match-consumer.js";
import type { GameEndPayload, GameStartPayload, GameUpdatePayload } from "../../shared/protocol/match.js";
import { CAPTURE_PROTOCOL_VERSION, type CaptureIdentity, type CaptureRequest, type CaptureResponse, type CaptureWorkerTiming } from "./capture-protocol.js";
import { replayStore } from "./store.js";
import { RECORDING_POLICY, type ReplayFailureReason, type ReplayReadiness } from "./types.js";

// Count all publications posted but not acknowledged, including the baseline
// and terminal publication. At 20 Hz this allows over 12 seconds of backlog.
const MAX_PENDING_PUBLICATIONS = 256;
const FINALIZATION_TIMEOUT_MS = 120_000;

type CaptureWorker = Pick<Worker, "postMessage" | "terminate" | "onmessage" | "onerror" | "onmessageerror">;

interface WorkerMatchCaptureOptions {
  onReadinessChange: (readiness: ReplayReadiness) => void;
  createWorker?: () => CaptureWorker;
  maxPendingPublications?: number;
  finalizationTimeoutMs?: number;
}

interface ActiveCapture {
  readonly identity: CaptureIdentity;
  readonly worker: CaptureWorker;
  readonly startSeq: number;
  postedSeq: number;
  admittedSeq: number;
  highWaterMark: number;
  finalTimer: ReturnType<typeof setTimeout> | null;
  finalTimeMs: number | null;
  finalPostedAt: number | null;
}

interface CaptureDiagnostics {
  readonly matchId: string;
  readonly status: "recording" | "preparing" | "disposed";
  readonly pending: number;
  readonly highWaterMark: number;
  readonly admissions: number;
  readonly finalWaitMs: number | null;
  readonly timing: CaptureWorkerTiming | null;
  readonly failure: ReplayFailureReason;
}

/** Owns one worker and one bounded stream of accepted authoritative publications. */
export class WorkerMatchCapture implements MatchCapturePort {
  private active: ActiveCapture | null = null;
  private generation = 0;
  private disposed = false;
  private lastCapture: CaptureDiagnostics | null = null;

  constructor(private readonly options: WorkerMatchCaptureOptions) {}

  startCapture(matchId: string, seq: number, tick: number, matchTimeMs: number, payload: GameStartPayload): void {
    if (this.disposed) return;
    if (this.active) this.fail(this.active, "missing-final");
    replayStore.clearCurrentPartial();
    const identity = { version: CAPTURE_PROTOCOL_VERSION, generation: ++this.generation, matchId } as const;

    let worker: CaptureWorker;
    try {
      worker = this.options.createWorker?.() ?? new Worker(new URL("./capture.worker.ts", import.meta.url), {
        type: "module",
        name: "match-replay-capture",
      });
    } catch {
      this.options.onReadinessChange({ matchId, status: "unavailable", reason: "capture-failed" });
      return;
    }

    const capture: ActiveCapture = {
      identity, worker, startSeq: seq, postedSeq: seq - 1, admittedSeq: seq - 1, highWaterMark: 0,
      finalTimer: null, finalTimeMs: null, finalPostedAt: null,
    };
    this.active = capture;
    worker.onmessage = event => this.receive(capture, event.data as CaptureResponse);
    worker.onerror = event => {
      event.preventDefault();
      this.fail(capture, "capture-failed");
    };
    worker.onmessageerror = () => this.fail(capture, "capture-failed");
    this.options.onReadinessChange({ matchId, status: "recording" });
    this.post(capture, { ...identity, kind: "start", seq, tick, matchTimeMs, payload });
  }

  recordUpdate(seq: number, tick: number, matchTimeMs: number, payload: GameUpdatePayload): void {
    const capture = this.active;
    if (!capture || capture.finalTimeMs !== null) return;
    this.post(capture, { ...capture.identity, kind: "update", seq, tick, matchTimeMs, payload });
  }

  recordEnd(seq: number, tick: number, matchTimeMs: number, payload: GameEndPayload, isGapIncomplete: boolean): void {
    const capture = this.active;
    if (!capture || capture.finalTimeMs !== null) return;
    if (isGapIncomplete || seq !== capture.postedSeq + 1) {
      this.fail(capture, "sequence-gap");
      return;
    }
    capture.finalTimeMs = matchTimeMs;
    capture.finalPostedAt = performance.now();
    capture.finalTimer = setTimeout(() => this.fail(capture, "worker-timeout"),
      this.options.finalizationTimeoutMs ?? FINALIZATION_TIMEOUT_MS);
    this.options.onReadinessChange({ matchId: capture.identity.matchId, status: "preparing" });
    this.post(capture, { ...capture.identity, kind: "finalize", seq, tick, matchTimeMs, payload });
  }

  /** Leaving a live match cancels its prefix. An accepted final result can finish locally. */
  abortCapture(): void {
    if (this.active && this.active.finalTimeMs === null) this.fail(this.active, "missing-final");
  }

  dispose(): void {
    this.disposed = true;
    if (this.active) this.release(this.active, "missing-final", null);
  }

  getDiagnostics(): CaptureDiagnostics | null {
    return this.active ? this.diagnostics(this.active,
      this.active.finalTimeMs === null ? "recording" : "preparing", null, null) : this.lastCapture;
  }

  private post(capture: ActiveCapture, message: CaptureRequest): void {
    if (this.active !== capture) return;
    if (message.seq !== capture.postedSeq + 1) {
      this.fail(capture, "sequence-gap");
      return;
    }
    const pending = message.seq - capture.admittedSeq;
    if (pending > (this.options.maxPendingPublications ?? MAX_PENDING_PUBLICATIONS)) {
      this.fail(capture, "worker-backlog");
      return;
    }
    capture.postedSeq = message.seq;
    capture.highWaterMark = Math.max(capture.highWaterMark, pending);
    try {
      capture.worker.postMessage(message);
    } catch {
      this.fail(capture, "capture-failed");
    }
  }

  private receive(capture: ActiveCapture, message: CaptureResponse): void {
    if (this.active !== capture) return;
    if (message && (message.generation !== capture.identity.generation || message.matchId !== capture.identity.matchId)) return;
    if (!message || message.version !== CAPTURE_PROTOCOL_VERSION) {
      this.fail(capture, "capture-failed");
      return;
    }
    if (message.kind === "admitted") {
      const limit = capture.finalTimeMs === null ? capture.postedSeq : capture.postedSeq - 1;
      if (message.seq !== capture.admittedSeq + 1 || message.seq > limit) {
        this.fail(capture, "capture-failed");
        return;
      }
      capture.admittedSeq = message.seq;
      return;
    }
    if (message.kind === "failure") {
      this.fail(capture, message.reason);
      return;
    }
    const replay = message.replay;
    if (message.kind !== "completed" || capture.finalTimeMs === null || message.seq !== capture.postedSeq ||
      message.seq !== capture.admittedSeq + 1 || replay?.matchId !== capture.identity.matchId ||
      replay.completeness !== "complete" || replay.reason !== null || !(replay.recordingBlob instanceof Blob) ||
      replay.recordingBlob.size === 0 || replay.recordingBlob.size > RECORDING_POLICY.maxBytes ||
      replay.initialState?.matchId !== replay.matchId || replay.initialState.seq !== capture.startSeq ||
      replay.initialState.tick !== 0 || replay.initialState.matchTimeMs !== 0 ||
      replay.capturedDurationMs !== capture.finalTimeMs || replay.totalMatchDurationMs !== capture.finalTimeMs ||
      !Array.isArray(replay.matchTimes) || replay.matchTimes.length !== message.seq - capture.startSeq ||
      replay.matchTimes.at(-1) !== capture.finalTimeMs) {
      this.fail(capture, "corrupt");
      return;
    }

    capture.admittedSeq = message.seq;
    this.release(capture, null, message.timing);
    replayStore.saveReplay(Object.freeze({ ...replay, matchTimes: Object.freeze(replay.matchTimes) }));
    this.options.onReadinessChange({ matchId: capture.identity.matchId, status: "ready" });
  }

  private fail(capture: ActiveCapture, reason: NonNullable<ReplayFailureReason>): void {
    if (this.active !== capture) return;
    this.release(capture, reason, null);
    this.options.onReadinessChange({ matchId: capture.identity.matchId, status: "unavailable", reason });
  }

  private release(capture: ActiveCapture, failure: ReplayFailureReason, timing: CaptureWorkerTiming | null): void {
    this.active = null;
    if (capture.finalTimer !== null) clearTimeout(capture.finalTimer);
    capture.worker.onmessage = capture.worker.onerror = capture.worker.onmessageerror = null;
    capture.worker.terminate();
    this.lastCapture = this.diagnostics(capture, "disposed", failure, timing);
  }

  private diagnostics(capture: ActiveCapture, status: CaptureDiagnostics["status"], failure: ReplayFailureReason,
    timing: CaptureWorkerTiming | null): CaptureDiagnostics {
    return {
      matchId: capture.identity.matchId,
      status,
      pending: status === "disposed" ? 0 : capture.postedSeq - capture.admittedSeq,
      highWaterMark: capture.highWaterMark,
      admissions: capture.admittedSeq - capture.startSeq + 1,
      finalWaitMs: capture.finalPostedAt === null ? null : performance.now() - capture.finalPostedAt,
      timing,
      failure,
    };
  }
}

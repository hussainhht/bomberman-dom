import {
  MAX_PLAYBACK_BATCH, PLAYBACK_PROTOCOL_VERSION, type PlaybackFailure, type PlaybackRequest,
  type PlaybackResponse, type ReplayFrame,
} from "./playback-protocol.js";
import type { PlaybackStatus, RetainedReplay } from "./types.js";

const RESPONSE_TIMEOUT_MS = 120_000;

export type WorkerPlaybackStatus = PlaybackStatus | "preparing";
export type PlaybackWorker = Pick<Worker, "postMessage" | "terminate" | "onmessage" | "onerror" | "onmessageerror">;

type Frames = Extract<PlaybackResponse, { kind: "frames" }>;
type PendingRequest = { kind: "ready" } | { kind: "frames"; from: number; count: number };

interface WorkerReplayPlayerOptions {
  createWorker: () => PlaybackWorker;
  onFrame: (frame: ReplayFrame) => void;
  onStatus: (status: WorkerPlaybackStatus, failure: PlaybackFailure | null) => void;
  now?: () => number;
  scheduleFrame?: (callback: () => void) => () => void;
}

function scheduleFrame(callback: () => void): () => void {
  const id = requestAnimationFrame(callback);
  return () => cancelAnimationFrame(id);
}

/** Pace verified roots without decoding a recording or waiting on a worker in the UI. */
export class WorkerReplayPlayer {
  private worker: PlaybackWorker | null = null;
  private matchId: string | null = null;
  private generation = 0;
  private status: WorkerPlaybackStatus = "preparing";
  private baseline: ReplayFrame | null = null;
  private timeline: readonly number[] | null = null;
  private position = 0;
  private elapsedMs = 0;
  private playingSinceMs: number | null = null;
  private autoPlay = false;
  private cancelFrame: (() => void) | null = null;
  private watchdog: ReturnType<typeof setTimeout> | null = null;
  private pending: PendingRequest | null = null;
  private pausedFrames: Frames | null = null;

  constructor(private readonly options: WorkerReplayPlayerOptions) {}

  open(replay: RetainedReplay): void {
    if (this.matchId !== null || this.status !== "preparing") return;
    if (replay.completeness !== "complete") {
      this.fail("invalid");
      return;
    }
    this.matchId = replay.matchId;
    this.generation++;
    this.baseline = "initialState" in replay ? replay.initialState : null;
    try {
      const worker = this.options.createWorker();
      this.worker = worker;
      worker.onmessage = event => this.receive(event.data as PlaybackResponse);
      worker.onerror = event => {
        event.preventDefault();
        this.fail("worker");
      };
      worker.onmessageerror = () => this.fail("worker");
      this.send({ version: PLAYBACK_PROTOCOL_VERSION, generation: this.generation, matchId: replay.matchId,
        kind: "open", recording: "recordingBlob" in replay ? replay.recordingBlob : replay.recordingText,
        matchTimes: replay.matchTimes ?? null, durationMs: replay.capturedDurationMs }, { kind: "ready" });
    } catch {
      this.fail("worker");
    }
  }

  toggle(): void {
    if (this.status === "playing") this.pause();
    else if (this.status === "complete") this.restart(true);
    else if (this.status === "ready" || this.status === "paused") this.play();
  }

  restart(autoPlay = false): void {
    if (!this.matchId || !this.worker || this.status === "preparing" || this.status === "diverged") return;
    this.stopFrame();
    this.clearPending();
    this.pausedFrames = null;
    this.position = 0;
    this.elapsedMs = 0;
    this.playingSinceMs = null;
    this.autoPlay = autoPlay;
    this.generation++;
    if (this.baseline) this.options.onFrame(this.baseline);
    this.setStatus("preparing");
    this.send({ version: PLAYBACK_PROTOCOL_VERSION, matchId: this.matchId, generation: this.generation,
      kind: "restart" }, { kind: "ready" });
  }

  dispose(): void {
    this.status = "disposed";
    this.releaseWorker();
  }

  private now(): number {
    return this.options.now?.() ?? performance.now();
  }

  private setStatus(status: WorkerPlaybackStatus, failure: PlaybackFailure | null = null): void {
    this.status = status;
    this.options.onStatus(status, failure);
  }

  private play(): void {
    this.playingSinceMs = this.now();
    this.setStatus("playing");
    if (this.pausedFrames) {
      const frames = this.pausedFrames;
      this.pausedFrames = null;
      this.applyFrames(frames);
    }
    this.queueFrame();
  }

  private pause(): void {
    this.elapsedMs += Math.max(0, this.now() - (this.playingSinceMs ?? this.now()));
    this.playingSinceMs = null;
    this.stopFrame();
    this.setStatus("paused");
  }

  private queueFrame(): void {
    if (this.status !== "playing" || this.cancelFrame || this.pending) return;
    this.cancelFrame = (this.options.scheduleFrame ?? scheduleFrame)(() => {
      this.cancelFrame = null;
      this.advanceDue();
    });
  }

  private stopFrame(): void {
    this.cancelFrame?.();
    this.cancelFrame = null;
  }

  private advanceDue(): void {
    if (this.status !== "playing" || !this.timeline || !this.matchId || !this.baseline || this.pending) return;
    const due = this.elapsedMs + Math.max(0, this.now() - (this.playingSinceMs ?? this.now()));
    let count = 0;
    while (count < MAX_PLAYBACK_BATCH) {
      const time = this.timeline[this.position + count];
      if (time === undefined || time - this.baseline.matchTimeMs > due) break;
      count++;
    }
    if (count === 0) this.queueFrame();
    else this.send({ version: PLAYBACK_PROTOCOL_VERSION, matchId: this.matchId, generation: this.generation,
      kind: "advance", from: this.position, count }, { kind: "frames", from: this.position, count });
  }

  private send(message: PlaybackRequest, pending: PendingRequest): void {
    if (!this.worker) return;
    this.pending = pending;
    this.watchdog = setTimeout(() => this.fail("worker"), RESPONSE_TIMEOUT_MS);
    try {
      this.worker.postMessage(message);
    } catch {
      this.fail("worker");
    }
  }

  private receive(message: PlaybackResponse): void {
    if (!this.worker || !message || message.version !== PLAYBACK_PROTOCOL_VERSION ||
      message.matchId !== this.matchId || message.generation !== this.generation) return;
    if (message.kind === "failure") {
      this.fail(message.reason);
      return;
    }
    const pending = this.pending;
    this.clearPending();
    if (message.kind === "ready" && pending?.kind === "ready") {
      this.baseline = message.baseline;
      this.timeline = message.matchTimes;
      this.options.onFrame(message.baseline);
      this.setStatus("ready");
      if (this.autoPlay) this.play();
      return;
    }
    if (message.kind === "frames" && pending?.kind === "frames" && message.from === pending.from &&
      message.frames.length === pending.count) {
      if (this.status === "paused") this.pausedFrames = message;
      else {
        this.applyFrames(message);
        this.queueFrame();
      }
      return;
    }
    this.fail("worker");
  }

  private applyFrames(message: Frames): void {
    for (const frame of message.frames) {
      this.options.onFrame(frame);
      this.position++;
    }
    if (this.position === this.timeline?.length) {
      this.playingSinceMs = null;
      this.setStatus("complete");
    }
  }

  private clearPending(): void {
    if (this.watchdog !== null) clearTimeout(this.watchdog);
    this.watchdog = null;
    this.pending = null;
  }

  private releaseWorker(): void {
    this.stopFrame();
    this.clearPending();
    const worker = this.worker;
    this.worker = null;
    this.pausedFrames = this.baseline = this.timeline = null;
    this.playingSinceMs = null;
    if (worker) {
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      worker.terminate();
    }
  }

  private fail(reason: PlaybackFailure): void {
    if (this.status === "disposed" || this.status === "diverged") return;
    this.releaseWorker();
    this.setStatus("diverged", reason);
  }
}

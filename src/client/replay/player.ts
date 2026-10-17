import {
  createReplay,
  readRecording,
  type ActionSchema,
  type Child,
  type Definitions,
  type ReplayController,
  type ReplayStatus,
  type ViewContext,
} from "Rel3c";
import type { PlaybackStatus, StoredReplay } from "./types.js";

export type ReplayMountTarget = object;

export interface ReplayPlayerOptions<S extends object = any, D extends Definitions<S> = any> {
  storedReplay: StoredReplay;
  schema?: ActionSchema<S, D>;
  view?: (context: ViewContext<S, D>) => Child | void;
  target?: ReplayMountTarget | undefined;
  onStatusChange?: (status: PlaybackStatus, replayStatus: ReplayStatus | null) => void;
  stepIntervalMs?: number;
}

export class ReplayPlayer<S extends object = any, D extends Definitions<S> = any> {
  private readonly options: ReplayPlayerOptions<S, D>;
  private controller: ReplayController<S, D> | null = null;
  private playbackStatus: PlaybackStatus = "ready";
  private timerId: ReturnType<typeof setTimeout> | null = null;
  private rafId: number | null = null;
  private lastError: string | null = null;
  private target: ReplayMountTarget | null = null;

  constructor(options: ReplayPlayerOptions<S, D>) {
    this.options = options;
    if (options.target) {
      this.target = options.target;
    }
    this.initController();
  }

  private initController(): boolean {
    this.lastError = null;
    try {
      const readOptions = this.options.schema
        ? { schemaVersion: this.options.schema.version }
        : undefined;
      readRecording(this.options.storedReplay.recordingText, readOptions);

      if (this.options.schema) {
        if (this.options.view) {
          this.controller = createReplay({
            recording: this.options.storedReplay.recordingText,
            schema: this.options.schema,
            view: this.options.view,
          });
        } else {
          this.controller = createReplay({
            recording: this.options.storedReplay.recordingText,
            schema: this.options.schema,
          });
        }
      } else {
        this.controller = createReplay({
          recording: this.options.storedReplay.recordingText,
        }) as unknown as ReplayController<S, D>;
      }
      if (this.target && this.controller) {
        try {
          this.controller.app.mount(this.target as any);
        } catch {
          // Handled or already mounted
        }
      }
      this.playbackStatus = this.controller.status.status === "complete" ? "complete" : "ready";
      return true;
    } catch (err) {
      this.controller = null;
      this.playbackStatus = "diverged";
      this.lastError = err instanceof Error ? err.message : "Incompatible replay recording.";
      this.notifyStatus();
      return false;
    }
  }

  private notifyStatus(): void {
    if (this.options.onStatusChange) {
      this.options.onStatusChange(this.playbackStatus, this.controller ? this.controller.status : null);
    }
  }

  private scheduleNextStep(): void {
    if (this.playbackStatus !== "playing") return;

    if (typeof this.options.stepIntervalMs === "number" && this.options.stepIntervalMs > 0) {
      this.timerId = setTimeout(() => {
        this.stepPaced();
      }, this.options.stepIntervalMs);
      return;
    }

    const host = typeof globalThis !== "undefined"
      ? (globalThis as unknown as { requestAnimationFrame?: (cb: (time: number) => void) => number; cancelAnimationFrame?: (id: number) => void })
      : undefined;

    if (host && typeof host.requestAnimationFrame === "function") {
      this.rafId = host.requestAnimationFrame(() => {
        this.stepPaced();
      });
    } else {
      // In headless test environments without rAF
      this.timerId = setTimeout(() => {
        this.stepPaced();
      }, 16);
    }
  }

  private stepPaced(): void {
    if (this.playbackStatus !== "playing") return;
    this.step(1);
    if (this.playbackStatus === "playing") {
      this.scheduleNextStep();
    }
  }

  private stopDriver(): void {
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    const host = typeof globalThis !== "undefined"
      ? (globalThis as unknown as { cancelAnimationFrame?: (id: number) => void })
      : undefined;

    if (this.rafId !== null && host && typeof host.cancelAnimationFrame === "function") {
      host.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  getPlaybackStatus(): PlaybackStatus {
    return this.playbackStatus;
  }

  getReplayStatus(): ReplayStatus | null {
    return this.controller ? this.controller.status : null;
  }

  getController(): ReplayController<S, D> | null {
    return this.controller;
  }

  getLastError(): string | null {
    return this.lastError;
  }

  play(): PlaybackStatus {
    if (this.playbackStatus === "playing") return this.playbackStatus;
    if (this.playbackStatus === "disposed" || this.playbackStatus === "diverged") {
      return this.playbackStatus;
    }
    if (this.playbackStatus === "complete") {
      // If already at end, restart then play
      this.restart();
    }

    this.playbackStatus = "playing";
    this.notifyStatus();
    this.scheduleNextStep();
    return this.playbackStatus;
  }

  pause(): PlaybackStatus {
    if (this.playbackStatus !== "playing") return this.playbackStatus;
    this.stopDriver();
    this.playbackStatus = "paused";
    this.notifyStatus();
    return this.playbackStatus;
  }

  step(count = 1): PlaybackStatus {
    if (!this.controller || this.playbackStatus === "disposed" || this.playbackStatus === "diverged") {
      return this.playbackStatus;
    }

    const status = this.controller.step(count);
    if (status.status === "diverged" || status.divergence !== null) {
      this.stopDriver();
      this.playbackStatus = "diverged";
      this.lastError = status.divergence?.reason ? `Divergence: ${status.divergence.reason}` : "Replay diverged";
      this.notifyStatus();
      return this.playbackStatus;
    }

    if (status.status === "complete") {
      this.stopDriver();
      this.playbackStatus = "complete";
      this.notifyStatus();
      return this.playbackStatus;
    }

    this.notifyStatus();
    return this.playbackStatus;
  }

  mount(target: ReplayMountTarget): void {
    this.target = target;
    if (this.controller && !this.controller.app.mounted) {
      try {
        this.controller.app.mount(target as any);
      } catch {
        // Handled
      }
    }
  }

  isMounted(): boolean {
    return this.controller?.app.mounted ?? false;
  }

  restart(): PlaybackStatus {
    this.stopDriver();
    if (this.controller) {
      try {
        this.controller.dispose();
      } catch {
        // Ignored during restart cleanup
      }
      this.controller = null;
    }
    this.initController();
    this.notifyStatus();
    return this.playbackStatus;
  }

  dispose(): void {
    if (this.playbackStatus === "disposed") return;
    this.stopDriver();
    if (this.controller) {
      try {
        this.controller.dispose();
      } catch {
        // Ignored during dispose
      }
      this.controller = null;
    }
    this.target = null;
    this.playbackStatus = "disposed";
    this.notifyStatus();
  }
}

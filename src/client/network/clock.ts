import { isMilliseconds } from "../../shared/protocol/common.js";

// Approved browser clock alignment (TIMING.md): a four-timestamp exchange maps the
// browser's monotonic clock onto the server's monotonic session clock for display
// only. It never starts a match, advances match time, or changes a server deadline.
//
//   networkRoundTripMs = (t3 - t0) - (t2 - t1)
//   serverMinusBrowserOffsetMs = ((t1 - t0) + (t2 - t3)) / 2
//   estimatedServerTimeMs = browserNowMs + serverMinusBrowserOffsetMs

// Initial tuning choices from the Approved policy; profiling is still pending.
export const MAX_SAMPLES = 8;
export const SAMPLE_LIFETIME_MS = 30_000;
export const PROBE_TIMEOUT_MS = 2_000;
export const MIN_PROBE_SPACING_MS = 250;
export const INITIAL_SAMPLES = 5;
export const REFRESH_INTERVAL_MS = 5_000;

export type ClockSample = { t0: number; t1: number; t2: number; t3: number };
type Measurement = {
  roundTripMs: number;
  offsetMs: number;
  receivedAtMs: number;
};

// Unusable samples are rejected, never clamped into acceptance.
export function measureClockSample(sample: ClockSample): Measurement | undefined {
  const { t0, t1, t2, t3 } = sample;
  if (![t0, t1, t2, t3].every(isMilliseconds)) return undefined;
  if (t3 < t0 || t2 < t1) return undefined;
  const roundTripMs = t3 - t0 - (t2 - t1);
  if (roundTripMs < 0) return undefined;
  return {
    roundTripMs,
    offsetMs: (t1 - t0 + (t2 - t3)) / 2,
    receivedAtMs: t3,
  };
}

export function createClockEstimator() {
  let samples: Measurement[] = [];
  const evict = (browserNowMs: number) => {
    samples = samples.filter(
      (sample) => browserNowMs - sample.receivedAtMs <= SAMPLE_LIFETIME_MS,
    );
  };
  return {
    add(sample: ClockSample, browserNowMs: number): boolean {
      const measured = measureClockSample(sample);
      if (!measured) return false;
      samples.push(measured);
      evict(browserNowMs);
      // Latest eight valid samples only.
      if (samples.length > MAX_SAMPLES)
        samples = samples.slice(samples.length - MAX_SAMPLES);
      return true;
    },
    // Lowest measured round trip governs; the newest sample wins ties. Old
    // low-delay samples expire, so they cannot govern forever.
    serverTime(browserNowMs: number): number | null {
      evict(browserNowMs);
      let best: Measurement | undefined;
      for (const sample of samples)
        if (!best || sample.roundTripMs <= best.roundTripMs) best = sample;
      return best ? browserNowMs + best.offsetMs : null;
    },
    reset(): void {
      samples = [];
    },
    get size(): number {
      return samples.length;
    },
  };
}

type Timers = {
  set(callback: () => void, delayMs: number): unknown;
  clear(handle: unknown): void;
};
export type Visibility = {
  visible(): boolean;
  subscribe(listener: () => void): () => void;
};
export type ClockSyncDeps = {
  now: () => number;
  probe: () => { ok: true; requestId: string } | { ok: false };
  timers?: Timers | undefined;
  visibility?: Visibility | undefined;
};

const browserTimers: Timers = {
  set: (callback, delayMs) => setTimeout(callback, delayMs),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

// Orchestration outside Rel3c: timers, correlation, and the visible-tab rule live
// here; only a derived serializable countdown ever reaches application state.
export function createClockSync(deps: ClockSyncDeps) {
  const { now, probe } = deps;
  const timers = deps.timers ?? browserTimers;
  const estimator = createClockEstimator();
  let running = false;
  let initialSamples = 0;
  let timer: unknown;
  let outstanding:
    | { requestId: string; t0: number; timeout: unknown }
    | undefined;
  let lastSentAtMs = -Infinity;
  let unsubscribeVisibility: (() => void) | undefined;

  const visible = () => deps.visibility?.visible() ?? true;
  const cancelTimers = () => {
    if (timer !== undefined) timers.clear(timer);
    timer = undefined;
    if (outstanding) timers.clear(outstanding.timeout);
    outstanding = undefined;
  };
  // One outstanding probe at most, never a burst of missed ones: the next probe is
  // measured from the previous send, but never sooner than 250 ms after completion.
  const scheduleNext = () => {
    if (!running || !visible()) return;
    const interval =
      initialSamples < INITIAL_SAMPLES ? MIN_PROBE_SPACING_MS : REFRESH_INTERVAL_MS;
    const delay = Math.max(MIN_PROBE_SPACING_MS, lastSentAtMs + interval - now());
    timer = timers.set(sendProbe, delay);
  };
  const sendProbe = () => {
    timer = undefined;
    if (!running || !visible() || outstanding) return;
    const t0 = now();
    const result = probe();
    lastSentAtMs = t0;
    if (!result.ok) {
      scheduleNext();
      return;
    }
    const requestId = result.requestId;
    // A timed-out probe supplies no sample and never declares connection loss.
    const timeout = timers.set(() => {
      if (outstanding?.requestId !== requestId) return;
      outstanding = undefined;
      scheduleNext();
    }, PROBE_TIMEOUT_MS);
    outstanding = { requestId, t0, timeout };
  };
  const calibrate = () => {
    cancelTimers();
    estimator.reset();
    initialSamples = 0;
    lastSentAtMs = -Infinity;
    if (running && visible()) sendProbe();
  };
  const onVisibilityChange = () => {
    // Hidden tabs suspend probes. On return, samples spanning the hidden interval
    // are discarded and calibration starts over.
    if (visible()) calibrate();
    else {
      cancelTimers();
      estimator.reset();
    }
  };

  return {
    start(): void {
      if (running) return;
      running = true;
      unsubscribeVisibility = deps.visibility?.subscribe(onVisibilityChange);
      calibrate();
    },
    stop(): void {
      running = false;
      unsubscribeVisibility?.();
      unsubscribeVisibility = undefined;
      cancelTimers();
      estimator.reset();
    },
    // t3 is the browser time captured when the reply handler received the message.
    receive(
      requestId: string,
      receivedAtMs: number,
      sentAtMs: number,
      t3: number,
    ): boolean {
      // Late, duplicate, or uncorrelated replies can never become a sample.
      if (!running || outstanding?.requestId !== requestId) return false;
      const { t0, timeout } = outstanding;
      timers.clear(timeout);
      outstanding = undefined;
      const accepted = estimator.add(
        { t0, t1: receivedAtMs, t2: sentAtMs, t3 },
        t3,
      );
      if (accepted) initialSamples += 1;
      scheduleNext();
      return accepted;
    },
    // Estimated server session time, or null while synchronizing.
    serverTime(): number | null {
      return estimator.serverTime(now());
    },
  };
}

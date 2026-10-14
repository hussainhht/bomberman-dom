// Display-only countdown. The server publishes the deadline on its monotonic session
// clock and owns the transition; the browser only turns that deadline plus the
// estimated server time into a number. Reaching zero means "await the server's next
// phase", never starting or boarding locally.
export const COUNTDOWN_REFRESH_MS = 100;

export function remainingSeconds(deadlineMs: number, serverNowMs: number): number {
  return Math.max(0, Math.ceil((deadlineMs - serverNowMs) / 1000));
}

type TickerOptions = {
  deadlineMs: number;
  // Estimated server time, or null while the clock is still synchronizing.
  serverTimeMs: () => number | null;
  // Receives whole seconds remaining, or null when no usable estimate exists.
  publish: (seconds: number | null) => void;
  intervalMs?: number;
  setTimer?: (callback: () => void, delayMs: number) => unknown;
  clearTimer?: (handle: unknown) => void;
};

// One ticker per active deadline, owned by the caller's scope. `stop` is idempotent
// and must run on every exit (cancel, phase change, leaving the page, disposal).
export function createCountdownTicker(options: TickerOptions) {
  const {
    deadlineMs,
    serverTimeMs,
    publish,
    intervalMs = COUNTDOWN_REFRESH_MS,
    setTimer = (callback, delayMs) => setInterval(callback, delayMs),
    clearTimer = (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
  } = options;
  let live = true;
  // For an unchanged deadline, a clock-estimate correction can never lengthen the
  // visible countdown, so the server-time input only moves forward.
  let floorMs = -Infinity;
  const tick = () => {
    if (!live) return;
    const estimate = serverTimeMs();
    if (estimate === null) {
      publish(null);
      return;
    }
    floorMs = Math.max(floorMs, estimate);
    publish(remainingSeconds(deadlineMs, floorMs));
  };
  const handle = setTimer(tick, intervalMs);
  return {
    tick,
    stop(): void {
      if (!live) return;
      live = false;
      clearTimer(handle);
    },
  };
}

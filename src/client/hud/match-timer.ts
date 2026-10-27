/** Exact remaining logical milliseconds; the caller owns time and configuration. */
export function remainingMatchTimeMs(matchTimeMs: number, matchLimitMs: number): number {
  requireFiniteNumber(matchTimeMs, "matchTimeMs");
  requireFiniteNumber(matchLimitMs, "matchLimitMs");
  if (matchTimeMs < 0) throw new RangeError("matchTimeMs must be nonnegative");
  if (matchLimitMs <= 0) throw new RangeError("matchLimitMs must be positive");
  return Math.max(0, matchLimitMs - matchTimeMs);
}

/**
 * Format caller-selected whole seconds as ASCII MM:SS (at least two minute digits).
 * This does not select how fractional remaining milliseconds become whole seconds.
 */
export function formatMatchTimeSeconds(wholeSeconds: number): string {
  requireFiniteNumber(wholeSeconds, "wholeSeconds");
  if (!Number.isSafeInteger(wholeSeconds) || wholeSeconds < 0) {
    throw new RangeError("wholeSeconds must be a nonnegative safe integer");
  }
  const minutes = Math.floor(wholeSeconds / 60);
  const seconds = wholeSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/** Approved display policy: round positive remaining time up to whole seconds. */
export function formatRemainingMatchTime(matchTimeMs: number, matchLimitMs: number): string {
  const remainingMs = remainingMatchTimeMs(matchTimeMs, matchLimitMs);
  // Keep positive subnormal milliseconds visible even if division underflows to 0.
  const wholeSeconds = remainingMs > 0 ? Math.max(1, Math.ceil(remainingMs / 1000)) : 0;
  return formatMatchTimeSeconds(wholeSeconds);
}

function requireFiniteNumber(value: number, name: string): void {
  if (typeof value !== "number") throw new TypeError(`${name} must be a number`);
  if (!Number.isFinite(value)) throw new RangeError(`${name} must be finite`);
}

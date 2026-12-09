// Display-only countdown. The server publishes the deadline on its monotonic session
// clock and owns the transition; the browser only turns that deadline plus the
// estimated server time into a number. Reaching zero means "await the server's next
// phase", never starting or boarding locally.
export function remainingSeconds(deadlineMs: number, serverNowMs: number): number {
  return Math.max(0, Math.ceil((deadlineMs - serverNowMs) / 1000));
}

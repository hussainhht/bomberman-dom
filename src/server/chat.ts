// One bucket per connection, shared across room/screen changes. No timers or
// ambient clocks: callers supply server-process monotonic receipt time.
export type ChatAllowance = {
  allowance(nowMs: number): number;
  spend(nowMs: number): boolean;
};

export function createChatAllowance(): ChatAllowance {
  // Store allowance in refill milliseconds to avoid rounding one full token
  // down after repeated fractional refills (e.g. 1999 ms then 1 ms).
  let creditMs = 6000;
  let lastMs: number | undefined;
  return {
    allowance(nowMs: number): number {
      if (!Number.isFinite(nowMs)) return 0;
      const at = Math.max(lastMs ?? nowMs, nowMs);
      const currentCredit = Math.min(6000, creditMs + at - (lastMs ?? at));
      return Math.min(3, currentCredit / 2000);
    },
    spend(nowMs: number): boolean {
      if (!Number.isFinite(nowMs)) return false;
      const at = Math.max(lastMs ?? nowMs, nowMs);
      creditMs = Math.min(6000, creditMs + at - (lastMs ?? at));
      lastMs = at;
      if (creditMs < 2000) return false;
      creditMs -= 2000;
      return true;
    },
  };
}

export function checkChatAllowance(allowance: ChatAllowance, nowMs: number): boolean {
  return allowance.spend(nowMs);
}

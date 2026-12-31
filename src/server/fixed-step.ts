import { STEP_INTERVAL_MS } from "../game/match.js";

export const MAX_BACKLOG_STEPS = 60;
export const MAX_STEPS_PER_ROOM_PER_PASS = 5;
export const PASS_WORK_BUDGET_MS = 5;

export type StepInterval = { startMs: number; endMs: number };
type PendingSteps = { pendingSteps: number; discardedSteps: number };

// The cursor includes discarded wall intervals. Its owner separately counts
// executed logical steps, so dropping debt cannot advance the game clock.
export function createFixedStepTimeline(startedAtMs: number, intervalMs = STEP_INTERVAL_MS) {
  let cursor = 0;
  const boundary = (index: number) => startedAtMs + index * intervalMs;

  function pendingSteps(nowMs: number): number {
    let due = Math.max(cursor, Math.floor((nowMs - startedAtMs) / intervalMs));
    // Correct a floating-point quotient at an exact boundary using the same
    // indexed deadline that the wakeup and input-ordering code use.
    if (boundary(due + 1) <= nowMs) due++;
    if (due > cursor && boundary(due) > nowMs) due--;
    return due - cursor;
  }

  return {
    pendingSteps,
    nextDueAtMs: () => boundary(cursor + 1),
    capBacklog(nowMs: number): PendingSteps {
      const due = pendingSteps(nowMs);
      const discardedSteps = Math.max(0, due - MAX_BACKLOG_STEPS);
      cursor += discardedSteps;
      return { pendingSteps: due - discardedSteps, discardedSteps };
    },
    takeStep(): StepInterval {
      const startMs = boundary(cursor);
      return { startMs, endMs: boundary(++cursor) };
    },
  };
}

export type FixedStepRoom = {
  nextDueAtMs(): number;
  pendingSteps(nowMs: number): number;
  beginPass(nowMs: number): PendingSteps;
  step(nowMs: number, catchingUp: boolean): void;
};

// One scheduler per server. Limit both rounds and elapsed work before yielding
// so another room or the transport can make progress between catch-up batches.
export function createFixedStepDriver({
  nowMs = () => performance.now(), workMs = () => performance.now(), autoSchedule = true,
}: { nowMs?: () => number; workMs?: () => number; autoSchedule?: boolean } = {}) {
  const rooms = new Set<FixedStepRoom>();
  let cancelWakeup: (() => void) | undefined;
  let wakeupAtMs = Infinity;
  let rotation = 0;
  let disposed = false;
  const stats = {
    passes: 0, executedSteps: 0, catchUpSteps: 0, budgetYields: 0, stepLimitYields: 0,
    overloadEvents: 0, discardedSteps: 0, peakPendingStepsPerRoom: 0,
  };

  function runPass(): void {
    if (rooms.size === 0) return;
    const now = nowMs();
    const workStarted = workMs();
    const active = [...rooms];
    const first = rotation++ % active.length;
    active.push(...active.splice(0, first));
    stats.passes++;

    const due = active.map(room => {
      const pending = room.beginPass(now);
      if (pending.discardedSteps) stats.overloadEvents++;
      stats.discardedSteps += pending.discardedSteps;
      stats.peakPendingStepsPerRoom = Math.max(stats.peakPendingStepsPerRoom, pending.pendingSteps);
      return { room, remaining: pending.pendingSteps, catchingUp: pending.pendingSteps > 1 };
    });

    for (let round = 0; round < MAX_STEPS_PER_ROOM_PER_PASS; round++) {
      let progressed = false;
      for (const entry of due) {
        if (!entry.remaining || !rooms.has(entry.room)) continue;
        entry.room.step(now, entry.catchingUp);
        entry.remaining--;
        progressed = true;
        stats.executedSteps++;
        if (entry.catchingUp) stats.catchUpSteps++;
        if (workMs() - workStarted >= PASS_WORK_BUDGET_MS) {
          stats.budgetYields++;
          return;
        }
      }
      if (!progressed) return;
    }
    if (due.some(entry => entry.remaining && rooms.has(entry.room))) stats.stepLimitYields++;
  }

  function schedule(): void {
    if (!autoSchedule || disposed || rooms.size === 0) return;
    let nextDue = Infinity;
    for (const room of rooms) nextDue = Math.min(nextDue, room.nextDueAtMs());
    if (nextDue >= wakeupAtMs) return;
    const now = nowMs();
    cancelWakeup?.();
    wakeupAtMs = nextDue;
    const wake = () => {
      cancelWakeup = undefined;
      wakeupAtMs = Infinity;
      runPass();
      schedule();
    };
    if (nextDue <= now) {
      const immediate = setImmediate(wake);
      immediate.unref();
      cancelWakeup = () => clearImmediate(immediate);
    } else {
      const timer = setTimeout(wake, Math.ceil(nextDue - now));
      timer.unref();
      cancelWakeup = () => clearTimeout(timer);
    }
  }

  function clearWakeup(): void {
    cancelWakeup?.();
    cancelWakeup = undefined;
    wakeupAtMs = Infinity;
  }

  return {
    add(room: FixedStepRoom): void {
      if (disposed) return;
      rooms.add(room);
      schedule();
    },
    remove(room: FixedStepRoom): void {
      rooms.delete(room);
      if (!rooms.size) clearWakeup();
    },
    reschedule: schedule,
    runPass,
    statistics() {
      const now = nowMs();
      let pendingSteps = 0;
      for (const room of rooms) pendingSteps += room.pendingSteps(now);
      return { ...stats, pendingSteps, activeRooms: rooms.size };
    },
    dispose(): void {
      disposed = true;
      clearWakeup();
      rooms.clear();
    },
  };
}

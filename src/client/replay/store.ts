import type { RetainedReplay, StoredReplay, ReplayAvailability } from "./types.js";

/**
 * Session-scoped in-memory replay store.
 *
 * Rules:
 * - Retains at most one current capture/partial prefix plus the previous complete recording.
 * - Only a verified complete new match replaces the previous complete recording.
 * - Preserves the recording across room membership changes, server room expiry (60s),
 *   disconnects, and post-match Leave.
 * - Releases partial prefix on next match capture or explicit reset.
 */
let latestCompleteReplay: RetainedReplay | null = null;
let currentPartialReplay: StoredReplay | null = null;

export const replayStore = {
  saveReplay(replay: RetainedReplay): void {
    if (replay.completeness === "complete") {
      latestCompleteReplay = replay;
      currentPartialReplay = null;
    } else {
      currentPartialReplay = replay;
    }
  },

  getLatestCompleteReplay(): RetainedReplay | null {
    return latestCompleteReplay;
  },

  getCompleteReplay(matchId: string | null): RetainedReplay | null {
    return latestCompleteReplay?.matchId === matchId ? latestCompleteReplay : null;
  },

  getCurrentPartialReplay(): StoredReplay | null {
    return currentPartialReplay;
  },

  getActiveReplay(): RetainedReplay | null {
    return currentPartialReplay ?? latestCompleteReplay;
  },

  getAvailability(): ReplayAvailability {
    const replay = currentPartialReplay ?? latestCompleteReplay;
    if (!replay) {
      return {
        available: false,
        isPartial: false,
        completeness: null,
        reason: "missing-start",
        replay: null,
      };
    }
    const isPartial = replay.completeness === "incomplete";
    return {
      available: true,
      isPartial,
      completeness: replay.completeness,
      reason: replay.reason,
      replay,
    };
  },

  clearCurrentPartial(): void {
    currentPartialReplay = null;
  },

  clearAll(): void {
    latestCompleteReplay = null;
    currentPartialReplay = null;
  },
};

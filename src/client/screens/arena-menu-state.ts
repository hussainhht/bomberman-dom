import type { BindingSlot } from "../input/settings.js";

export type ArenaMenuPage = "main" | "settings" | "instructions" | "leave" | null;

export interface ArenaMenuState {
  page: ArenaMenuPage;
  capture: BindingSlot | null;
  error: string | null;
}

export interface PauseMenuState {
  phase: "running" | "voting" | "paused" | "countdown";
  requesterName: string;
  seconds: number;
  accepted: number;
  eligible: number;
  canVote: boolean;
  canRequest: boolean;
  canResume: boolean;
  notice: string | null;
}

export function initialArenaMenu(): ArenaMenuState {
  return { page: null, capture: null, error: null };
}

export function initialPauseMenu(): PauseMenuState {
  return {
    phase: "running", requesterName: "", seconds: 0, accepted: 0, eligible: 0,
    canVote: false, canRequest: false, canResume: false, notice: null,
  };
}

export function isGameplayPaused(pause: PauseMenuState): boolean {
  return pause.phase === "paused" || pause.phase === "countdown";
}

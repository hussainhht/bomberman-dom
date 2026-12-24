// The two ways to play. A mode belongs to one room; the server stores it,
// validates every change and locks it when the countdown starts.
export const GAME_MODES = ["classic", "bad_blood"] as const;
export type GameMode = (typeof GAME_MODES)[number];
/** Used when the countdown begins before the host has chosen. */
export const DEFAULT_GAME_MODE: GameMode = GAME_MODES[0];
export const GAME_MODE_LABELS: Record<GameMode, string> = {
  classic: "Classic",
  bad_blood: "Bad Blood",
};
export const GAME_MODE_TAGLINES: Record<GameMode, string> = {
  classic: "Bombs, crates, nerve.",
  bad_blood: "Everyone brings a signature move.",
};
export const isGameMode = (value: unknown): value is GameMode =>
  GAME_MODES.some(mode => mode === value);

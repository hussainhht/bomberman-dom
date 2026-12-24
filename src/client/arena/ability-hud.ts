import { abilityForCharacter, type AbilityId, type PlayerAbilityState } from "../../shared/abilities.js";

export type AbilityPhase = "cooling" | "ready" | "armed" | "active" | "spent" | "out";

/** What the ability button shows. Changes only when something visible does. */
export interface AbilityHudState {
  id: AbilityId;
  phase: AbilityPhase;
  /** Whole seconds until ready. */
  seconds: number;
  usesLeft: number | null;
  /** The dial is one CSS animation, started partway through when needed. */
  cooldownMs: number;
  elapsedMs: number;
  /** Changes with every new cooldown, to restart the dial. */
  cycle: number;
}

export function readAbilityHud(
  player: { characterId: string; eliminated: boolean; lives: number; ability?: Readonly<PlayerAbilityState> | undefined } | undefined,
  matchTimeMs: number,
): AbilityHudState | null {
  const ability = player?.ability;
  if (!player || !ability) return null;
  const left = Math.max(0, ability.readyAtMs - matchTimeMs);
  const phase: AbilityPhase = player.eliminated || player.lives <= 0 ? "out"
    : ability.armedBombId ? "armed"
    : ability.hasteUntilMs > matchTimeMs || ability.surgeUntilMs > matchTimeMs ? "active"
    : ability.usesLeft === 0 ? "spent"
    : left > 0 ? "cooling" : "ready";
  return {
    id: abilityForCharacter(player.characterId).id, phase, seconds: Math.ceil(left / 1_000), usesLeft: ability.usesLeft,
    cooldownMs: ability.cooldownMs, elapsedMs: ability.cooldownMs - left, cycle: ability.readyAtMs,
  };
}

/** `elapsedMs` moves every frame, so it never counts as a change on its own. */
export const sameAbilityHud = (a: AbilityHudState | null, b: AbilityHudState | null): boolean =>
  a === b || (a !== null && b !== null && a.id === b.id && a.phase === b.phase && a.seconds === b.seconds
    && a.usesLeft === b.usesLeft && a.cycle === b.cycle);

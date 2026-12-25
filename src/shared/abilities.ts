import type { CharacterId } from "./constants.js";

// One signature ability per character, played only in Bad Blood. The rules, the
// HUD, bots and Help all read this table, so their numbers cannot disagree.
// Effects are implemented in src/game/abilities.ts.
export const ABILITY_IDS = [
  "remote_reaction", "full_send", "quiet_cleanup", "search_warrant",
  "house_special", "fine_print", "blowout", "frozen_assets",
] as const;
export type AbilityId = (typeof ABILITY_IDS)[number];

export interface AbilityDefinition {
  id: AbilityId;
  characterId: CharacterId;
  name: string;
  /** Short 2-4 word HUD cue shown next to the ability button. */
  cue: string;
  /** What it does, in one plain sentence. */
  summary: string;
  /** How everyone else answers it. */
  counter: string;
  cooldownMs: number;
  /** How long the effect lasts. Zero for an instant effect. */
  durationMs: number;
  /** Uses per match, or null when only the cooldown limits it. */
  maxUses: number | null;
  /** Relative to the asset root, which differs between the two builds. */
  icon: string;
}

/** Nobody can open a match with an ability. */
export const ABILITY_OPENING_DELAY_MS = 3_000;

export const ABILITY_TUNING = {
  remoteFuseMs: 6_000,
  remoteArmMs: 400,
  hasteFactor: 1.4,
  defuseRadius: 2.5,
  warrantRadius: 3.5,
  blowoutRangeBonus: 2,
  deliveryReach: 3,
  deliveryDelayMs: 1_500,
  slowRadius: 4,
  slowFactor: 0.6,
  /** Counted from the hit, so one opponent is never slowed back to back. */
  slowImmunityMs: 6_000,
} as const;

const icon = (id: AbilityId) => `abilities/${id}.svg`;

export const ABILITIES: Record<AbilityId, AbilityDefinition> = {
  remote_reaction: {
    id: "remote_reaction", characterId: "walter_white", name: "Remote Reaction",
    cue: "Remote detonate bomb",
    summary: "Plant a bomb with a six-second fuse, then press again to set it off early.",
    counter: "Its red light gives it away. Any other blast sets it off too.",
    cooldownMs: 12_000, durationMs: ABILITY_TUNING.remoteFuseMs, maxUses: null, icon: icon("remote_reaction"),
  },
  full_send: {
    id: "full_send", characterId: "jesse_s1", name: "Full Send",
    cue: "+40% speed burst",
    summary: "Sprint 40% faster for a few seconds.",
    counter: "Bombs still block the way. Close the corridor before the sprint starts.",
    cooldownMs: 12_000, durationMs: 2_500, maxUses: null, icon: icon("full_send"),
  },
  quiet_cleanup: {
    id: "quiet_cleanup", characterId: "mike", name: "Quiet Cleanup",
    cue: "Defuse nearest bomb",
    summary: "Take the nearest bomb off the board before it blows.",
    counter: "It removes one bomb. Bring two.",
    cooldownMs: 14_000, durationMs: 0, maxUses: null, icon: icon("quiet_cleanup"),
  },
  search_warrant: {
    id: "search_warrant", characterId: "hank", name: "Search Warrant",
    cue: "Reveal & open crate",
    summary: "Show what nearby crates hide, and break open the closest good one.",
    counter: "Everyone sees the markers. Get there first.",
    cooldownMs: 16_000, durationMs: 8_000, maxUses: null, icon: icon("search_warrant"),
  },
  house_special: {
    id: "house_special", characterId: "gus_fring", name: "House Special",
    cue: "Drop a fake bomb",
    summary: "Leave a fake bomb. It blocks the way like a real one, then ends in smoke.",
    counter: "The bomb count on the player card doesn't change for a fake.",
    cooldownMs: 9_000, durationMs: 3_000, maxUses: null, icon: icon("house_special"),
  },
  fine_print: {
    id: "fine_print", characterId: "saul_goodman", name: "Fine Print",
    cue: "Call in an upgrade",
    summary: "Call in the upgrade you need most. It lands a few tiles ahead.",
    counter: "Anyone can take it, and any blast burns it.",
    cooldownMs: 18_000, durationMs: ABILITY_TUNING.deliveryDelayMs, maxUses: 3, icon: icon("fine_print"),
  },
  blowout: {
    id: "blowout", characterId: "tuco", name: "Blowout",
    cue: "+2 range & pierce",
    summary: "The next bomb reaches two tiles further and burns through a crate.",
    counter: "The red glow lasts until the bomb is down. Back away in time.",
    cooldownMs: 14_000, durationMs: 6_000, maxUses: null, icon: icon("blowout"),
  },
  frozen_assets: {
    id: "frozen_assets", characterId: "skyler_white", name: "Frozen Assets",
    cue: "Slow nearest foe",
    summary: "Slow the nearest opponent by 40% for a moment.",
    counter: "Stay four tiles away. A fresh hit can't be frozen again right after.",
    cooldownMs: 13_000, durationMs: 2_500, maxUses: null, icon: icon("frozen_assets"),
  },
};

const byCharacter = new Map(Object.values(ABILITIES).map(ability => [ability.characterId as string, ability]));

/** The live roster always has one; unknown ids fall back to the first character. */
export function abilityForCharacter(characterId: string): AbilityDefinition {
  return byCharacter.get(characterId) ?? ABILITIES.remote_reaction;
}
export const isAbilityId = (value: unknown): value is AbilityId => ABILITY_IDS.some(id => id === value);

/** Ability timing on a player's record. Absent in Classic. All times are match time. */
export interface PlayerAbilityState {
  readyAtMs: number;
  /** Length of the running cooldown, for the HUD's dial. */
  cooldownMs: number;
  usesLeft: number | null;
  /** A planted remote bomb waiting for its second press. */
  armedBombId: string | null;
  hasteUntilMs: number;
  surgeUntilMs: number;
  slowUntilMs: number;
  slowImmuneUntilMs: number;
}

export const ABILITY_EFFECT_KINDS = ["activate", "defuse", "evidence", "smoke", "delivery", "frost"] as const;
export type AbilityEffectKind = (typeof ABILITY_EFFECT_KINDS)[number];

/** A short-lived mark on the board. `x`/`y` name a cell. */
export interface AbilityEffectRecord {
  id: string;
  kind: AbilityEffectKind;
  ownerPlayerId: string;
  x: number;
  y: number;
  startedAtMs: number;
  endsAtMs: number;
  targetPlayerId?: string | undefined;
  /** What an evidence marker or delivery contains. */
  pickup?: "bomb_capacity" | "flame_range" | "speed" | "poison" | undefined;
}

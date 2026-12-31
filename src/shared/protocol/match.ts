import type { Direction, Heading, Point } from "../../game/movement-compat.js";
import type { AbilityEffectRecord, PlayerAbilityState } from "../abilities.js";
import type { GameMode } from "../game-mode.js";
import type { StandingRecord } from "../standings.js";

// What game:start, game:update and game:end carry. The rules produce these records,
// the server sends them, and live play, solo games and replays read them.

export interface AuthoritativePlayerRecord {
  id: string;
  nickname: string;
  characterId: string;
  appearance: "walter" | "jesse" | "hank" | "gus" | "mike" | "saul" | "tuco" | "skyler";
  x: number;
  y: number;
  facing: "up" | "down" | "left" | "right";
  lives: number;
  eliminated: boolean;
  protectedUntilMs: number;
  bombCapacity: number;
  placedBombs: number;
  flameRange: number;
  speedTilesPerSecond: number;
  speedLevel: number;
  /** Logical time when a collected poison debuff ends. Movement uses the reduced speed until then. */
  poisonUntilMs?: number | undefined;
  /** Upgrades actually gained, so a death can return one of them. */
  collectedUpgrades?: ("bomb_capacity" | "flame_range" | "speed")[] | undefined;
  ackSeq?: number | undefined;
  bombExitAllowances?: string[] | undefined;
  lastTravelDirection?: Heading | "none" | undefined;
  lastRequestedDirection?: Direction | undefined;
  turnBufferMs?: number | undefined;
  path?: Point[] | undefined;
  /** Bad Blood only. Classic records never carry it. */
  ability?: PlayerAbilityState | undefined;
}

export interface AuthoritativeBombRecord {
  id: string;
  ownerPlayerId: string;
  x: number;
  y: number;
  placedAtMs: number;
  explodeAtMs: number;
  range: number;
  /** Placed bombs do not move. Rain bombs use the same stationary placement. */
  stationary?: boolean;
  source?: "player" | "rain";
  /** Bad Blood only: a remote charge, or a longer blast. Fakes are never labelled. */
  variant?: "remote" | "blowout" | undefined;
}

export interface AuthoritativeWarningRecord {
  id: string;
  x: number;
  y: number;
  warnAtMs: number;
  detonateAtMs: number;
}

export interface AuthoritativeFlameRecord {
  id: string;
  cells: { x: number; y: number }[];
  startedAtMs: number;
  endsAtMs: number;
}

export interface AuthoritativePickupRecord {
  id: string;
  x: number;
  y: number;
  kind: "bomb_capacity" | "flame_range" | "speed" | "poison";
  /** Cosmetic only. Both skins grant +1 bomb capacity. */
  skin?: "meth" | "fulminated_mercury" | undefined;
}

export interface AuthoritativeOutcomeRecord {
  kind: "winner" | "draw";
  winnerPlayerId: string | null;
  reason: "last_player_standing" | "no_survivors" | "time_limit" | "only_bots_left";
  endedAtMatchTimeMs: number;
  /** Final ranking, first place first. Older recordings lack it. */
  standings?: readonly Readonly<StandingRecord>[] | undefined;
}

export interface AuthoritativeTransition {
  kind: "detonation" | "block_destroyed" | "pickup_spawned" | "pickup_collected";
  matchTimeMs: number;
  bombId?: string | undefined;
  blockId?: string | undefined;
  pickupId?: string | undefined;
  flameCells?: { x: number; y: number }[] | undefined;
}

export interface MatchStateRecord {
  players: Record<string, AuthoritativePlayerRecord>;
  blocks?: Record<string, { x: number; y: number }>;
  bombs?: Record<string, AuthoritativeBombRecord>;
  flames?: Record<string, AuthoritativeFlameRecord>;
  powerups?: Record<string, AuthoritativePickupRecord>;
  warnings?: Record<string, AuthoritativeWarningRecord>;
  effects?: Record<string, AbilityEffectRecord>;
  outcome?: AuthoritativeOutcomeRecord | null;
}

export interface GameStartPayload {
  rulesVersion?: string;
  gameMode?: GameMode;
  map: {
    settingId: string;
    columns: number;
    rows: number;
    walls: string[];
    blocks?: Record<string, { x: number; y: number }>;
  };
  state: MatchStateRecord;
}

export interface GameUpdatePayload {
  state: MatchStateRecord;
  transitions?: AuthoritativeTransition[] | undefined;
}

export interface GameEndPayload {
  state: MatchStateRecord & { outcome: AuthoritativeOutcomeRecord };
  transitions?: AuthoritativeTransition[] | undefined;
}

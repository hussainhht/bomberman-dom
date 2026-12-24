import { pieceVariant } from "./piece-variant.js";
import { cellCenter } from "./geometry.js";
import { createFixture, samplePlayers, type FixtureEntity, type FixtureMode, type FixturePlayer, type FixtureUpgrades, DEFAULT_FIXTURE_UPGRADES } from "./fixture.js";
import type { Point } from "./geometry.js";
import type { AbilityEffectKind } from "../../shared/abilities.js";

// Local display examples, NOT wire/entity schemas or authoritative rule state.
// Positions below are already-normalized cell centers; the renderer adds no .5.
/** `urgent` marks the last moments of the confirmed fuse. Display only. */
export interface FixtureBomb extends Point {
  id: string; kind: "bomb"; urgent?: boolean;
  variant?: "remote" | "blowout";
  /** Set only on the screen of the player who left it. Everyone else sees a bomb. */
  ownFake?: boolean;
}
/** A short mark left by a signature ability. Cosmetic. */
export interface FixtureEffect extends Point { id: string; kind: "effect"; effect: AbilityEffectKind; pickup?: FixturePickupType }
export interface FixtureFlame extends Point { id: string; kind: "flame" }
export type FixturePickupType = "bomb_capacity" | "flame_range" | "speed" | "poison";
export type PickupSkin = "meth" | "fulminated_mercury";
export interface FixturePickup extends Point { id: string; kind: "pickup"; pickup: FixturePickupType; skin?: PickupSkin }
export interface FixtureWarning extends Point { id: string; kind: "warning" }
export type FixtureCombatEntity = FixtureBomb | FixtureFlame | FixturePickup | FixtureWarning | FixtureEffect;
export interface FixtureLifeSample { id: string; lives: number; protected: boolean; eliminated: boolean; upgrades?: FixtureUpgrades | undefined }
export interface FixtureCombatSample {
  entities: FixtureCombatEntity[];
  removedBlockIds: string[];
  players: FixtureLifeSample[];
}
/** Fuse time left when a placed bomb switches to its warning look. */
export const URGENT_FUSE_MS = 700;

export const COMBAT_STAGES = [
  { title: "Ready", detail: "Three lives. Initial upgrades: 0/1 bombs, range 1, speed 0." },
  { title: "Placed bombs", detail: "Two supplied bombs. Space sends mock intentions only. Placed bombs: 1/1." },
  { title: "Hazard cells + hit", detail: "Supplied flames; block 7,3 removed. Walter: 2 lives + protection. Bombs detonated: 0/1." },
  { title: "Pickups", detail: "Flames absent. Three supplied pickups. Walter: protection off." },
  { title: "Eliminated + upgrades", detail: "Jesse: 0 lives + eliminated. Walter collected all 3 upgrades: 0/2 bombs, range 2, speed +15%." },
] as const;
export type CombatStage = 0 | 1 | 2 | 3 | 4;

export const PICKUP_LABELS: Record<FixturePickupType, string> = {
  bomb_capacity: "Fulminated Mercury · Bomb capacity", flame_range: "Chili P · Flame range", speed: "Blue Crystal · Speed", poison: "Lily of the Valley · Poison",
};
export const PICKUP_GLYPHS: Record<FixturePickupType, string> = {
  bomb_capacity: "B+", flame_range: "R+", speed: "S↑", poison: "☠",
};

export function combatEntityClass(entity: {
  kind: string;
  appearance?: string;
  protected?: boolean;
  poisoned?: boolean;
  eliminated?: boolean;
  pickup?: FixturePickupType;
  skin?: PickupSkin;
  urgent?: boolean;
  variant?: string;
  ownFake?: boolean;
  effect?: string;
  hasted?: boolean;
  slowed?: boolean;
  surging?: boolean;
  x?: number;
  y?: number;
}): string {
  if (entity.kind === "player") {
    return `entity player ${entity.appearance ?? ""}${entity.protected ? " protected" : ""}${entity.poisoned ? " poisoned" : ""}${entity.eliminated ? " eliminated" : ""}${entity.hasted ? " hasted" : ""}${entity.slowed ? " slowed" : ""}${entity.surging ? " surging" : ""}`;
  }
  if (entity.kind === "block" && entity.x !== undefined && entity.y !== undefined) {
    return `entity obstacle block look-${pieceVariant(Math.floor(entity.x), Math.floor(entity.y))}`;
  }
  if (entity.kind === "wall" || entity.kind === "block") return `entity obstacle ${entity.kind}`;
  if (entity.kind === "pickup" && entity.pickup) {
    const skin = entity.skin === "meth" ? " skin-meth" : "";
    return `entity combat-entity pickup ${entity.pickup}${skin}`;
  }
  if (entity.kind === "warning") return "entity combat-entity warning";
  if (entity.kind === "bomb") return `entity combat-entity bomb stationary${entity.urgent ? " urgent" : ""}${entity.variant ? ` variant-${entity.variant}` : ""}${entity.ownFake ? " own-fake" : ""}`;
  if (entity.kind === "effect") return `entity ability-effect effect-${entity.effect}${entity.pickup ? ` holds-${entity.pickup}` : ""}`;
  return `entity combat-entity ${entity.kind}`;
}

export function combatSample(stage: CombatStage, mode: FixtureMode, crowded: boolean): FixtureCombatSample {
  // Every list/status is hand supplied. No blast, collision, drop, damage,
  // collection or expiration calculation. Advancing a stage is never a tick.
  const firstBomb = mode === "four" && crowded ? [5, 5] as const : [2, 1] as const;
  const flameCells = mode === "four" && crowded
    ? [[5, 5], [4, 5], [5, 4], [5, 6], [7, 4], [6, 4], [8, 4], [7, 3], [7, 5]] as const
    : [[2, 1], [1, 1], [3, 1], [2, 2], [7, 4], [6, 4], [8, 4], [7, 3], [7, 5]] as const;
  let entities: FixtureCombatEntity[] = [];
  if (stage === 1) entities = [
    { id: "sample-bomb-corner", kind: "bomb", ...cellCenter(firstBomb[0], firstBomb[1]) },
    { id: "sample-bomb-block", kind: "bomb", ...cellCenter(7, 4) },
  ];
  if (stage === 2) entities = flameCells.map(([column, row]) => ({
    id: `sample-flame-${column}-${row}`, kind: "flame", ...cellCenter(column, row),
  }));
  if (stage === 3) entities = [
    { id: "sample-pickup-capacity", kind: "pickup", pickup: "bomb_capacity", ...cellCenter(7, 3) },
    { id: "sample-pickup-range", kind: "pickup", pickup: "flame_range", ...cellCenter(2, 2) },
    { id: "sample-pickup-speed", kind: "pickup", pickup: "speed", ...cellCenter(9, 7) },
  ];
  const walter = [3, 3, 2, 2, 2][stage]!;
  const jesse = [3, 3, 3, 3, 0][stage]!;
  return {
    entities, removedBlockIds: stage >= 2 ? ["block-7-3"] : [],
    players: samplePlayers(false, mode).map(player => {
      const isWalter = player.appearance === "walter";
      const isJesse = player.appearance === "jesse";
      let upgrades: FixtureUpgrades = { ...DEFAULT_FIXTURE_UPGRADES };
      if (stage === 1 && (isWalter || isJesse)) {
        upgrades = { ...DEFAULT_FIXTURE_UPGRADES, placedBombs: 1 };
      } else if (stage === 4 && isWalter) {
        upgrades = { bombCapacity: 2, placedBombs: 0, flameRange: 2, speedLevel: 1 };
      }
      return {
        id: player.id,
        lives: isWalter ? walter : isJesse ? jesse : 3,
        protected: stage === 2 && isWalter,
        eliminated: stage === 4 && isJesse,
        upgrades,
      };
    }),
  };
}

export function applyCombatSample(base: readonly FixtureEntity[], sample: Readonly<FixtureCombatSample>): FixtureEntity[] {
  const statuses = new Map(sample.players.map(player => [player.id, player]));
  // Own all nested values, including caller-owned label offsets. Expired sample
  // hazards/pickups are removed, never appended to a retained effect history.
  const entities = base.filter(entity => entity.kind === "player" || entity.kind === "wall"
    || (entity.kind === "block" && !sample.removedBlockIds.includes(entity.id)))
    .map(entity => {
      if (entity.kind === "player") {
        const cloned = structuredClone(entity);
        const status = statuses.get(entity.id);
        const rawUpgrades = status?.upgrades ?? cloned.upgrades;
        const upgrades = rawUpgrades ? {
          bombCapacity: rawUpgrades.bombCapacity,
          placedBombs: rawUpgrades.placedBombs,
          flameRange: rawUpgrades.flameRange,
          speedLevel: rawUpgrades.speedLevel,
        } : undefined;
        const result: FixturePlayer = {
          ...cloned,
          ...(status ?? {}),
        };
        if (upgrades) result.upgrades = upgrades;
        else delete result.upgrades;
        return result;
      }
      return { ...entity };
    });
  return [...entities, ...sample.entities.map(entity => ({ ...entity }))];
}

export function fixtureEntities(mode: FixtureMode, updated: boolean, stage: CombatStage | null): FixtureEntity[] {
  const base: FixtureEntity[] = [
    ...createFixture(mode).entities.filter(entity => entity.kind !== "player"),
    ...samplePlayers(updated, mode),
  ];
  return stage === null ? base : applyCombatSample(base, combatSample(stage, mode, updated));
}

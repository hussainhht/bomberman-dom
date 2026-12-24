import type { JesseIdleVariant } from "./jesse-idle.js";
import type { FixtureCombatEntity } from "./combat-fixture.js";
import { cellCenter, type Point } from "./geometry.js";

// Local display examples only: not wire schemas, map generation, or approved walls.
export interface FixtureCell {
  id: string;
  column: number;
  row: number;
  corner: boolean;
}
export interface FixtureObstacle extends Point {
  id: string;
  kind: "wall" | "block";
}
export type FixtureMode = "two" | "four";
export interface FixtureUpgrades {
  // Approved initial values and caps from GAME_RULES.md and STYLE_GUIDE.md:
  // Bomb capacity: 1..4, placed: 0..capacity
  // Flame range: 1..5 cells in cardinal directions
  // Speed level: 0..2 (+15% per upgrade, max +30% over 3 tiles/s baseline)
  bombCapacity: number;
  placedBombs: number;
  flameRange: number;
  speedLevel: number;
}
export const DEFAULT_FIXTURE_UPGRADES: Readonly<FixtureUpgrades> = {
  bombCapacity: 1,
  placedBombs: 0,
  flameRange: 1,
  speedLevel: 0,
};
export interface FixturePlayer extends Point {
  id: string;
  kind: "player";
  name: string;
  character: "Walter White" | "Jesse" | "Hank" | "Gus Fring" | "Mike" | "Saul Goodman" | "Tuco Salamanca" | "Skyler White";
  appearance: "walter" | "jesse" | "hank" | "gus" | "mike" | "saul" | "tuco" | "skyler";
  // Presentation-only label offset. Player/frame anchors remain fixed.
  nameOffset?: Point;
  /** Lines the name moved up to stay clear of another name. */
  nameLift?: number;
  // Included only while inspecting the latest authoritative combat footprint.
  collisionCenter?: Point;
  lives: number;
  // Supplied display flags; never inferred from local damage or a timer.
  protected?: boolean;
  poisoned?: boolean;
  // Bad Blood conditions.
  hasted?: boolean;
  slowed?: boolean;
  surging?: boolean;
  eliminated?: boolean;
  upgrades?: FixtureUpgrades | undefined;
  facing?: "up" | "right" | "down" | "left" | undefined;
  moving?: boolean | undefined;
  frame?: number | undefined;
  idleAnimation?: JesseIdleVariant | "purity" | "tie" | "wipe" | "smile" | undefined;
  // Cosmetic crown travel for the upper rig; soles/ground/shadow/collision stay fixed.
  idleOffsetY?: number | undefined;
}
export type FixtureEntity = FixtureObstacle | FixturePlayer | FixtureCombatEntity;
export interface FixtureScene {
  cells: FixtureCell[];
  entities: FixtureEntity[];
}

export function createFixture(mode: FixtureMode = "two"): FixtureScene {
  const cells: FixtureCell[] = [];
  const entities: FixtureEntity[] = [];
  for (let row = 0; row < 11; row++) {
    for (let column = 0; column < 13; column++) {
      cells.push({
        id: `cell-${column}-${row}`, column, row,
        corner: (column === 1 || column === 11) && (row === 1 || row === 9),
      });
      if (column === 0 || column === 12 || row === 0 || row === 10) {
        entities.push({ id: `wall-${column}-${row}`, kind: "wall", ...cellCenter(column, row) });
      }
    }
  }
  // Deliberately sparse, hand-picked display geometry; neither proposed map layout.
  for (const [column, row] of [[4, 3], [8, 3], [6, 5], [4, 7], [8, 7]] as const) {
    entities.push({ id: `wall-${column}-${row}`, kind: "wall", ...cellCenter(column, row) });
  }
  for (const [column, row] of [[5, 3], [7, 3], [3, 5], [9, 5], [5, 7], [7, 7]] as const) {
    entities.push({ id: `block-${column}-${row}`, kind: "block", ...cellCenter(column, row) });
  }
  entities.push(...samplePlayers(false, mode));
  return { cells, entities };
}

export function samplePlayers(updated: boolean, mode: FixtureMode = "two"): FixturePlayer[] {
  const players: FixturePlayer[] = [
    { id: "example-walter", kind: "player", name: "Heisenberg_Alpha", character: "Walter White",
      appearance: "walter", lives: 3, x: updated ? 2.5 : 1.5, y: 1.5, upgrades: { ...DEFAULT_FIXTURE_UPGRADES } },
    { id: "example-jesse", kind: "player", name: "عبدالرحمن البحرين", character: "Jesse",
      appearance: "jesse", lives: updated ? 2 : 3, x: updated ? 10.5 : 11.5, y: 9.5, upgrades: { ...DEFAULT_FIXTURE_UPGRADES } },
  ];
  if (mode === "two") return players;
  players[1]!.name = "عبدالرحمن_بحريني";
  players.push(
    { id: "example-hank", kind: "player", name: "Desert_AgentHank", character: "Hank",
      appearance: "hank", lives: 3, x: 11.5, y: 1.5, upgrades: { ...DEFAULT_FIXTURE_UPGRADES } },
    { id: "example-gus", kind: "player", name: "غوستافو آل فرينغ", character: "Gus Fring",
      appearance: "gus", lives: 3, x: 1.5, y: 9.5, upgrades: { ...DEFAULT_FIXTURE_UPGRADES } },
  );
  if (updated) {
    // Four adjacent centers include a depth tie and deliberately crowded heads.
    // These are replacement display samples, never simulated movement/collision.
    const crowd = [
      { x: 5.5, y: 5.5, nameOffset: { x: -155, y: 5 } },
      { x: 6.5, y: 5.5, nameOffset: { x: 180, y: 20 } },
      { x: 6.5, y: 4.5, nameOffset: { x: 155, y: -50 } },
      { x: 5.5, y: 4.5, nameOffset: { x: -150, y: -50 } },
    ];
    return players.map((player, index) => ({ ...player, ...crowd[index]! }));
  }
  return players;
}

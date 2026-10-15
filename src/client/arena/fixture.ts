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
export interface FixturePlayer extends Point {
  id: string;
  kind: "player";
  name: string;
  character: "Walter White" | "Jesse";
  appearance: "walter" | "jesse";
  lives: number;
}
export type FixtureEntity = FixtureObstacle | FixturePlayer;
export interface FixtureScene {
  cells: FixtureCell[];
  entities: FixtureEntity[];
}

export function createFixture(): FixtureScene {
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
  entities.push(...samplePlayers(false));
  return { cells, entities };
}

export function samplePlayers(updated: boolean): FixturePlayer[] {
  return [
    { id: "example-walter", kind: "player", name: "Heisenberg_Alpha", character: "Walter White",
      appearance: "walter", lives: 3, x: updated ? 2.5 : 1.5, y: 1.5 },
    { id: "example-jesse", kind: "player", name: "عبدالرحمن البحرين", character: "Jesse",
      appearance: "jesse", lives: updated ? 2 : 3, x: updated ? 10.5 : 11.5, y: 9.5 },
  ];
}

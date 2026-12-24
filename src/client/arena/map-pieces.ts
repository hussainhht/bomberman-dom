import { assetRoot } from "../local/mode.js";
import { createMatch } from '../../game/match.js';
import { cellCenter } from './geometry.js';
import { pieceVariant } from './piece-variant.js';
import type { FixtureObstacle } from './fixture.js';

/** Per-map artwork: standalone one-cell wall and block PNGs, plus two seamless textures:
 * the floor and the border band drawn along the outer ring. */
export const PIECE_MAPS = ['desert_rv', 'super_meth_lab', 'car_wash', 'junkyard', 'night_freight', 'cash_storage', 'laundry'] as const;
export type PieceMap = typeof PIECE_MAPS[number];
export type Piece = 'floor' | 'wall' | 'wall-2' | 'wall-3' | 'block' | 'border';

// Set `live` only after `npm run check:pieces` passes and Bader approves the look.
// `variants` maps mix three walls and three blocks instead of repeating one of each.
export const MAP_PIECES: Record<PieceMap, { live: boolean; variants?: true }> = {
  desert_rv: { live: true },
  super_meth_lab: { live: true },
  car_wash: { live: true },
  junkyard: { live: true },
  night_freight: { live: true, variants: true },
  cash_storage: { live: true, variants: true },
  laundry: { live: true, variants: true },
};

export interface TerrainInput {
  settingId: string;
  columns: number;
  rows: number;
  entities?: readonly { kind: string; x: number; y: number }[];
  walls?: readonly string[];
}

export function isPieceMap(value: unknown): value is PieceMap {
  return typeof value === 'string' && (PIECE_MAPS as readonly string[]).includes(value);
}

/** `?mapArt=desert_rv` or `?mapArt=super_meth_lab` previews pieces regardless of `live`. */
export function piecesPreview(search = typeof window === 'undefined' ? '' : window.location.search): PieceMap | null {
  const value = new URLSearchParams(search).get('mapArt');
  return isPieceMap(value) ? value : null;
}

export function selectMapPieces(settingId: string, preview: PieceMap | null = null): PieceMap | null {
  if (preview) return preview;
  return isPieceMap(settingId) && MAP_PIECES[settingId].live ? settingId : null;
}

export function pieceUrl(map: PieceMap, piece: Piece): string {
  return `${assetRoot}arena/${map}/${piece}.png`;
}

const WALL_VARIANTS = ['wall', 'wall-2', 'wall-3'] as const;

export function mapPreviewUrl(map: PieceMap): string {
  return `${assetRoot}arena/${map}/preview.png`;
}

export function wallsFromEntities(entities: readonly { kind: string; x: number; y: number }[], columns: number, rows: number): string[] {
  const occupied = new Set(entities.filter(e => e.kind === 'wall').map(e => `${Math.floor(e.x)},${Math.floor(e.y)}`));
  return Array.from({ length: rows }, (_, y) => Array.from({ length: columns }, (_, x) => occupied.has(`${x},${y}`) ? '#' : '.').join(''));
}

export function wallEntities(walls: readonly string[]): FixtureObstacle[] {
  return walls.flatMap((line, row) => [...line].flatMap((value, column) =>
    value === "#" ? [{ id: `wall-${column}-${row}`, kind: "wall", ...cellCenter(column, row) }] : [],
  ));
}

/** Inner fixed walls get the wall piece. The outer ring (always walls) is drawn by the border band. */
export function wallPieces(walls: readonly string[], map: PieceMap) {
  const rows = walls.length;
  return walls.flatMap((line, row) => [...line].flatMap((value, column) => {
    const ring = row === 0 || column === 0 || row === rows - 1 || column === line.length - 1;
    return value === '#' && !ring ? [{ id: `${column},${row}`, column, row, src: pieceUrl(map, MAP_PIECES[map].variants ? WALL_VARIANTS[pieceVariant(column, row)] : 'wall') }] : [];
  }));
}

/** One mounted terrain retains only its current immutable wall-piece list. */
export function createWallPieceSelector() {
  let previousKey: string | null = null;
  let previous: ReturnType<typeof wallPieces> = [];
  return (walls: readonly string[], map: PieceMap) => {
    const key = `${map}:${walls.join("\n")}`;
    if (key !== previousKey) {
      previousKey = key;
      previous = wallPieces(walls, map);
    }
    return previous;
  };
}

/** Seeded real-generator layout for the preview; same walls and block density as matches. */
export function piecesLayout(map: PieceMap, seed: number): FixtureObstacle[] {
  const match = createMatch({ matchId: 'pieces-preview', mapId: map, roster: [], seeds: { map: seed } });
  const walls = match.map.walls.flatMap((line, row) => [...line].flatMap((value, column) =>
    value === '#' ? [{ id: `wall-${column}-${row}`, kind: 'wall' as const, ...cellCenter(column, row) }] : []));
  const blocks = Object.values(match.blocks).map(block =>
    ({ id: `block-${block.x}-${block.y}`, kind: 'block' as const, ...cellCenter(block.x, block.y) }));
  return [...walls, ...blocks];
}

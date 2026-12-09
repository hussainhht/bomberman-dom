import type { PathSegment, Point } from "./movement.js";

/** Width and height of combat player-to-player collision, in tiles. */
export const PLAYER_COLLISION_SIZE = 0.7;
const EPSILON = 1e-9;

export function playerBodiesOverlap(a: Point, b: Point): boolean {
  return withinReach(a, b, PLAYER_COLLISION_SIZE - EPSILON);
}

export function playerBodiesMayContact(a: Point, b: Point, combinedTravel: number): boolean {
  // The full distance budget bounds travel on either axis, including steering.
  return combinedTravel > 0 && withinReach(a, b, PLAYER_COLLISION_SIZE + combinedTravel + EPSILON);
}

function withinReach(a: Point, b: Point, distance: number): boolean {
  return Math.abs(a.x - b.x) < distance && Math.abs(a.y - b.y) < distance;
}

/** Use the same sweep for a display correction against stationary bodies. */
export function playerBodyPathBlocked(from: Point, to: Point, playerBodies: readonly Point[]): boolean {
  return playerBodies.some(body => playerBodySegmentBlocked(from, to, body));
}

export function playerBodySegmentBlocked(from: Point, to: Point, body: Point): boolean {
  return sweep(from, body, to.x - from.x, to.y - from.y, 0, 0) !== undefined;
}

type Contact = { fraction: number; blocked: number };
const FIRST = 1;
const SECOND = 2;

function inwardMovers(relative: number, aDelta: number, bDelta: number): number {
  const side = Math.sign(relative);
  return (side * aDelta < 0 ? FIRST : 0) | (side * bDelta > 0 ? SECOND : 0);
}

/**
 * Swept AABB in relative coordinates. Each axis gives an open interval of
 * penetration; the pair hits only if both intervals overlap within the step.
 */
function sweep(a: Point, b: Point, ax: number, ay: number, bx: number, by: number): Contact | undefined {
  const x = a.x - b.x;
  const y = a.y - b.y;
  const dx = ax - bx;
  const dy = ay - by;
  if (Math.abs(x) < PLAYER_COLLISION_SIZE - EPSILON && Math.abs(y) < PLAYER_COLLISION_SIZE - EPSILON) {
    // A pre-existing overlap can stay level or separate along either axis.
    // Suppress anything that deepens it, with no forced position correction.
    const blocked = (x * dx < 0 ? inwardMovers(x, ax, bx) : 0) |
      (y * dy < 0 ? inwardMovers(y, ay, by) : 0);
    return blocked ? { fraction: 0, blocked } : undefined;
  }

  if ((Math.abs(dx) < EPSILON && Math.abs(x) >= PLAYER_COLLISION_SIZE - EPSILON) ||
    (Math.abs(dy) < EPSILON && Math.abs(y) >= PLAYER_COLLISION_SIZE - EPSILON)) return;
  const xEnter = Math.abs(dx) < EPSILON ? -Infinity : (-Math.sign(dx) * PLAYER_COLLISION_SIZE - x) / dx;
  const yEnter = Math.abs(dy) < EPSILON ? -Infinity : (-Math.sign(dy) * PLAYER_COLLISION_SIZE - y) / dy;
  const xExit = Math.abs(dx) < EPSILON ? Infinity : (Math.sign(dx) * PLAYER_COLLISION_SIZE - x) / dx;
  const yExit = Math.abs(dy) < EPSILON ? Infinity : (Math.sign(dy) * PLAYER_COLLISION_SIZE - y) / dy;
  const entry = Math.max(xEnter, yEnter);
  const fraction = Math.max(0, entry);
  if (fraction >= 1 || fraction + EPSILON >= Math.min(xExit, yExit)) return;

  const blocked = (xEnter >= entry - EPSILON ? inwardMovers(x, ax, bx) : 0) |
    (yEnter >= entry - EPSILON ? inwardMovers(y, ay, by) : 0);
  return blocked ? { fraction, blocked } : undefined;
}

export interface PlayerPath {
  origin: Point;
  path: readonly PathSegment[];
  /** Tiles per second. Route vertices consume time at the intended speed. */
  speed: number;
}

interface PathStop {
  segment: number;
  point: Point;
}

interface Cursor extends Point {
  motion: PlayerPath;
  segment: number;
  remaining: number;
  vx: number;
  vy: number;
}

function enterNextSegment(cursor: Cursor): void {
  const next = cursor.motion.path[cursor.segment];
  if (!next) {
    cursor.remaining = Infinity;
    cursor.vx = cursor.vy = 0;
    return;
  }
  const dx = next.to.x - next.from.x;
  const dy = next.to.y - next.from.y;
  cursor.remaining = (Math.abs(dx) + Math.abs(dy)) / cursor.motion.speed;
  cursor.vx = Math.sign(dx) * cursor.motion.speed;
  cursor.vy = Math.sign(dy) * cursor.motion.speed;
}

/**
 * Synchronize terrain-safe paths at vertices and at each earliest pair
 * contact. Every mover heading into a contact stops for this step. Resolving
 * all coincident contacts together removes iteration-order priority.
 */
export function resolvePlayerPaths(paths: readonly PlayerPath[]): readonly (PathStop | undefined)[] {
  const stops: (PathStop | undefined)[] = [];
  const cursors = paths.map(motion => {
    const cursor = { motion, ...motion.origin, segment: 0, remaining: Infinity, vx: 0, vy: 0 };
    enterNextSegment(cursor);
    return cursor;
  });

  for (;;) {
    let interval = Infinity;
    for (const cursor of cursors) interval = Math.min(interval, cursor.remaining);
    if (interval === Infinity) return stops;

    let fraction = 1;
    let contacts: Contact[] | undefined;
    for (let i = 0; i < cursors.length; i++) {
      const a = cursors[i]!;
      for (let j = i + 1; j < cursors.length; j++) {
        const b = cursors[j]!;
        if (a.remaining === Infinity && b.remaining === Infinity) continue;
        const contact = sweep(a, b, a.vx * interval, a.vy * interval, b.vx * interval, b.vy * interval);
        if (!contact) continue;
        fraction = Math.min(fraction, contact.fraction);
        const blocked = (contact.blocked & FIRST ? 1 << i : 0) |
          (contact.blocked & SECOND ? 1 << j : 0);
        (contacts ??= []).push({ fraction: contact.fraction, blocked });
      }
    }

    let blocked = 0;
    if (contacts) {
      for (const contact of contacts) {
        if (contact.fraction <= fraction + EPSILON) blocked |= contact.blocked;
      }
    }
    const elapsed = fraction * interval;
    for (let i = 0; i < cursors.length; i++) {
      const cursor = cursors[i]!;
      if (cursor.remaining === Infinity) continue;
      const atVertex = cursor.remaining <= elapsed;
      const next = cursor.motion.path[cursor.segment]!;
      cursor.x = atVertex ? next.to.x : cursor.x + cursor.vx * elapsed;
      cursor.y = atVertex ? next.to.y : cursor.y + cursor.vy * elapsed;
      if (blocked & (1 << i)) {
        stops[i] = { segment: cursor.segment, point: { x: cursor.x, y: cursor.y } };
        cursor.remaining = Infinity;
        cursor.vx = cursor.vy = 0;
      } else if (atVertex) {
        cursor.segment++;
        enterNextSegment(cursor);
      } else {
        cursor.remaining -= elapsed;
      }
    }
  }
}

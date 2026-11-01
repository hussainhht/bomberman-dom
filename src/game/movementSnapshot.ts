/**
 * Comments added by AI for documentation purposes....
 * 
 * 
 * Movement part of one player's record in a match snapshot.
 *
 * Every field name here is PROPOSED, pending agreement with Bader (display,
 * prediction, replay) and Hussain (adapter, validation). Bombs, flames, pickups
 * and lives are out of scope. The wire envelope (`req_N`, `inputSeq` as sent,
 * `roomId`/`matchId`) belongs to Hussain's adapter.
 *
 * Two clocks are kept apart on purpose:
 * - `appliedAtMatchTimeMs` is logical match time (tick x 1000/60).
 * - `expiresAtServerTimeMs` is on the server's monotonic clock.
 * Never compare one with the other.
 */

import type { Direction, Point } from "./movement.js";

export type Facing = Exclude<Direction, "none">;

/** Approved: movement input stops 500 ms after the last valid intention was accepted. */
export const MOVEMENT_INPUT_EXPIRY_MS = 500;

export type MovementConfirmation = {
  /** Highest movement `inputSeq` fully settled as of this snapshot; 0 initially. */
  settledInputSeq: number;
  /** Last movement `inputSeq` the server admitted. */
  acceptedInputSeq: number;
  /** Effective direction. `none` means stopped. */
  direction: Direction;
  /** Logical match time attached to the direction (see the open question on its exact meaning). */
  appliedAtMatchTimeMs: number;
  /** Server-clock time at or after which the direction is cleared. */
  expiresAtServerTimeMs: number;
};

export type PlayerMovementSnapshot = Point & {
  facing: Facing;
  movement: MovementConfirmation;
};

export type MovementSnapshotInput = {
  position: Point;
  /** Facing before this update. */
  facing: Facing;
  direction: Direction;
  settledInputSeq: number;
  acceptedInputSeq: number;
  appliedAtMatchTimeMs: number;
  /** Server-clock receipt time of the latest accepted movement intention. */
  acceptedAtServerTimeMs: number;
};

/** A non-`none` direction turns the player; stopping keeps the last facing. */
export function nextFacing(previous: Facing, direction: Direction): Facing {
  return direction === "none" ? previous : direction;
}

export function movementExpiryServerTimeMs(acceptedAtServerTimeMs: number): number {
  return acceptedAtServerTimeMs + MOVEMENT_INPUT_EXPIRY_MS;
}

/** Input is live strictly before the deadline and expired at or after it. */
export function isMovementInputExpired(expiresAtServerTimeMs: number, serverTimeMs: number): boolean {
  return serverTimeMs >= expiresAtServerTimeMs;
}

export function buildPlayerMovementSnapshot(input: MovementSnapshotInput): PlayerMovementSnapshot {
  return {
    x: input.position.x,
    y: input.position.y,
    facing: nextFacing(input.facing, input.direction),
    movement: {
      settledInputSeq: input.settledInputSeq,
      acceptedInputSeq: input.acceptedInputSeq,
      direction: input.direction,
      appliedAtMatchTimeMs: input.appliedAtMatchTimeMs,
      expiresAtServerTimeMs: movementExpiryServerTimeMs(input.acceptedAtServerTimeMs),
    },
  };
}

import { DIRECTIONS, type Direction } from "../../game/movement.js";

/** Four headings, their eight ordered pairs for two held keys, and "none". */
export type MoveDirection = Direction;

export const isMoveDirection = (value: unknown): value is MoveDirection =>
  DIRECTIONS.some((direction) => direction === value);
export const isInputSeq = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 1;

import { combineHeadings, headingsOf, type Direction, type Heading } from "../../game/movement.js";

// Many laptops report touch points while the primary input is still a mouse.
export const touchEnabled = typeof window !== "undefined" &&
  (window.matchMedia("(pointer: coarse)").matches ||
    (window.navigator.maxTouchPoints > 0 && window.matchMedia("(hover: none)").matches));

// Share of the shorter axis at which a thumb means both directions. Leaving a
// diagonal takes a clearer move than entering it, so jitter never flips it.
const ENTER_DIAGONAL = 0.62;
const KEEP_DIAGONAL = 0.48;
const AXIS_BIAS = 0.14;

// Centered pad coordinates run from -1 to 1. A little overshoot is allowed
// before leaving the pad stops movement, even while the pointer is captured.
export function padDirection(x: number, y: number, current: Direction = "none"): Direction {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const distance = Math.max(ax, ay);
  if (distance < 0.22 || distance > 1.12) return "none";
  const across: Heading = x < 0 ? "left" : "right";
  const along: Heading = y < 0 ? "up" : "down";
  const held = headingsOf(current);
  if (Math.min(ax, ay) / distance > (held.length > 1 ? KEEP_DIAGONAL : ENTER_DIAGONAL)) {
    if (held.length > 1 && held.includes(across) && held.includes(along)) return current;
    // The side the thumb adds is the newer one, like the second of two keys.
    if (held.includes(across)) return combineHeadings(along, across);
    if (held.includes(along)) return combineHeadings(across, along);
    return ax > ay ? combineHeadings(across, along) : combineHeadings(along, across);
  }
  if (held.length === 1) {
    const sideways = held[0] === "left" || held[0] === "right";
    return sideways ? ax + AXIS_BIAS >= ay ? across : along : ay + AXIS_BIAS >= ax ? along : across;
  }
  return ax > ay ? across : along;
}

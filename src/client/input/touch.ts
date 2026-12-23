import type { Direction } from "./controller.js";

// Many laptops report touch points while the primary input is still a mouse.
export const touchEnabled = typeof window !== "undefined" &&
  (window.matchMedia("(pointer: coarse)").matches ||
    (window.navigator.maxTouchPoints > 0 && window.matchMedia("(hover: none)").matches));

// Centered pad coordinates run from -1 to 1. A little overshoot is allowed
// before leaving the pad stops movement, even while the pointer is captured.
export function padDirection(x: number, y: number): Direction {
  const distance = Math.max(Math.abs(x), Math.abs(y));
  if (distance < 0.22 || distance > 1.12) return "none";
  if (Math.abs(x) > Math.abs(y)) return x < 0 ? "left" : "right";
  return y < 0 ? "up" : "down";
}

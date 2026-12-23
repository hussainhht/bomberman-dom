import type { Direction } from "./controller.js";

// Many laptops report touch points while the primary input is still a mouse.
export const touchEnabled = typeof window !== "undefined" &&
  (window.matchMedia("(pointer: coarse)").matches ||
    (window.navigator.maxTouchPoints > 0 && window.matchMedia("(hover: none)").matches));

// Centered pad coordinates run from -1 to 1. A little overshoot is allowed
// before leaving the pad stops movement, even while the pointer is captured.
// Optional `current` applies diagonal hysteresis so thumb jitter near 45° never flips directions.
export function padDirection(x: number, y: number, current: Direction = "none"): Direction {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const distance = Math.max(ax, ay);
  if (distance < 0.22 || distance > 1.12) return "none";
  const bias = 0.14;
  if (current === "left" || current === "right") {
    if (ax + bias >= ay) return x < 0 ? "left" : "right";
    return y < 0 ? "up" : "down";
  }
  if (current === "up" || current === "down") {
    if (ay + bias >= ax) return y < 0 ? "up" : "down";
    return x < 0 ? "left" : "right";
  }
  if (ax > ay) return x < 0 ? "left" : "right";
  return y < 0 ? "up" : "down";
}

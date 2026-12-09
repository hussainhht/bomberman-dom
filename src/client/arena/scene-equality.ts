import type { FixtureEntity } from "./fixture.js";

/** Compare the small, acyclic presentation records without allocating JSON. */
export function sameSceneValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (typeof left !== "object" || left === null || typeof right !== "object" || right === null) return false;
  const a = Object.keys(left), b = Object.keys(right);
  if (a.length !== b.length) return false;
  return a.every(key => Object.hasOwn(right, key) && sameSceneValue(
    (left as Record<string, unknown>)[key], (right as Record<string, unknown>)[key],
  ));
}

export interface SceneFrameChanges {
  length: number;
  updates: { index: number; entity: FixtureEntity }[];
}

/** Keep a retained entity and its nested fields attached to their existing bindings. */
export function patchSceneRow(current: object, next: object): void {
  const target = current as Record<string, unknown>;
  const incoming = next as Record<string, unknown>;
  for (const key of Object.keys(target)) {
    if (!Object.hasOwn(incoming, key)) delete target[key];
  }
  for (const [key, value] of Object.entries(incoming)) {
    const before = target[key];
    if (Object.is(before, value)) continue;
    if (before && value && typeof before === "object" && typeof value === "object") {
      patchSceneRow(before, value);
    } else {
      target[key] = value;
    }
  }
}

/** Keep unchanged terrain out of the unrecorded display action's copied input. */
export function sceneFrameChanges(
  previous: readonly FixtureEntity[],
  next: readonly FixtureEntity[],
): SceneFrameChanges | null {
  const updates: SceneFrameChanges["updates"] = [];
  next.forEach((entity, index) => { if (!sameSceneValue(previous[index], entity)) updates.push({ index, entity }); });
  return updates.length || previous.length !== next.length ? { length: next.length, updates } : null;
}

export function isSceneFrameChanges(value: unknown): value is SceneFrameChanges {
  if (typeof value !== "object" || value === null || !("length" in value) || !("updates" in value)) return false;
  const { length, updates } = value;
  return typeof length === "number" && Number.isSafeInteger(length) && length >= 0 && Array.isArray(updates)
    && updates.every(update => typeof update === "object" && update !== null
      && Number.isSafeInteger(update.index) && update.index >= 0 && update.index < length
      && typeof update.entity === "object" && update.entity !== null && typeof update.entity.id === "string");
}

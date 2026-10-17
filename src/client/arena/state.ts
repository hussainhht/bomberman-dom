import { createActionSchema, type ActionSchema, type ViewContext } from "Rel3c";
import { createFixture, samplePlayers, type FixtureScene, type FixtureMode } from "./fixture.js";
import type { Direction, InputStatus } from "../input/controller.js";

export type MockLabel = "A" | "B";
type MockObservation = { destination: MockLabel } & (
  | { kind: "move"; direction: Direction; inputSeq: number }
  | { kind: "bomb" }
);

function isDirection(value: unknown): value is Direction {
  return value === "up" || value === "down" || value === "left" || value === "right" || value === "none";
}
function isInputStatus(value: unknown): value is InputStatus {
  return typeof value === "object" && value !== null
    && "direction" in value && isDirection(value.direction)
    && "focused" in value && typeof value.focused === "boolean"
    && "enabled" in value && typeof value.enabled === "boolean"
    && "composing" in value && typeof value.composing === "boolean"
    && "combat" in value && typeof value.combat === "boolean"
    && "usable" in value && typeof value.usable === "boolean"
    && "inputSeq" in value && typeof value.inputSeq === "number" && Number.isSafeInteger(value.inputSeq);
}

export interface FixtureState {
  scene: FixtureScene;
  // Local presentation state only. This fixture app is not a match/replay store.
  layout: { width: number; height: number };
  updated: boolean;
  fixtureMode: FixtureMode;
  input: InputStatus & { destination: MockLabel; moveCount: number; bombCount: number; last: string };
}

export const fixtureSchema = createActionSchema<FixtureState>()(({ action }) => ({
  resize: action((value: unknown): value is FixtureState["layout"] => {
    if (typeof value !== "object" || value === null) return false;
    return "width" in value && typeof value.width === "number" && Number.isFinite(value.width) && value.width >= 0
      && "height" in value && typeof value.height === "number" && Number.isFinite(value.height) && value.height >= 0;
  }, (draft, size) => {
    draft.layout = { width: size.width, height: size.height };
  }),
  toggleSample: action(draft => {
    draft.updated = !draft.updated;
    // Replace/reorder player objects with the same keys to exercise retargeted bindings.
    // No collision, damage, clock, simulation, or network behavior is implied.
    draft.scene.entities = [
      ...draft.scene.entities.filter(entity => entity.kind !== "player"),
      ...samplePlayers(draft.updated, draft.fixtureMode).reverse(),
    ];
  }),
  togglePlayers: action(draft => {
    draft.fixtureMode = draft.fixtureMode === "two" ? "four" : "two";
    draft.updated = false;
    draft.scene.entities = [
      ...draft.scene.entities.filter(entity => entity.kind !== "player"),
      ...samplePlayers(false, draft.fixtureMode),
    ];
  }),
  inputStatus: action(isInputStatus, (draft, value) => {
    draft.input.direction = value.direction;
    draft.input.focused = value.focused;
    draft.input.enabled = value.enabled;
    draft.input.composing = value.composing;
    draft.input.combat = value.combat;
    draft.input.usable = value.usable;
    draft.input.inputSeq = value.inputSeq;
  }),
  mockDestination: action((value: unknown): value is MockLabel => value === "A" || value === "B", (draft, value) => {
    draft.input.destination = value;
  }),
  observeMock: action((value: unknown): value is MockObservation => {
    return typeof value === "object" && value !== null
      && "destination" in value && (value.destination === "A" || value.destination === "B")
      && "kind" in value && (value.kind === "bomb"
        || (value.kind === "move" && "direction" in value && isDirection(value.direction)
          && "inputSeq" in value && typeof value.inputSeq === "number" && Number.isSafeInteger(value.inputSeq)));
  }, (draft, value) => {
    if (value.kind === "move") {
      draft.input.moveCount = Math.min(9999, draft.input.moveCount + 1);
      draft.input.inputSeq = value.inputSeq;
      draft.input.last = `Input target ${value.destination} → move ${value.direction} (seq ${value.inputSeq})`;
    } else {
      draft.input.bombCount = Math.min(9999, draft.input.bombCount + 1);
      draft.input.last = `Input target ${value.destination} → bomb`;
    }
  }),
}));

type SchemaDefinitions<T> = T extends ActionSchema<FixtureState, infer D> ? D : never;
export type FixtureContext = ViewContext<FixtureState, SchemaDefinitions<typeof fixtureSchema>>;

export function initialFixtureState(): FixtureState {
  return {
    scene: createFixture(), layout: { width: 0, height: 0 }, updated: false, fixtureMode: "two",
    input: {
      direction: "none", focused: false, enabled: true, composing: false, combat: true, usable: true, inputSeq: 0,
      destination: "A", moveCount: 0, bombCount: 0, last: "No mock intentions",
    },
  };
}

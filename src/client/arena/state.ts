import { createActionSchema, type ActionSchema, type ViewContext } from "Rel3c";
import { createFixture, samplePlayers, type FixtureScene } from "./fixture.js";

export interface FixtureState {
  scene: FixtureScene;
  // Local presentation state only. This fixture app is not a match/replay store.
  layout: { width: number; height: number };
  updated: boolean;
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
      ...samplePlayers(draft.updated).reverse(),
    ];
  }),
}));

type SchemaDefinitions<T> = T extends ActionSchema<FixtureState, infer D> ? D : never;
export type FixtureContext = ViewContext<FixtureState, SchemaDefinitions<typeof fixtureSchema>>;

export function initialFixtureState(): FixtureState {
  return { scene: createFixture(), layout: { width: 0, height: 0 }, updated: false };
}

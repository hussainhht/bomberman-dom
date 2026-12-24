import { gusIdleSheet, type GusIdlePose } from "./gus-parade-idle.js";
import { WALTER_PURITY_SHEET, type WalterIdlePose } from "./walter-purity-idle.js";
import { createActionSchema, type ActionSchema, type ViewContext } from "Rel3c";
import { createFixture, samplePlayers, type FixtureScene, type FixtureMode, type FixtureEntity } from "./fixture.js";
import { fixtureEntities, type CombatStage } from "./combat-fixture.js";
import { fixtureMatchData, initialMatchPreview, isFixtureMatchExample, matchSampleEntities, TIME_SAMPLES, type FixtureMatchExample, type FixtureMatchPreview } from "./match-fixture.js";
import { artSheet, type ArtFrame, type ArtReview } from "./art-review.js";
import { jesseIdleSheet, type JesseIdlePose } from "./jesse-idle.js";
import { WALTER_IDLE_TRAVEL_PX } from "./player-animation.js";
import type { Direction, InputStatus } from "../input/controller.js";
import { DIRECTIONS } from "../../game/movement.js";
import { isPieceMap, piecesLayout } from "./map-pieces.js";

export type MockLabel = "A" | "B";
type MockObservation = { destination: MockLabel } & (
  | { kind: "move"; direction: Direction; inputSeq: number }
  | { kind: "bomb" }
);

function isDirection(value: unknown): value is Direction {
  return DIRECTIONS.some(direction => direction === value);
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

export interface PostMatchState {
  rematchStatus: "idle" | "pending" | "failed";
  rematchError: string | null;
  replayActive: boolean;
  leftMatch: boolean;
}

export interface FixtureState {
  scene: FixtureScene;
  // Local presentation state only. This fixture app is not a match/replay store.
  debugHitboxes: boolean;
  layout: { width: number; height: number };
  updated: boolean;
  fixtureMode: FixtureMode;
  combat: { enabled: boolean; stage: CombatStage };
  matchSample: FixtureMatchPreview;
  artReview: (ArtReview & { frame: ArtFrame }) | null;
  input: InputStatus & { destination: MockLabel; moveCount: number; bombCount: number; last: string };
  postMatch: PostMatchState;
  // Seed for the map-pieces preview's random layout button.
  piecesSeed: number;
}

function applyMatchExample(draft: FixtureState, example: FixtureMatchExample) {
  const data = fixtureMatchData(example, draft.fixtureMode);
  draft.matchSample.example = example;
  draft.matchSample.data = data;
  draft.scene.entities = matchSampleEntities(draft.fixtureMode, draft.updated, data);
  if (data.final !== null) {
    draft.postMatch.rematchStatus = "idle";
    draft.postMatch.rematchError = null;
    draft.postMatch.leftMatch = false;
  }
}

export const fixtureSchema = createActionSchema<FixtureState>()(({ action }) => ({
  toggleHitboxes: action(draft => { draft.debugHitboxes = !draft.debugHitboxes; }),
  resize: action((value: unknown): value is FixtureState["layout"] => {
    if (typeof value !== "object" || value === null) return false;
    return "width" in value && typeof value.width === "number" && Number.isFinite(value.width) && value.width >= 0
      && "height" in value && typeof value.height === "number" && Number.isFinite(value.height) && value.height >= 0;
  }, (draft, size) => {
    draft.layout = { width: size.width, height: size.height };
  }),
  toggleSample: action(draft => {
    draft.updated = !draft.updated;
    draft.scene.entities = draft.matchSample.enabled
      ? matchSampleEntities(draft.fixtureMode, draft.updated, draft.matchSample.data)
      : draft.combat.enabled
      ? fixtureEntities(draft.fixtureMode, draft.updated, draft.combat.stage)
      : [...draft.scene.entities.filter(entity => entity.kind !== "player"), ...samplePlayers(draft.updated, draft.fixtureMode).reverse()];
  }),
  togglePlayers: action(draft => {
    draft.fixtureMode = draft.fixtureMode === "two" ? "four" : "two";
    draft.updated = false;
    if (draft.matchSample.enabled) applyMatchExample(draft, "start");
    else draft.scene.entities = draft.combat.enabled
      ? fixtureEntities(draft.fixtureMode, false, draft.combat.stage)
      : [...draft.scene.entities.filter(entity => entity.kind !== "player"), ...samplePlayers(false, draft.fixtureMode)];
  }),
  toggleCombatSamples: action(draft => {
    draft.matchSample = initialMatchPreview(draft.fixtureMode);
    draft.combat.enabled = !draft.combat.enabled;
    draft.combat.stage = 0;
    draft.scene.entities = fixtureEntities(draft.fixtureMode, draft.updated, draft.combat.enabled ? 0 : null);
  }),
  nextCombatSample: action(draft => {
    if (!draft.combat.enabled || draft.combat.stage === 4) return;
    draft.combat.stage = (draft.combat.stage + 1) as CombatStage;
    draft.scene.entities = fixtureEntities(draft.fixtureMode, draft.updated, draft.combat.stage);
  }),
  resetCombatSamples: action(draft => {
    if (!draft.combat.enabled) return;
    draft.combat.stage = 0;
    draft.scene.entities = fixtureEntities(draft.fixtureMode, draft.updated, 0);
  }),
  toggleMatchSamples: action(draft => {
    const enabled = !draft.matchSample.enabled;
    draft.combat = { enabled: false, stage: 0 };
    draft.matchSample = initialMatchPreview(draft.fixtureMode);
    draft.matchSample.enabled = enabled;
    if (enabled) applyMatchExample(draft, "start");
    else draft.scene.entities = fixtureEntities(draft.fixtureMode, draft.updated, null);
  }),
  nextMatchTimeSample: action(draft => {
    if (!draft.matchSample.enabled) return;
    const index = TIME_SAMPLES.findIndex(value => value === draft.matchSample.example);
    const next = TIME_SAMPLES[index + 1];
    if (index >= 0 && next) applyMatchExample(draft, next);
  }),
  matchExample: action(isFixtureMatchExample, (draft, example) => {
    if (draft.matchSample.enabled) applyMatchExample(draft, example);
  }),
  artFrame: action((value: unknown): value is ArtFrame => typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 6, (draft, frame) => {
    if (draft.artReview) {
      const sheet = artSheet(draft.artReview.version, draft.artReview.pose);
      if (sheet.columns === 1) return;
      if (frame >= sheet.columns) throw new RangeError("Frame is outside this candidate's walk sheet");
      draft.artReview.frame = frame;
    }
  }),
  idleFrame: action((value: unknown): value is ArtFrame => typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 6, (draft, frame) => {
    for (const entity of draft.scene.entities) {
      if (entity.kind === "player" && entity.appearance === "walter") {
        entity.frame = !entity.moving && !entity.eliminated ? frame : 0;
      }
    }
  }),
  gusIdleFrame: action((value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 4, (draft, frame) => {
    for (const entity of draft.scene.entities) {
      if (entity.kind === "player" && entity.appearance === "gus") {
        entity.frame = !entity.moving && !entity.eliminated ? frame : 0;
        entity.idleAnimation = "base";
      }
    }
  }),
  gusIdlePresentation: action((value: unknown): value is GusIdlePose & { id: string } => {
    if (!value || typeof value !== "object" || !("id" in value) || typeof value.id !== "string"
      || !("variant" in value) || !("frame" in value)) return false;
    const variant = value.variant;
    return (variant === "base" || variant === "tie" || variant === "wipe" || variant === "smile")
      && typeof value.frame === "number" && Number.isInteger(value.frame)
      && value.frame >= 0 && value.frame < gusIdleSheet(variant).columns;
  }, (draft, value) => {
    const player = draft.scene.entities.find(e => e.id === value.id);
    if (player?.kind === "player" && player.appearance === "gus" && !player.moving && !player.eliminated) {
      player.frame = value.frame;
      player.idleAnimation = value.variant;
    }
  }),
  jesseIdlePresentation: action((value: unknown): value is JesseIdlePose & { id: string } => {
    if (!value || typeof value !== "object" || !("id" in value) || typeof value.id !== "string"
      || !("variant" in value) || !("frame" in value)) return false;
    const variant = value.variant;
    return (variant === "base" || variant === "beanie" || variant === "yo" || variant === "phone")
      && typeof value.frame === "number" && Number.isInteger(value.frame)
      && value.frame >= 0 && value.frame < jesseIdleSheet(variant).columns;
  }, (draft, value) => {
    const player = draft.scene.entities.find(e => e.id === value.id);
    if (player?.kind === "player" && player.appearance === "jesse" && !player.moving && !player.eliminated) {
      player.frame = value.frame;
      player.idleAnimation = value.variant;
    }
  }),
  walterIdlePresentation: action((value: unknown): value is WalterIdlePose & { id: string; offsetY: number } => {
    if (!value || typeof value !== "object" || !("id" in value) || typeof value.id !== "string"
      || !("variant" in value) || !("frame" in value) || !("offsetY" in value)) return false;
    return (value.variant === "base" || value.variant === "purity")
      && typeof value.frame === "number" && Number.isInteger(value.frame) && value.frame >= 0
      && value.frame < (value.variant === "purity" ? WALTER_PURITY_SHEET.columns : 6)
      && typeof value.offsetY === "number" && Number.isFinite(value.offsetY)
      && (value.variant === "purity" ? value.offsetY === 0 : value.offsetY >= -WALTER_IDLE_TRAVEL_PX && value.offsetY <= 0);
  }, (draft, value) => {
    const player = draft.scene.entities.find(e => e.id === value.id);
    if (player?.kind === "player" && player.appearance === "walter" && !player.moving && !player.eliminated) {
      player.frame = value.frame;
      player.idleAnimation = value.variant;
      player.idleOffsetY = value.offsetY;
    }
  }),
  idleMotion: action((value: unknown): value is { frame: ArtFrame; offsetY: number } => {
    if (!value || typeof value !== "object" || !("frame" in value) || !("offsetY" in value)) return false;
    return typeof value.frame === "number" && Number.isInteger(value.frame) && value.frame >= 0 && value.frame < 6
      && typeof value.offsetY === "number" && Number.isFinite(value.offsetY)
      && value.offsetY >= -WALTER_IDLE_TRAVEL_PX && value.offsetY <= 0;
  }, (draft, { frame, offsetY }) => {
    for (const entity of draft.scene.entities) {
      if (entity.kind === "player" && entity.appearance === "walter") {
        const idle = !entity.moving && !entity.eliminated;
        entity.frame = idle ? frame : 0;
        entity.idleOffsetY = idle ? offsetY : 0;
      }
    }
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
  syncSceneEntities: action(
    (value: unknown): value is FixtureEntity[] => Array.isArray(value),
    (draft, entities) => {
      draft.scene.entities = entities.map(e => ({ ...e }));
    },
  ),
  requestRematch: action(draft => {
    if (draft.postMatch.rematchStatus === "pending") return;
    draft.postMatch.rematchStatus = "pending";
    draft.postMatch.rematchError = null;
  }),
  confirmRematch: action(draft => {
    draft.postMatch.rematchStatus = "idle";
    draft.postMatch.rematchError = null;
    applyMatchExample(draft, "start");
  }),
  rematchFailed: action((value: unknown): value is string => typeof value === "string", (draft, reason) => {
    draft.postMatch.rematchStatus = "failed";
    draft.postMatch.rematchError = reason;
  }),
  resetRematch: action(draft => {
    draft.postMatch.rematchStatus = "idle";
    draft.postMatch.rematchError = null;
  }),
  leaveMatch: action(draft => {
    draft.postMatch.leftMatch = true;
    draft.postMatch.rematchStatus = "idle";
    draft.postMatch.rematchError = null;
    draft.input.direction = "none";
    draft.input.enabled = false;
  }),
  randomPiecesLayout: action(isPieceMap, (draft, map) => {
    draft.piecesSeed += 1;
    draft.combat = { enabled: false, stage: 0 };
    draft.matchSample = initialMatchPreview(draft.fixtureMode);
    draft.updated = false;
    draft.scene.entities = [...piecesLayout(map, draft.piecesSeed), ...samplePlayers(false, draft.fixtureMode)];
  }),
  openReplay: action(draft => {
    draft.postMatch.replayActive = true;
  }),
  closeReplay: action(draft => {
    draft.postMatch.replayActive = false;
  }),
}));

type SchemaDefinitions<T> = T extends ActionSchema<FixtureState, infer D> ? D : never;
export type FixtureContext = ViewContext<FixtureState, SchemaDefinitions<typeof fixtureSchema>>;

export function initialFixtureState(artReview: ArtReview | null = null): FixtureState {
  return {
    debugHitboxes: false,
    scene: createFixture(), layout: { width: 0, height: 0 }, updated: false, fixtureMode: "two",
    combat: { enabled: false, stage: 0 },
    matchSample: initialMatchPreview(),
    artReview: artReview ? { version: artReview.version, pose: artReview.pose, facing: artReview.facing, frame: 0 } : null,
    input: {
      direction: "none", focused: false, enabled: true, composing: false, combat: true, usable: true,
      inputSeq: 0, destination: "A", moveCount: 0, bombCount: 0, last: "No mock intentions",
    },
    postMatch: {
      rematchStatus: "idle",
      rematchError: null,
      replayActive: false,
      leftMatch: false,
    },
    piecesSeed: 0,
  };
}

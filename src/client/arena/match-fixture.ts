import { formatRemainingMatchTime } from "../hud/match-timer.js";
import { DEFAULT_FIXTURE_UPGRADES, samplePlayers, type FixtureEntity, type FixtureMode, type FixtureUpgrades } from "./fixture.js";
import { applyCombatSample, fixtureEntities, type FixtureLifeSample } from "./combat-fixture.js";

// Fixture-only presentation data, not the Proposed final-outcome wire record.
const LIMIT_MS = 300_000;
export const TIME_SAMPLES = ["start", "elapsed", "last-second", "zero"] as const;
export type FixtureMatchExample = typeof TIME_SAMPLES[number] | "winner" | "time-draw";
export interface FixtureFinalParticipant {
  id: string;
  name: string;
  character: string;
  lives: number;
}
export interface FixtureFinalDisplay {
  heading: string;
  winnerName: string | null;
  participants: FixtureFinalParticipant[];
}
export interface FixtureMatchData {
  logicalTimeMs: number;
  players: FixtureLifeSample[];
  final: FixtureFinalDisplay | null;
}
export interface FixtureMatchPreview {
  enabled: boolean;
  example: FixtureMatchExample;
  data: FixtureMatchData;
}
export const MATCH_CAPTIONS: Record<FixtureMatchExample, { title: string; detail: string }> = {
  start: { title: "Match samples", detail: "Start: 05:00 from supplied logical time. Next advances one time sample." },
  elapsed: { title: "Elapsed time sample", detail: "Supplied time: 123,000 ms. No browser clock advances this sample." },
  "last-second": { title: "Last second sample", detail: "Supplied time: 299,100 ms. A partial second still displays 00:01." },
  zero: { title: "Zero — waiting", detail: "Supplied time: 300,000 ms. No final result was supplied." },
  winner: { title: "Early winner sample", detail: "Independent supplied final at 142,500 ms. Time and final lives stay fixed." },
  "time-draw": { title: "Time draw sample", detail: "Supplied final at 300,000 ms. Survivors keep their actual final lives." },
};

export function isFixtureMatchExample(value: unknown): value is FixtureMatchExample {
  return value === "start" || value === "elapsed" || value === "last-second" || value === "zero"
    || value === "winner" || value === "time-draw";
}

export function formatRemainingTime(logicalTimeMs: number): string {
  return formatRemainingMatchTime(logicalTimeMs, LIMIT_MS);
}

export function fixtureMatchData(example: FixtureMatchExample, mode: FixtureMode): FixtureMatchData {
  const times: Record<FixtureMatchExample, number> = {
    start: 0, elapsed: 123_000, "last-second": 299_100, zero: 300_000,
    winner: 142_500, "time-draw": 300_000,
  };
  const roster = samplePlayers(false, mode);
  const suppliedLives = example === "start" ? [3, 3, 3, 3]
    : example === "winner" ? [2, 0, 0, 0] : [2, 1, 3, 2];
  const suppliedOut = example === "winner" ? [false, true, true, true] : [false, false, false, false];
  const suppliedUpgrades: FixtureUpgrades[] = example === "start"
    ? roster.map(() => ({ ...DEFAULT_FIXTURE_UPGRADES }))
    : example === "winner"
      ? [
          { bombCapacity: 3, placedBombs: 0, flameRange: 3, speedLevel: 2 },
          { bombCapacity: 1, placedBombs: 0, flameRange: 1, speedLevel: 0 },
          { bombCapacity: 1, placedBombs: 0, flameRange: 2, speedLevel: 0 },
          { bombCapacity: 2, placedBombs: 0, flameRange: 1, speedLevel: 1 },
        ]
      : [
          { bombCapacity: 2, placedBombs: 0, flameRange: 2, speedLevel: 1 },
          { bombCapacity: 2, placedBombs: 0, flameRange: 1, speedLevel: 1 },
          { bombCapacity: 1, placedBombs: 0, flameRange: 2, speedLevel: 0 },
          { bombCapacity: 2, placedBombs: 0, flameRange: 1, speedLevel: 1 },
        ];
  const players = roster.map((player, index) => ({
    id: player.id, lives: suppliedLives[index]!, protected: false, eliminated: suppliedOut[index]!,
    upgrades: { ...suppliedUpgrades[index]! },
  }));
  // The selected example supplies a final explicitly. No zero-time/life test,
  // survivor count, winner selection, rule step or ambient time is involved.
  const final = example === "winner" || example === "time-draw" ? {
    heading: example === "winner" ? "Winner" : "Draw — time expired",
    winnerName: example === "winner" ? roster[0]!.name : null,
    participants: roster.map((player, index) => ({
      id: player.id, name: player.name, character: player.character, lives: suppliedLives[index]!,
    })),
  } : null;
  return { logicalTimeMs: times[example], players, final };
}

export function initialMatchPreview(mode: FixtureMode = "two"): FixtureMatchPreview {
  return { enabled: false, example: "start", data: fixtureMatchData("start", mode) };
}

export function matchFixtureEntities(base: readonly FixtureEntity[], data: Readonly<FixtureMatchData>): FixtureEntity[] {
  return applyCombatSample(base, { entities: [], removedBlockIds: [], players: data.players });
}

export function matchSampleEntities(mode: FixtureMode, updated: boolean, data: Readonly<FixtureMatchData>): FixtureEntity[] {
  return matchFixtureEntities(fixtureEntities(mode, updated, null), data);
}

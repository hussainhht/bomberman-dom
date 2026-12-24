import type { FixtureEntity, FixturePlayer } from "./fixture.js";

/** Marks left by abilities. "evidence" markers come with their own "ability". */
const effectCues = { activate: "ability", defuse: "defuse", smoke: "smoke", frost: "frost", delivery: "delivery", evidence: null } as const;

export type SceneEvent = "ability" | "defuse" | "smoke" | "frost" | "delivery" | "bomb" | "explosion" | "pickup" | "poison" | "hurt" | "eliminated";

interface PlayerStatus { lives: number; eliminated: boolean; poisoned: boolean; upgrades: number }

function status(player: Readonly<FixturePlayer>): PlayerStatus {
  const { bombCapacity = 0, flameRange = 0, speedLevel = 0 } = player.upgrades ?? {};
  return {
    lives: player.lives, eliminated: player.eliminated === true, poisoned: player.poisoned === true,
    upgrades: bombCapacity + flameRange + speedLevel,
  };
}

/**
 * Turns successive displayed scenes into one-shot cosmetic cues. It only reads
 * confirmed entities, so a cue can never change or delay the match.
 */
export function createSceneEventTracker() {
  let bombs = new Set<string>();
  let flames = new Set<string>();
  let effects = new Set<string>();
  let players = new Map<string, PlayerStatus>();
  let primed = false;

  return {
    /** The first scene after a reset is the baseline and reports nothing. */
    update(entities: readonly FixtureEntity[], localPlayerId: string | null): Set<SceneEvent> {
      const events = new Set<SceneEvent>();
      const nextBombs = new Set<string>();
      const nextFlames = new Set<string>();
      const nextEffects = new Set<string>();
      const nextPlayers = new Map<string, PlayerStatus>();
      for (const entity of entities) {
        if (entity.kind === "bomb") {
          nextBombs.add(entity.id);
          if (!bombs.has(entity.id)) events.add("bomb");
        } else if (entity.kind === "flame") {
          nextFlames.add(entity.id);
          if (!flames.has(entity.id)) events.add("explosion");
        } else if (entity.kind === "effect") {
          nextEffects.add(entity.id);
          const cue = effectCues[entity.effect];
          if (cue && !effects.has(entity.id)) events.add(cue);
        } else if (entity.kind === "player") {
          const next = status(entity);
          const before = players.get(entity.id);
          nextPlayers.set(entity.id, next);
          if (!before) continue;
          if (next.eliminated && !before.eliminated) events.add("eliminated");
          else if (next.lives < before.lives) events.add("hurt");
          // Other players collect upgrades off-screen from the local player's focus.
          if (entity.id !== localPlayerId) continue;
          if (next.upgrades > before.upgrades) events.add("pickup");
          if (next.poisoned && !before.poisoned) events.add("poison");
        }
      }
      bombs = nextBombs;
      flames = nextFlames;
      effects = nextEffects;
      players = nextPlayers;
      if (!primed) {
        primed = true;
        events.clear();
      }
      return events;
    },
    reset(): void {
      bombs = new Set();
      flames = new Set();
      effects = new Set();
      players = new Map();
      primed = false;
    },
  };
}

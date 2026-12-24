// Bad Blood's signature abilities. Every effect is decided here, inside the
// fixed step, from logical match time and the supplied board. Nothing in this
// file runs in Classic.
import {
  ABILITIES, ABILITY_OPENING_DELAY_MS, ABILITY_TUNING, abilityForCharacter,
  type AbilityDefinition, type AbilityEffectRecord, type AbilityId, type PlayerAbilityState,
} from "../shared/abilities.js";
import type {
  AuthoritativeBombRecord, AuthoritativePickupRecord, AuthoritativeWarningRecord,
} from "../client/arena/match-consumer.js";
import type { MatchPlayerState } from "./match.js";

export type AbilityRejection =
  | "ABILITIES_DISABLED" | "PLAYER_NOT_ACTIVE" | "ABILITY_NOT_READY"
  | "ABILITY_USED_UP" | "ABILITY_NO_TARGET" | "ABILITY_BLOCKED";

/** `privateBombId` names a fake to its owner alone. Snapshots never reveal it. */
export type AbilityResult =
  | { ok: true; privateBombId?: string }
  | { ok: false; code: AbilityRejection; message: string };

type Cell = { x: number; y: number };

/** The tables of the step being computed. Abilities edit them in place. */
export interface AbilityBoard {
  now: number;
  players: Record<string, MatchPlayerState>;
  blocks: Record<string, { id: string; x: number; y: number }>;
  bombs: Record<string, AuthoritativeBombRecord>;
  pickups: Record<string, AuthoritativePickupRecord>;
  warnings: Record<string, AuthoritativeWarningRecord>;
  effects: Record<string, AbilityEffectRecord>;
  decoys: Record<string, true>;
  hiddenDrops: Record<string, { kind: AuthoritativePickupRecord["kind"] }>;
  counters: { bomb: number; effect: number };
  limits: { bombCapacity: number; flameRange: number; speedLevel: number };
  bombFuseMs: number;
  bombRange(player: MatchPlayerState): number;
  isWall(x: number, y: number): boolean;
  /** Everyone standing on a new bomb may walk off it. */
  allowExit(cell: Cell): void;
  breakBlock(blockId: string, playerId: string): void;
  refreshSpeed(player: MatchPlayerState): void;
}

const EFFECT_MS = { activate: 600, defuse: 700, smoke: 700, frost: 900, searched: 2_000 } as const;

export function initialAbilityState(characterId: string): PlayerAbilityState {
  return {
    readyAtMs: ABILITY_OPENING_DELAY_MS,
    cooldownMs: ABILITY_OPENING_DELAY_MS,
    usesLeft: abilityForCharacter(characterId).maxUses,
    armedBombId: null,
    hasteUntilMs: 0,
    surgeUntilMs: 0,
    slowUntilMs: 0,
    slowImmuneUntilMs: 0,
  };
}

/** Speed multiplier from abilities. Exactly 1 in Classic. */
export function abilitySpeedFactor(player: MatchPlayerState, now: number): number {
  const ability = player.ability;
  if (!ability) return 1;
  return (ability.hasteUntilMs > now ? ABILITY_TUNING.hasteFactor : 1)
    * (ability.slowUntilMs > now ? ABILITY_TUNING.slowFactor : 1);
}

const reject = (code: AbilityRejection, message: string): AbilityResult => ({ ok: false, code, message });
const cellOf = (point: Cell): Cell => ({ x: Math.floor(point.x), y: Math.floor(point.y) });
const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
const distance = (player: Cell, cell: Cell) => Math.hypot(player.x - cell.x - 0.5, player.y - cell.y - 0.5);

export function addEffect(board: Pick<AbilityBoard, "effects" | "counters" | "now">, kind: AbilityEffectRecord["kind"],
  ownerPlayerId: string, cell: Cell, durationMs: number, extra: Pick<AbilityEffectRecord, "targetPlayerId" | "pickup"> = {}): void {
  board.counters.effect++;
  const id = `effect_${board.counters.effect}`;
  board.effects[id] = { id, kind, ownerPlayerId, x: cell.x, y: cell.y, startedAtMs: board.now, endsAtMs: board.now + durationMs, ...extra };
}

export function clearEvidence(effects: AbilityBoard["effects"], cell: Cell): void {
  for (const effect of Object.values(effects)) {
    if (effect.kind === "evidence" && same(effect, cell)) delete effects[effect.id];
  }
}

export function smokeOut(board: Pick<AbilityBoard, "effects" | "counters" | "now">, bomb: AuthoritativeBombRecord): void {
  addEffect(board, "smoke", bomb.ownerPlayerId, cellOf(bomb), EFFECT_MS.smoke);
}

function openForBomb(board: AbilityBoard, cell: Cell): boolean {
  return !board.isWall(cell.x, cell.y)
    && !Object.values(board.blocks).some(block => same(block, cell))
    && !Object.values(board.bombs).some(bomb => same(cellOf(bomb), cell))
    && !Object.values(board.warnings).some(warning => same(warning, cell));
}

function plant(board: AbilityBoard, player: MatchPlayerState, cell: Cell, fuseMs: number,
  variant?: AuthoritativeBombRecord["variant"]): string {
  board.counters.bomb++;
  const id = `bomb_${board.counters.bomb}`;
  board.bombs[id] = {
    id, ownerPlayerId: player.id, x: cell.x, y: cell.y,
    placedAtMs: board.now, explodeAtMs: board.now + fuseMs, range: board.bombRange(player),
    stationary: true, source: "player", ...(variant ? { variant } : {}),
  };
  board.allowExit(cell);
  return id;
}

type Effect = (board: AbilityBoard, player: MatchPlayerState, ability: PlayerAbilityState, definition: AbilityDefinition) => AbilityResult;

const NEEDS = ["bombCapacity", "flameRange", "speedLevel"] as const;
const NEED_KINDS = { bombCapacity: "bomb_capacity", flameRange: "flame_range", speedLevel: "speed" } as const;

/** Add a character's ability by adding its definition and one entry here. */
const EFFECTS: Record<AbilityId, Effect> = {
  remote_reaction(board, player, ability) {
    if (player.placedBombs >= player.bombCapacity) return reject("ABILITY_BLOCKED", "Every bomb you own is already down.");
    const cell = cellOf(player);
    if (!openForBomb(board, cell)) return reject("ABILITY_BLOCKED", "There is no room for a bomb here.");
    ability.armedBombId = plant(board, player, cell, ABILITY_TUNING.remoteFuseMs, "remote");
    player.placedBombs++;
    return { ok: true };
  },

  full_send(board, player, ability, definition) {
    ability.hasteUntilMs = board.now + definition.durationMs;
    board.refreshSpeed(player);
    return { ok: true };
  },

  quiet_cleanup(board, player) {
    const [bomb] = Object.values(board.bombs)
      .filter(candidate => candidate.source === "player" && candidate.explodeAtMs > board.now
        && distance(player, cellOf(candidate)) <= ABILITY_TUNING.defuseRadius)
      .sort((a, b) => distance(player, cellOf(a)) - distance(player, cellOf(b)) || a.explodeAtMs - b.explodeAtMs);
    if (!bomb) return reject("ABILITY_NO_TARGET", "No bomb close enough.");
    delete board.bombs[bomb.id];
    if (board.decoys[bomb.id]) delete board.decoys[bomb.id];
    else {
      const owner = board.players[bomb.ownerPlayerId];
      if (owner) owner.placedBombs = Math.max(0, owner.placedBombs - 1);
    }
    addEffect(board, "defuse", player.id, cellOf(bomb), EFFECT_MS.defuse);
    return { ok: true };
  },

  search_warrant(board, player, _ability, definition) {
    const nearby = Object.values(board.blocks)
      .filter(block => distance(player, block) <= ABILITY_TUNING.warrantRadius)
      .sort((a, b) => distance(player, a) - distance(player, b));
    // Refusing only when no crate is in reach keeps a refusal from being a free peek.
    if (nearby.length === 0) return reject("ABILITY_NO_TARGET", "No crates close enough to search.");
    const opened = nearby.find(block => {
      const drop = board.hiddenDrops[block.id];
      return drop !== undefined && drop.kind !== "poison";
    });
    for (const block of nearby) {
      const drop = board.hiddenDrops[block.id];
      if (block === opened) continue;
      clearEvidence(board.effects, block);
      // Empty crates are crossed off for a moment, so every search visibly finds something out.
      if (drop) addEffect(board, "evidence", player.id, block, definition.durationMs, { pickup: drop.kind });
      else addEffect(board, "evidence", player.id, block, EFFECT_MS.searched);
    }
    if (opened) board.breakBlock(opened.id, player.id);
    return { ok: true };
  },

  house_special(board, player) {
    const cell = cellOf(player);
    if (!openForBomb(board, cell)) return reject("ABILITY_BLOCKED", "There is no room for a bomb here.");
    // A fake costs no capacity, which is also the tell an attentive rival can use.
    const id = plant(board, player, cell, board.bombFuseMs);
    board.decoys[id] = true;
    return { ok: true, privateBombId: id };
  },

  fine_print(board, player, _ability, definition) {
    const [need] = NEEDS.filter(key => player[key] < board.limits[key])
      .sort((a, b) => player[a] / board.limits[a] - player[b] / board.limits[b] || NEEDS.indexOf(a) - NEEDS.indexOf(b));
    if (!need) return reject("ABILITY_NO_TARGET", "You already have every upgrade.");
    const from = cellOf(player);
    const open = (cell: Cell) => openForBomb(board, cell) && !Object.values(board.pickups).some(pickup => same(pickup, cell))
      && !Object.values(board.effects).some(effect => effect.kind === "delivery" && same(effect, cell));
    const ahead = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
    for (const step of [ahead[player.facing], ahead.down, ahead.right, ahead.up, ahead.left]) {
      let landing: Cell | null = null;
      for (let reach = 1; reach <= ABILITY_TUNING.deliveryReach; reach++) {
        const cell = { x: from.x + step.x * reach, y: from.y + step.y * reach };
        if (!open(cell)) break;
        landing = cell;
      }
      if (landing) {
        addEffect(board, "delivery", player.id, landing, definition.durationMs, { pickup: NEED_KINDS[need] });
        return { ok: true };
      }
    }
    return reject("ABILITY_BLOCKED", "Nowhere to deliver it.");
  },

  blowout(board, _player, ability, definition) {
    ability.surgeUntilMs = board.now + definition.durationMs;
    return { ok: true };
  },

  frozen_assets(board, player, _ability, definition) {
    const reach = (other: MatchPlayerState) => Math.hypot(other.x - player.x, other.y - player.y);
    const [target] = Object.values(board.players)
      .filter(other => other.id !== player.id && !other.eliminated && other.ability !== undefined
        && other.protectedUntilMs <= board.now && other.ability.slowImmuneUntilMs <= board.now
        && reach(other) <= ABILITY_TUNING.slowRadius)
      .sort((a, b) => reach(a) - reach(b) || (a.id < b.id ? -1 : 1));
    if (!target?.ability) return reject("ABILITY_NO_TARGET", "Nobody close enough to slow.");
    target.ability.slowUntilMs = board.now + definition.durationMs;
    target.ability.slowImmuneUntilMs = board.now + ABILITY_TUNING.slowImmunityMs;
    board.refreshSpeed(target);
    addEffect(board, "frost", player.id, cellOf(target), EFFECT_MS.frost, { targetPlayerId: target.id });
    return { ok: true };
  },
};

/** One press of the ability key. A refusal never costs the cooldown. */
export function useAbility(board: AbilityBoard, player: MatchPlayerState | undefined): AbilityResult {
  if (!player || player.eliminated) return reject("PLAYER_NOT_ACTIVE", "Player is not active.");
  const ability = player.ability;
  if (!ability) return reject("ABILITIES_DISABLED", "Abilities are only available in Bad Blood.");

  // The second press belongs to the first one, so it ignores the cooldown.
  const armed = ability.armedBombId ? board.bombs[ability.armedBombId] : undefined;
  if (armed) {
    if (board.now - armed.placedAtMs < ABILITY_TUNING.remoteArmMs) return reject("ABILITY_NOT_READY", "Still arming.");
    board.bombs[armed.id] = { ...armed, explodeAtMs: board.now };
    ability.armedBombId = null;
    return { ok: true };
  }
  if (ability.usesLeft === 0) return reject("ABILITY_USED_UP", "No uses left this match.");
  if (board.now < ability.readyAtMs) return reject("ABILITY_NOT_READY", "Not ready yet.");

  const definition = abilityForCharacter(player.characterId);
  const result = EFFECTS[definition.id](board, player, ability, definition);
  if (!result.ok) return result;
  ability.readyAtMs = board.now + definition.cooldownMs;
  ability.cooldownMs = definition.cooldownMs;
  if (ability.usesLeft !== null) ability.usesLeft--;
  // A fake must look like any other bomb being placed.
  if (definition.id !== ABILITIES.house_special.id) addEffect(board, "activate", player.id, cellOf(player), EFFECT_MS.activate);
  return result;
}

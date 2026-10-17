import { div, element, li, p, span, ul, type DeepReadonly, type Definitions, type ViewContext } from "Rel3c";
import type { Facing } from "../../game/movementSnapshot.js";
import {
  isMoveDirection,
  readGameStart,
  readGameUpdate,
  type GameStartMessage,
  type GameUpdateMessage,
  type MoveDirection,
} from "../../shared/protocol/game.js";
import type { CommonMessage } from "../../shared/protocol/common.js";
import { createMovementInput } from "../gameplay/movement-input.js";
import { keyboardScope, timeoutScheduler } from "../input/rel3c.js";

// Placeholder movement view for C5: validated authoritative positions as plain data,
// with a DOM board and a text readout. It is presentation only and holds no sockets,
// events or timers in state; Bader's arena display replaces the board later.

export type MatchPlayerView = {
  id: string;
  slot: number;
  nickname: string;
  x: number;
  y: number;
  facing: Facing;
  direction: MoveDirection;
  acceptedInputSeq: number;
  settledInputSeq: number;
};
export type MatchCellView = { id: string; x: number; y: number; kind: "wall" | "block" };
export type MatchView = {
  id: string;
  seq: number;
  tick: number;
  matchTimeMs: number;
  // Authoritative limit from game:start; remaining time is derived, never stored.
  matchLimitMs: number;
  columns: number;
  rows: number;
  cells: MatchCellView[];
  players: MatchPlayerView[];
};

const asMessage = (value: unknown): CommonMessage | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? (value as CommonMessage) : undefined;

// Action input guards: only complete, validated server messages become state.
export const isMatchStartInput = (value: unknown): value is GameStartMessage => {
  const message = asMessage(value);
  return message !== undefined && readGameStart(message) !== undefined;
};
export const isMatchUpdateInput = (value: unknown): value is GameUpdateMessage => {
  const message = asMessage(value);
  return message !== undefined && readGameUpdate(message) !== undefined;
};

// HUD remaining time from authoritative logical time only. Reaching zero is display
// only: the match ends when the server publishes its final result, never locally.
export const matchRemainingMs = (view: { matchTimeMs: number; matchLimitMs: number }): number =>
  Math.max(0, view.matchLimitMs - view.matchTimeMs);

export function formatClock(ms: number): string {
  const seconds = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function createMatchView(start: DeepReadonly<GameStartMessage>): MatchView {
  const { map, state } = start.payload;
  const cells: MatchCellView[] = [];
  map.walls.forEach((row, y) =>
    [...row].forEach((tile, x) => {
      if (tile === "#") cells.push({ id: `wall:${x},${y}`, x, y, kind: "wall" });
    }),
  );
  for (const { x, y } of map.blocks) cells.push({ id: `block:${x},${y}`, x, y, kind: "block" });
  return {
    id: start.matchId,
    seq: start.seq,
    tick: start.tick,
    matchTimeMs: start.matchTimeMs,
    matchLimitMs: start.payload.configuration.matchLimitMs,
    columns: map.columns,
    rows: map.rows,
    cells,
    // Roster order is the server's admission order; the key is the player UUID.
    players: Object.entries(state.players).map(([id, player], slot) => ({
      id,
      slot,
      nickname: player.nickname,
      x: player.x,
      y: player.y,
      facing: player.facing,
      direction: player.movement.direction,
      acceptedInputSeq: player.movement.acceptedInputSeq,
      settledInputSeq: player.movement.settledInputSeq,
    })),
  };
}

// Applies a newer update to the same match in place, so keyed player nodes persist.
// Returns false (changing nothing) for another match, stale or unknown-player data.
export function applyMatchUpdate(view: MatchView, update: DeepReadonly<GameUpdateMessage>): boolean {
  const players = update.payload.state.players;
  if (update.matchId !== view.id || update.seq <= view.seq || update.tick < view.tick) return false;
  const ids = Object.keys(players);
  if (ids.length !== view.players.length || !view.players.every((player) => Object.hasOwn(players, player.id))) return false;
  for (const player of view.players) {
    const next = players[player.id]!;
    player.x = next.x;
    player.y = next.y;
    player.facing = next.facing;
    player.direction = next.movement.direction;
    player.acceptedInputSeq = next.movement.acceptedInputSeq;
    player.settledInputSeq = next.movement.settledInputSeq;
  }
  view.seq = update.seq;
  view.tick = update.tick;
  view.matchTimeMs = update.matchTimeMs;
  return true;
}

export const CELL_PX = 24;
const BODY_HALF = 0.35;

type PanelState = { match: MatchView | null };

export type MovementEffects = {
  sendMovement: (direction: MoveDirection) => unknown;
  // Registers the scope's input owner for chat/focus clearing; returns its unregister.
  registerGameplayInput?: (owner: { reset(): void }) => () => void;
};

// The movement panel's scope owns its controller, refresh timer and owner
// registration, and releases all three when the match view goes away. The shared
// socket is never touched here.
export function createMovementPanel<S extends PanelState, D extends Definitions<S>>(
  context: ViewContext<S, D>,
  effects: MovementEffects,
) {
  const input = createMovementInput({
    scheduler: timeoutScheduler,
    sendMovement: (direction) => {
      if (isMoveDirection(direction)) effects.sendMovement(direction);
    },
  });
  const unregister = effects.registerGameplayInput?.({ reset: () => input.controller.reset() });
  // Take focus once so keys work immediately, unless the player is typing elsewhere.
  const cancelFocus = context.schedule("normal", () => {
    const active = typeof document === "undefined" ? null : document.activeElement;
    if (active instanceof Element && active.closest("input, textarea, select") !== null) return;
    document.getElementById("match-arena")?.focus();
  });
  context.onDispose(() => {
    cancelFocus();
    unregister?.();
    input.dispose();
  });

  const matchOf = (state: DeepReadonly<S>) => state.match as DeepReadonly<MatchView> | null;
  const cells = context.derive((state) => matchOf(state)?.cells ?? []);
  const players = context.derive((state) => matchOf(state)?.players ?? []);
  return element(
    "section",
    {
      id: "match-arena",
      class: "match-arena",
      tabindex: 0,
      role: "group",
      "aria-label": "Match movement check",
      "aria-describedby": "match-help",
      ...keyboardScope(input.controller),
    },
    element("h3", "Match movement check"),
    p({ id: "match-help", class: "match-help" }, "Click the board, then hold WASD or the arrow keys. Positions below come only from the server."),
    p(
      { id: "match-status", role: "status" },
      context.derive((state) => {
        const match = matchOf(state);
        return match ? `Tick ${match.tick} · update ${match.seq}` : "";
      }),
    ),
    p(
      { id: "match-clock" },
      context.derive((state) => {
        const match = matchOf(state);
        return match
          ? `Match time ${match.matchTimeMs.toFixed(1)} ms · limit ${match.matchLimitMs} ms · remaining ${formatClock(matchRemainingMs(match))}`
          : "";
      }),
    ),
    div(
      {
        id: "match-board",
        class: "match-board",
        style: {
          width: context.derive((state) => `${(matchOf(state)?.columns ?? 0) * CELL_PX}px`),
          height: context.derive((state) => `${(matchOf(state)?.rows ?? 0) * CELL_PX}px`),
        },
      },
      context.keyed(cells, (cell) => cell.id, (cell) =>
        div({
          class: cell.derive(() => `match-cell ${cell.value.kind}`),
          style: { transform: cell.derive(() => `translate(${cell.value.x * CELL_PX}px, ${cell.value.y * CELL_PX}px)`) },
        }),
      ),
      context.keyed(players, (player) => player.id, (player) =>
        div({
          class: player.derive(() => `match-player p${player.value.slot}`),
          "data-player": player.derive(() => player.value.id),
          "data-x": player.derive(() => player.value.x),
          "data-y": player.derive(() => player.value.y),
          style: {
            transform: player.derive(
              () => `translate(${(player.value.x - BODY_HALF) * CELL_PX}px, ${(player.value.y - BODY_HALF) * CELL_PX}px)`,
            ),
          },
        }),
      ),
    ),
    ul(
      { id: "match-players" },
      context.keyed(players, (player) => player.id, (player) =>
        li(
          { class: "match-player-row", "data-player": player.derive(() => player.value.id) },
          span({ class: "match-name", dir: "auto" }, player.item.nickname),
          span(
            { class: "match-position" },
            player.derive(() => ` x=${player.value.x.toFixed(3)} y=${player.value.y.toFixed(3)}`),
          ),
          span({ class: "match-direction" }, player.derive(() => ` · ${player.value.direction}`)),
        ),
      ),
    ),
  );
}

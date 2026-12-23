import { div, span, type DeepReadonly, type ViewContext } from "Rel3c";
import { ARENA, TILE_SIZE } from "../arena/geometry.js";
import {
  eventGroundSpots,
  MATCH_EVENT_COPY,
  type MatchEventState,
} from "../arena/match-events.js";

interface EventGroundInput {
  matchId: string | null;
  columns: number;
  rows: number;
  event: MatchEventState;
}

const SKY_PARTICLES = Array.from({ length: 32 }, (_, index) => {
  const tier = index % 3 === 0 ? "l" : index % 2 === 0 ? "m" : "s";
  const left = ((index * 37 + 11) % 98) + 1;
  const duration = tier === "l" ? 4.4 + (index % 4) * 0.45 : tier === "m" ? 5.6 + (index % 5) * 0.5 : 7.0 + (index % 5) * 0.6;
  const delay = -((index * 0.73) % duration);
  const drift = ((index % 5) - 2) * 18;
  return { id: index, tier, left, duration, delay, drift };
});

const GARLAND_BULBS = Array.from({ length: 14 }, (_, index) => ({
  id: index,
  color: (["red", "gold", "green", "ice"] as const)[index % 4]!,
  leftPct: 4 + (index / 13) * 92,
  delay: (index % 4) * 0.35,
}));

/**
 * Ground-level snow spots / dust / crystal dusting anchored directly onto the
 * playable floor beneath players, bombs, flames, and pickups.
 */
export function createArenaEventGround<S extends object>(
  context: ViewContext<S, any>,
  read: (state: DeepReadonly<S>) => EventGroundInput,
) {
  const { derive } = context;
  const spots = context.computed(state => {
    const { matchId, event } = read(state);
    return eventGroundSpots(matchId ?? "arena", event.occurrence || 1, 28);
  });

  return div({
    class: derive(state => {
      const { kind, phase } = read(state).event;
      return `arena-event-ground${kind ? ` is-${kind} phase-${phase}` : ""}`;
    }),
    "aria-hidden": "true",
    style: {
      left: `${ARENA.originX + TILE_SIZE}px`,
      top: `${ARENA.originY + TILE_SIZE}px`,
      width: derive(state => `${Math.max(0, read(state).columns - 2) * TILE_SIZE}px`),
      height: derive(state => `${Math.max(0, read(state).rows - 2) * TILE_SIZE}px`),
    },
  },
    div({ class: "arena-event-ground-dust" }),
    div({ class: "arena-event-ground-spots" },
      Array.from({ length: 28 }, (_, index) => span({
        class: derive(() => {
          const spot = spots.value[index]!;
          return `event-ground-spot variant-${spot.variant} tier-${spot.tier}`;
        }),
        style: {
          left: derive(() => `${spots.value[index]!.xPct.toFixed(2)}%`),
          top: derive(() => `${spots.value[index]!.yPct.toFixed(2)}%`),
          width: derive(() => `${spots.value[index]!.sizePx}px`),
          height: derive(() => `${spots.value[index]!.sizePx}px`),
        },
      })),
    ),
    div({ class: "arena-christmas-garland top" },
      GARLAND_BULBS.map(bulb => span({
        class: `garland-bulb bulb-${bulb.color}`,
        style: { left: `${bulb.leftPct.toFixed(2)}%`, animationDelay: `${bulb.delay.toFixed(2)}s` },
      })),
    ),
    div({ class: "arena-christmas-garland bottom" },
      GARLAND_BULBS.map(bulb => span({
        class: `garland-bulb bulb-${bulb.color}`,
        style: { left: `${bulb.leftPct.toFixed(2)}%`, animationDelay: `${(bulb.delay + 0.2).toFixed(2)}s` },
      })),
    ),
  );
}

/**
 * Viewport-level falling snow / sandstorm / blue-sky particles and compact
 * non-blocking announcement pill.
 */
export function createArenaEventSky<S extends object>(
  context: ViewContext<S, any>,
  readEvent: (state: DeepReadonly<S>) => MatchEventState,
) {
  const { derive } = context;

  return div({
    class: derive(state => {
      const { kind, phase } = readEvent(state);
      return `arena-event-overlay${kind ? ` is-${kind} phase-${phase}` : ""}`;
    }),
    "aria-hidden": "true",
  },
    div({ class: "arena-event-vignette" }),
    div({ class: "arena-event-sky" },
      SKY_PARTICLES.map(particle => span({
        class: `event-particle size-${particle.tier}`,
        style: {
          left: `${particle.left}%`,
          "--fall-duration": `${particle.duration.toFixed(2)}s`,
          "--fall-delay": `${particle.delay.toFixed(2)}s`,
          "--fall-drift": `${particle.drift}px`,
        },
      })),
    ),
    context.when(derive(state => {
      const event = readEvent(state);
      return event.kind !== null && event.announce;
    }), () =>
      div({
        class: derive(state => `arena-event-banner is-${readEvent(state).kind ?? "snowfall"}`),
        role: "status",
      },
        span({ class: "arena-event-badge" }, derive(state => {
          const kind = readEvent(state).kind;
          return kind ? MATCH_EVENT_COPY[kind].badge : "";
        })),
        div({ class: "arena-event-copy" },
          span({ class: "arena-event-title" }, derive(state => {
            const kind = readEvent(state).kind;
            return kind ? MATCH_EVENT_COPY[kind].title : "";
          })),
          span({ class: "arena-event-subtitle" }, derive(state => {
            const kind = readEvent(state).kind;
            return kind ? MATCH_EVENT_COPY[kind].subtitle : "";
          })),
        ),
      ),
    ),
  );
}

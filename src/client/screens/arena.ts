import { createDesertTerrain } from '../arena/desert-terrain.js';
import { hitboxShortcut, hitboxStyle } from "../arena/hitboxes.js";
import { gusIdleClass } from "../arena/gus-parade-idle.js";
import { walterIdleClass } from "../arena/walter-purity-idle.js";
import { jesseIdleClass } from "../arena/jesse-idle.js";
import { button, div, element, input as textInput, label, p, span, type ViewContext } from "Rel3c";
import { arenaMapScale, cellCenter, fitStage, frameTransform, entityFrame, namePlacement, getPlayerSpritePosition } from "../arena/geometry.js";
import { combatEntityClass, PICKUP_GLYPHS, PICKUP_LABELS } from "../arena/combat-fixture.js";
import type { FixturePlayer, FixtureEntity, FixtureCell } from "../arena/fixture.js";
import { wallEntities } from "../arena/map-pieces.js";
import { replayStore } from "../replay/store.js";
import { createMatchReplayOverlay } from "../replay/overlay.js";
import type { ChatMessageSummary } from "../session/lifecycle.js";
import type { AuthoritativeOutcomeRecord } from "../arena/match-consumer.js";
import { idleSpriteTransform, isWalterIdle } from "../arena/player-animation.js";
import type { KeyboardPartnerView } from "../state.js";
import type { ReplayReadiness } from "../replay/types.js";
import { LOCAL_KEY_LINE, PARTNER_KEY_LINE, TESTING_DISCLAIMER } from "../testing/same-keyboard.js";

export interface ArenaCommands {
  sendChat(text: string): void;
  setChatDraft(draft: string): void;
  textFocus(): void;
  playAgain(): void;
  openReplay(): void;
  closeReplay(): void;
  leave(): void;
}

export interface ArenaStateProps {
  debugHitboxes?: boolean;
  layout: { width: number; height: number };
  screen: string;
  roomId: string | null;
  connectionStatus: string;
  matchId: string | null;
  matchTime: string;
  sceneEntities: FixtureEntity[];
  arenaMap: { settingId: string; columns: number; rows: number; walls: readonly string[]; artwork: boolean };
  chatMessages: ChatMessageSummary[];
  chatDraft: string;
  outcome: AuthoritativeOutcomeRecord | null;
  keyboardPartner?: KeyboardPartnerView;
  postMatch: {
    rematchStatus: "idle" | "pending" | "failed";
    rematchError: string | null;
    replayActive: boolean;
    replayReadiness: ReplayReadiness | null;
    leftMatch?: boolean;
  };
}

function replayNotice(readiness: ReplayReadiness | null): string {
  if (readiness?.status === "preparing") return "Preparing replay…";
  if (readiness?.status === "unavailable") {
    if (readiness.reason === "sequence-gap") return "Replay unavailable because some match updates were missing.";
    if (readiness.reason === "action-limit" || readiness.reason === "byte-limit" || readiness.reason === "baseline-limit") {
      return "Replay unavailable because this match reached the recording limit.";
    }
    if (readiness.reason === "worker-timeout" || readiness.reason === "worker-backlog") {
      return "Replay unavailable because recording could not keep up.";
    }
  }
  return "A complete replay is unavailable for this match.";
}

const hasOnlineRoom = (state: Pick<ArenaStateProps, "connectionStatus" | "roomId">) =>
  state.connectionStatus === "open" && state.roomId !== null;

const replayIdleVariants: Readonly<Record<string, readonly string[]>> = {
  walter: ["purity"],
  jesse: ["beanie", "yo", "phone"],
  gus: ["tie", "wipe", "smile"],
};

const replayPickupClasses = ["bomb_capacity", "bomb_capacity skin-meth", "flame_range", "speed", "poison"];

function arenaCells(columns: number, rows: number): FixtureCell[] {
  return Array.from({ length: columns * rows }, (_, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    return { id: `cell-${column}-${row}`, column, row,
      corner: (column === 1 || column === columns - 2) && (row === 1 || row === rows - 2) };
  });
}

export function createArenaScreen<TState extends ArenaStateProps>(
  context: ViewContext<TState, any>,
  inputScope: { onKey?: any; on?: any },
  commands: ArenaCommands,
) {
  const { derive, keyed } = context;
  const captureReadiness = context.computed(state => {
    const readiness = state.postMatch.replayReadiness;
    return readiness?.matchId === state.matchId ? readiness : null;
  });
  const terrain = createDesertTerrain(context, state => ({
    settingId:state.arenaMap?.settingId ?? 'super_meth_lab',
    columns:state.arenaMap?.columns ?? 13, rows:state.arenaMap?.rows ?? 11,
    walls:state.arenaMap.walls,
  }));

  const fit = context.computed(state => {
    const { width, height } = state.layout;
    const small = width < 1024 || height < 576;
    const noticeHeight = small ? 64 : 0;
    const fitted = fitStage(width, Math.max(0, height - noticeHeight));
    return { ...fitted, top: fitted.top + noticeHeight, small };
  });

  const players = derive(state => {
    const roster = state.sceneEntities.filter(
      (entity): entity is FixturePlayer => entity.kind === "player",
    );
    const order = ["walter", "jesse", "mike", "hank", "gus"];
    return roster.sort((a, b) => order.indexOf(a.appearance) - order.indexOf(b.appearance));
  });

  const handleSendChat = () => {
    if (!hasOnlineRoom(context.state)) return;
    const text = context.state.chatDraft.trim();
    if (text.length > 0) {
      commands.sendChat(text);
      commands.setChatDraft("");
    }
  };

  return element("div", { class: "arena-screen-wrapper" },
    div({
      class: derive(state => `design-stage match-enabled combat-enabled${state.screen === "results" ? " results-active" : ""}`),
      style: {
        transform: derive(() => `translate(${fit.value.left}px, ${fit.value.top}px) scale(${fit.value.scale})`),
        visibility: derive(() => fit.value.scale > 0 ? "visible" : "hidden"),
      },
    },
      div({ class: "replay-art", "aria-hidden": "true" },
        replayPickupClasses.map(pickup => span({ class: `pickup ${pickup}` })),
      ),
      // Top HUD
      element("header", { class: "hud" },
        div({ class: "brand" },
          element("h1", "Bombing Bad"),
          div({ class: "match-time", "aria-label": "Authoritative match time remaining" },
            span({ class: "match-time-label" }, "MATCH TIME"),
            span({ class: "match-time-digits", dir: "ltr" }, derive(state => state.matchTime)),
          ),
        ),
        div({ class: "roster", "aria-label": "Match players" },
          keyed(players, player => player.id, player =>
            div({
              class: player.derive(() => `player-card${player.value.eliminated ? " eliminated" : ""}${player.value.protected ? " protected" : ""}`),
              "data-player-card": player.item.id,
            },
              span({ class: player.derive(() => `identity ${player.value.appearance}`), "aria-hidden": "true" }),
              span({ class: `replay-art ${player.value.appearance}`, "aria-hidden": "true" },
                span({ class: "player-sprite idle" }),
                span({ class: "player-sprite walk" }),
                (replayIdleVariants[player.value.appearance] ?? []).map(variant =>
                  span({ class: `player-sprite idle idle-${variant}` }),
                ),
              ),
              div({ class: "card-text" },
                span({ class: "card-name", dir: "auto" }, player.item.name),
                p({ class: "card-details" },
                  span({ class: "card-character" }, player.item.character), " · ",
                  span({ class: "lives", role: "img", "aria-label": player.derive(() => `${player.value.lives} lives remaining`) },
                    [0, 1, 2].map(slot => span({
                      class: player.derive(() => `life-slot ${slot < player.value.lives ? "full" : "empty"}`),
                      "aria-hidden": "true",
                    }, player.derive(() => slot < player.value.lives ? "♥" : "♡"))),
                  ),
                ),
                div({ class: "card-upgrades" },
                  span({ class: "upgrade-stat bomb-stat", title: "Placed bombs / capacity" },
                    span({ class: "upgrade-badge bomb-badge", "aria-hidden": "true" }, "B"),
                    span({ class: "upgrade-value" }, player.derive(() => {
                      const u = player.value.upgrades ?? { bombCapacity: 1, placedBombs: 0 };
                      return `${u.placedBombs}/${u.bombCapacity}`;
                    })),
                  ),
                  span({ class: "upgrade-stat range-stat", title: "Flame range" },
                    span({ class: "upgrade-badge range-badge", "aria-hidden": "true" }, "R"),
                    span({ class: "upgrade-value" }, player.derive(() => {
                      const u = player.value.upgrades ?? { flameRange: 1 };
                      return `${u.flameRange}`;
                    })),
                  ),
                  span({ class: "upgrade-stat speed-stat", title: "Speed level" },
                    span({ class: "upgrade-badge speed-badge", "aria-hidden": "true" }, "S"),
                    span({ class: "upgrade-value" }, player.derive(() => {
                      const u = player.value.upgrades ?? { speedLevel: 0 };
                      return `+${u.speedLevel * 15}%`;
                    })),
                  ),
                ),
                p({ class: "combat-player-status" }, player.derive(() =>
                  player.value.eliminated ? "ELIMINATED"
                    : player.value.protected ? "PROTECTED"
                    : "ACTIVE",
                )),
              ),
            ),
          ),
        ),
      ),

      // Authoritative map dimensions and assets for the selected room.
      element("section", {
        class: terrain.className,
        style: { transform: derive(state => `scale(${arenaMapScale(state.arenaMap.rows)})`), transformOrigin: "top left" },
        tabIndex: 0,
        ...inputScope,
        onKey: hitboxShortcut(() => context.actions.toggleHitboxes!(), inputScope.onKey),
        "aria-label": derive(state => `${state.arenaMap.columns} by ${state.arenaMap.rows} Bomberman arena`),
      },
        terrain.view,
        div({ class: "floor-layer", "aria-hidden": "true" },
          keyed(derive(state => arenaCells(state.arenaMap.columns, state.arenaMap.rows)), cell => cell.id, cell => div({
            class: cell.derive(() => `tile${cell.value.corner ? " corner" : ""}`),
            "data-cell": cell.item.id,
            style: { transform: cell.derive(() => frameTransform(cellCenter(cell.value.column, cell.value.row), "floor")) },
          })),
        ),

        div({ class: "entity-layer" },
          keyed(context.bind.sceneEntities, entity => entity.id, entity => {
            const isPlayer = entity.value.kind === "player";
            return div({
              class: entity.derive(() => combatEntityClass(entity.value)),
              "data-entity": entity.item.id,
              style: { transform: entity.derive(() => frameTransform(entity.value, entityFrame(entity.value.kind))) },
              "data-combat": entity.derive(() => entity.value.kind === "bomb" || entity.value.kind === "flame" || entity.value.kind === "pickup" || entity.value.kind === "warning" ? entity.value.kind : null),
              role: isPlayer || entity.value.kind === "wall" || entity.value.kind === "block" ? null : "img",
              "aria-label": entity.derive(() => entity.value.kind === "bomb" ? "Placed bomb"
                : entity.value.kind === "warning" ? "Bomb rain warning"
                : entity.value.kind === "flame" ? "Explosive flame hazard"
                : entity.value.kind === "pickup" ? `Pickup: ${PICKUP_LABELS[entity.value.pickup]}` : null),
              "aria-hidden": entity.value.kind === "wall" || entity.value.kind === "block" ? "true" : null,
            }, isPlayer ? [
              div({ class: "player-shadow", "aria-hidden": "true" }),
              div({
                class: entity.derive(() => {
                  const p = entity.value as FixturePlayer;
                  const isMoving = Boolean(p.moving);
                  return `player-body player-sprite ${isMoving ? "walk" : "idle"}${jesseIdleClass(p)}${walterIdleClass(p)}${gusIdleClass(p)}${isWalterIdle(p) ? " walter-idle-upper" : ""}`;
                }),
                style: {
                  "--idle-breath-transform": entity.derive(() => idleSpriteTransform(entity.value as FixturePlayer)),
                  backgroundPosition: entity.derive(() => {
                    const p = entity.value as FixturePlayer;
                    return getPlayerSpritePosition(p);
                  }),
                },
                "aria-hidden": "true",
              }),
              div({ class: "player-body walter-idle-feet", "aria-hidden": "true", style: {
                display: entity.derive(() => isWalterIdle(entity.value as FixturePlayer) ? "block" : "none"),
                backgroundPosition: entity.derive(() => getPlayerSpritePosition({ facing: (entity.value as FixturePlayer).facing })),
              } }),
              div({ class: "ground-anchor", "aria-hidden": "true" }),
            ] : entity.value.kind === "wall" || entity.value.kind === "block" ? div({ class: "obstacle-shape" })
              : span({ class: "combat-glyph", "aria-hidden": "true" }, entity.derive(() => entity.value.kind === "pickup"
                ? PICKUP_GLYPHS[entity.value.pickup] : entity.value.kind === "warning" ? "!" : entity.value.kind === "flame" ? "💥" : "💣")));
          }),
        ),

      context.when(derive(state => state.debugHitboxes === true), hitboxContext =>
        div({ class: "hitbox-layer", "aria-hidden": "true" },
          hitboxContext.keyed(hitboxContext.derive(state =>
            state.arenaMap.artwork ? wallEntities(state.arenaMap.walls) : [],
          ), wall => wall.id, wall => div({
            class: "debug-hitbox hitbox-wall",
            "data-hitbox": wall.key,
            style: wall.derive(() => hitboxStyle(wall.value)),
          })),
          hitboxContext.keyed(hitboxContext.bind.sceneEntities, entity => entity.id, entity => div({
            class: entity.derive(() => `debug-hitbox hitbox-${entity.value.kind}`),
            "data-hitbox": entity.item.id,
            style: entity.derive(() => hitboxStyle(entity.value)),
          })),
        ),
      ),
        div({ class: "label-layer" },
          keyed(players, player => player.id, player => {
            const placement = () => namePlacement(player.value, player.value.nameOffset);
            return div({
              class: player.derive(() => `player-label ${player.value.appearance}${player.value.eliminated ? " eliminated" : ""}`),
              "data-player-label": player.item.id,
            },
              span({
                class: "name-leader",
                "aria-hidden": "true",
                style: {
                  width: player.derive(() => `${placement().length}px`),
                  transform: player.derive(() => `translate(${placement().startX}px, ${placement().startY}px) rotate(${placement().angle}rad)`),
                },
              }),
              span({
                class: "player-name",
                dir: "auto",
                style: {
                  transform: player.derive(() => `translate(${placement().x}px, ${placement().y}px) translate(-50%, -100%)`),
                },
              }, player.item.name,
                span({ class: "world-status" }, player.derive(() =>
                  player.value.eliminated ? "ELIMINATED"
                    : player.value.protected ? "PROTECTED" : "",
                )),
              ),
            );
          }),
        ),

        // Results Banner Overlay in the arena center when match finishes
        context.when(derive(state => state.screen === "results"), () =>
          div({ class: "match-finish-banner", role: "status" },
            element("h2", { class: "finish-heading" }, derive(state => {
              const o = state.outcome;
              if (!o) return "Match Finished";
              if (o.kind === "winner") {
                const winner = state.sceneEntities.find(e => e.kind === "player" && e.id === o.winnerPlayerId) as FixturePlayer | undefined;
                return `🏆 ${winner?.name ?? "Champion"} Wins!`;
              }
              return "⚖️ Match Draw";
            })),
            p({ class: "finish-reason" }, derive(state => {
              const o = state.outcome;
              if (!o) return "";
              if (o.reason === "last_player_standing") return "Last player standing!";
              if (o.reason === "no_survivors") return "No survivors in the blast!";
              return "Time limit reached (5:00)";
            })),
          ),
        ),
      ),

      // Side Panel: Match Chat & Controls Help / Post-match actions
      element("section", { class: "side-panel", role: "complementary", "aria-label": "Match chat and controls" },
        div({ class: "chat-reservation match-chat-box" },
          label({ htmlFor: "match-chat-input" }, "Match Chat"),
          div({ class: "match-chat-stream" },
            keyed(context.bind.chatMessages, msg => msg.id, msg =>
              div({ class: "match-chat-row", "data-msg-id": msg.key },
                span({ class: "chat-sender", dir: "auto" }, msg.derive(() => `${msg.value.senderNickname}: `)),
                span({ class: "chat-text", dir: "auto" }, msg.derive(() => msg.value.text)),
              ),
            ),
          ),
          div({ class: "match-chat-input-row" },
            textInput({
              id: "match-chat-input",
              dir: "auto",
              type: "text",
              maxLength: 200,
              placeholder: "Type message safely...",
              value: derive(s => s.chatDraft),
              disabled: derive(s => !hasOnlineRoom(s)),
              on: {
                focus: commands.textFocus,
                input: (e: any) => commands.setChatDraft(e.target?.value ?? ""),
                keydown: e => {
                  if (e.nativeEvent.key === "Enter" && !e.nativeEvent.isComposing) handleSendChat();
                },
              },
            }),
            button({
              type: "button",
              class: "btn-send-match-chat",
              disabled: derive(s => !hasOnlineRoom(s)),
              onClick: handleSendChat,
            }, "Send"),
          ),
          p({ class: "fixture-notice" }, "Typing in chat safely pauses movement keys."),
        ),

        // When in results mode: Post-match actions
        context.when(derive(state => state.screen === "results"), () =>
          div({ class: "post-match-panel", role: "region", "aria-label": "Post-match options" },
            element("h3", "Post-Match Options"),
            div({ class: "post-match-controls" },
              button({
                type: "button",
                class: "post-match-btn play-again-btn",
                disabled: derive(s => !hasOnlineRoom(s) || s.postMatch.rematchStatus === "pending"),
                onClick: commands.playAgain,
              }, derive(s => s.postMatch.rematchStatus === "pending" ? "Joining rematch..." : "Play Again")),

              button({
                type: "button",
                class: "post-match-btn watch-replay-btn",
                disabled: derive(() => captureReadiness.value?.status !== "ready"),
                onClick: commands.openReplay,
              }, "Watch Replay"),

              button({
                type: "button",
                class: "post-match-btn leave-btn",
                onClick: commands.leave,
              }, "Leave Match"),
            ),

            context.when(derive(() => captureReadiness.value?.status !== "ready"), notice =>
              p({ class: "post-match-notice replay-preparation", role: "status" },
                notice.derive(() => replayNotice(captureReadiness.value))),
            ),

            context.when(derive(s => !hasOnlineRoom(s)), () =>
              p({ class: "post-match-notice", role: "status" }, derive(s => s.connectionStatus === "open"
                ? "This room has expired. Leave Match to join a new game."
                : "Connection lost. Leave Match to make a fresh connection.")),
            ),
            context.when(derive(s => hasOnlineRoom(s) && s.postMatch.rematchStatus === "failed"), () =>
              div({ class: "post-match-notice rematch-error", role: "alert" },
                p(derive(s => s.postMatch.rematchError ?? "Rematch lobby unavailable")),
                button({
                  type: "button",
                  class: "retry-btn",
                  onClick: commands.playAgain,
                }, "Retry"),
              ),
            ),
          ), () =>
          div({ class: "arena-help-panel" },
            element("h3", "Arena Controls"),
            p({ class: "test-disclaimer" }, TESTING_DISCLAIMER),
            p({ class: "help-line" }, LOCAL_KEY_LINE),
            p({ class: "help-line" }, PARTNER_KEY_LINE),
            p({ class: "help-line", "aria-live": "polite" }, derive(s => s.keyboardPartner?.detail ?? "")),
            p({ class: "help-line" }, "H: Toggle hitboxes"),
            p({ class: "help-line" }, "3 Lives · Capacity, range, and speed pickups · poison slows you · bomb rain warns before it falls"),
          ),
        ),
      ),

      context.when(derive(state => state.screen === "results" && state.postMatch.replayActive), scope => {
        const replay = replayStore.getCompleteReplay(scope.state.matchId);
        if (replay) return createMatchReplayOverlay(scope, replay, commands.closeReplay);
      }),
    ),
  );
}

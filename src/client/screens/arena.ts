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
import { formatRemainingTime } from "../arena/match-fixture.js";
import { replayStore } from "../replay/store.js";
import { ReplayPlayer } from "../replay/player.js";
import { authoritativeMatchSchema } from "../replay/match-schema.js";
import { createReplayArenaView } from "../replay/view.js";
import type { ChatMessageSummary } from "../session/lifecycle.js";
import type { AuthoritativeOutcomeRecord } from "../arena/match-consumer.js";
import { idleSpriteTransform, isWalterIdle } from "../arena/player-animation.js";
import type { KeyboardPartnerView } from "../state.js";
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
    leftMatch?: boolean;
  };
}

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
    const input = typeof document !== "undefined"
      ? ((document.getElementById("match-chat-input") || document.getElementById("arena-chat-input")) as HTMLInputElement | null)
      : null;
    const text = (input?.value?.trim() || context.state.chatDraft.trim());
    if (text.length > 0) {
      commands.sendChat(text);
      commands.setChatDraft("");
      if (input) input.value = "";
    }
  };

  let activePlayer: ReplayPlayer | null = null;
  const getOrCreatePlayer = (): ReplayPlayer | null => {
    const replay = replayStore.getActiveReplay();
    if (!replay) return null;
    if (!activePlayer || activePlayer.getPlaybackStatus() === "disposed") {
      activePlayer = new ReplayPlayer({
        storedReplay: replay,
        schema: authoritativeMatchSchema,
        view: createReplayArenaView,
      });
    }
    const host = typeof document !== "undefined" ? document.getElementById("replay-stage-host") : null;
    if (host && activePlayer && !activePlayer.isMounted()) {
      activePlayer.mount(host);
    }
    return activePlayer;
  };

  context.onDispose(() => {
    if (activePlayer) {
      activePlayer.dispose();
      activePlayer = null;
    }
  });

  return element("div", { class: "arena-screen-wrapper" },
    div({
      class: derive(state => `design-stage match-enabled combat-enabled${state.screen === "results" ? " results-active" : ""}`),
      style: {
        transform: derive(() => `translate(${fit.value.left}px, ${fit.value.top}px) scale(${fit.value.scale})`),
        visibility: derive(() => fit.value.scale > 0 ? "visible" : "hidden"),
      },
    },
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
              on: {
                focus: commands.textFocus,
                input: (e: any) => commands.setChatDraft(e.target?.value ?? ""),
                keydown: (e: any) => {
                  if (e.key === "Enter") handleSendChat();
                },
              },
            }),
            button({
              type: "button",
              class: "btn-send-match-chat",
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
                disabled: derive(s => s.postMatch.rematchStatus === "pending"),
                onClick: commands.playAgain,
              }, derive(s => s.postMatch.rematchStatus === "pending" ? "Joining rematch..." : "Play Again")),

              button({
                type: "button",
                class: "post-match-btn watch-replay-btn",
                disabled: derive(() => !replayStore.getAvailability().available),
                onClick: commands.openReplay,
              }, derive(() => replayStore.getAvailability().isPartial ? "Watch recorded portion" : "Watch Replay")),

              button({
                type: "button",
                class: "post-match-btn leave-btn",
                onClick: commands.leave,
              }, "Leave Match"),
            ),

            context.when(derive(s => s.postMatch.rematchStatus === "failed"), () =>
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

      // Replay Modal Overlay
      context.when(derive(state => state.postMatch.replayActive), overlayContext => {
        overlayContext.schedule("frame", () => {
          getOrCreatePlayer();
        });
        return element("section", {
          class: "replay-overlay",
          role: "dialog",
          "aria-modal": "true",
          "aria-label": "Offline match replay viewer",
        },
          div({ class: "replay-container" },
            div({ class: "replay-header" },
              div({ class: "replay-title-group" },
                element("h2", { class: "replay-title" },
                  derive(() => replayStore.getAvailability().isPartial ? "Partial Match Replay" : "Match Replay")),
                p({ class: "replay-meta" },
                  derive(() => {
                    const avail = replayStore.getAvailability();
                    if (!avail.replay) return "No replay loaded.";
                    const dur = formatRemainingTime(avail.replay.capturedDurationMs);
                    if (avail.isPartial) {
                      return `Recorded portion (${dur} remaining) · Truncated by limit: ${avail.reason ?? "unknown"}`;
                    }
                    return `Complete match capture · ${avail.replay.finalHeading ?? "Finished"} · Offline playback`;
                  })),
              ),
              div({ class: "replay-controls", "aria-label": "Replay playback controls" },
                button({
                  type: "button",
                  class: "replay-btn replay-play-btn",
                  onClick: () => {
                    const p = getOrCreatePlayer();
                    if (!p) return;
                    if (p.getPlaybackStatus() === "playing") p.pause();
                    else p.play();
                  },
                }, "Play / Pause"),
                button({
                  type: "button",
                  class: "replay-btn replay-restart-btn",
                  onClick: () => {
                    const p = getOrCreatePlayer();
                    p?.restart();
                  },
                }, "Restart"),
                button({
                  type: "button",
                  class: "replay-btn replay-back-btn",
                  onClick: () => {
                    if (activePlayer) {
                      activePlayer.dispose();
                      activePlayer = null;
                    }
                    commands.closeReplay();
                  },
                }, "Back to Results"),
              ),
            ),
            div({
              class: "replay-stage-host",
              id: "replay-stage-host",
              "aria-label": "Replay arena stage host",
            }),
            p({ class: "fixture-notice replay-notice" },
              "Live playback controls sit outside the replay app's suppressed event handlers. Offline playback sends no game requests."),
          ),
        );
      }),
    ),
  );
}

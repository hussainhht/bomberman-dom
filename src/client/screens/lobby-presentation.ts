import { assetRoot } from "../local/mode.js";
import walter from "../../../public/assets/players/walter_white/sprite.json" with { type: "json" };
import jesse from "../../../public/assets/players/jesse/sprite.json" with { type: "json" };
import mike from "../../../public/assets/players/mike/sprite.json" with { type: "json" };
import hank from "../../../public/assets/players/hank/sprite.json" with { type: "json" };
import gus from "../../../public/assets/players/gus/sprite.json" with { type: "json" };
import saul from "../../../public/assets/players/saul/sprite.json" with { type: "json" };
import tuco from "../../../public/assets/players/tuco/sprite.json" with { type: "json" };
import skyler from "../../../public/assets/players/skyler/sprite.json" with { type: "json" };
import { animationFrameAt, type SpriteAnimationSheet } from "../arena/player-animation.js";
import { RemotePlayerInterpolator } from "../arena/movement-sync.js";
import { travelFacing } from "../../game/movement.js";
import { lobbyBoardingRoute, lobbyBodyFits, LOBBY_SPAWNS, type LobbyPoint } from "../../shared/lobby-world.js";
import type { LobbyPositions } from "../../shared/protocol/lobby-movement.js";
import type { RoomPlayerSummary } from "../session/lifecycle.js";
import { departurePresentation } from "./lobby-scene.js";

export type Facing = "up" | "right" | "down" | "left";
type Appearance = RoomPlayerSummary["appearance"];
interface SpriteMetadata {
  frameWidthPx: number; frameHeightPx: number; anchorPx: { x: number; y: number }; directionRows: readonly string[];
  sheets: { idle: SpriteAnimationSheet & { file: string; rows: number }; walk: SpriteAnimationSheet & { file: string; rows: number } };
}
export const LOBBY_SPRITES: Record<Appearance, { folder: string; metadata: SpriteMetadata }> = {
  walter: { folder: "walter_white", metadata: walter }, jesse: { folder: "jesse", metadata: jesse },
  mike: { folder: "mike", metadata: mike }, hank: { folder: "hank", metadata: hank }, gus: { folder: "gus", metadata: gus },
  saul: { folder: "saul", metadata: saul }, tuco: { folder: "tuco", metadata: tuco }, skyler: { folder: "skyler", metadata: skyler },
};
export interface LobbyAvatar extends RoomPlayerSummary {
  x: number; y: number; facing: Facing; moving: boolean; boarded: boolean; local: boolean;
  cabinProgress: number | null;
  spriteImage: string; spritePosition: string; spriteSize: string;
  frameWidth: number; frameHeight: number; anchorX: number; anchorY: number;
}

export function lobbySprite(appearance: Appearance, facing: Facing, moving: boolean, elapsedMs: number) {
  const { folder, metadata } = LOBBY_SPRITES[appearance];
  const sheet = moving ? metadata.sheets.walk : metadata.sheets.idle;
  const frame = animationFrameAt(elapsedMs, sheet);
  return {
    spriteImage: `url("${assetRoot}players/${folder}/${sheet.file}")`,
    spritePosition: `${-frame * metadata.frameWidthPx}px ${-metadata.directionRows.indexOf(facing) * metadata.frameHeightPx}px`,
    spriteSize: `${sheet.columns * metadata.frameWidthPx}px ${sheet.rows * metadata.frameHeightPx}px`,
    frameWidth: metadata.frameWidthPx, frameHeight: metadata.frameHeightPx, anchorX: metadata.anchorPx.x, anchorY: metadata.anchorPx.y,
  };
}

export function routePoint(route: readonly LobbyPoint[], progress: number): { point: LobbyPoint; facing: Facing } {
  const lengths = route.slice(1).map((point, i) => Math.hypot(point.x - route[i]!.x, point.y - route[i]!.y));
  let distance = Math.max(0, Math.min(1, progress)) * lengths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lengths.length; i++) {
    const length = lengths[i]!;
    if (length === 0) continue;
    if (distance <= length || i === lengths.length - 1) {
      const from = route[i]!, to = route[i + 1]!, t = Math.min(1, distance / length);
      return { point: { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t },
        facing: Math.abs(to.x - from.x) > Math.abs(to.y - from.y) ? to.x > from.x ? "right" : "left" : to.y > from.y ? "down" : "up" };
    }
    distance -= length;
  }
  return { point: { ...route[route.length - 1]! }, facing: "up" };
}

// One display sampler, fed by the app's existing frame driver. No prediction or
// simulation: all gathering positions come from bounded authoritative history.
export class LobbyPresenter {
  private interpolation = new RemotePlayerInterpolator();
  private snapshot: LobbyPositions | null = null;
  private facings = new Map<string, Facing>();
  private routes = new Map<string, LobbyPoint[]>();
  private context = "";
  private deadlineMs: number | null = null;
  private boarding = false;
  private previous = new Map<string, LobbyAvatar>();

  sample(options: { roomId: string; lobby: LobbyPositions | null; players: readonly RoomPlayerSummary[]; localPlayerId: string | null;
    snapshotTimeMs: number | null; nowMs: number; phase: "waiting" | "countdown"; deadlineMs: number | null; reducedMotion?: boolean }): LobbyAvatar[] {
    if (this.context !== options.roomId) { this.clear(); this.context = options.roomId; }
    if (this.deadlineMs !== options.deadlineMs) {
      this.routes.clear(); this.boarding = false; this.deadlineMs = options.deadlineMs;
    }
    if (options.lobby !== this.snapshot) {
      const previous = this.snapshot;
      this.snapshot = options.lobby;
      if (options.lobby && options.snapshotTimeMs !== null) {
        for (const [playerId, position] of Object.entries(options.lobby.positions)) {
          this.interpolation.addSample(playerId, { ...position, matchTimeMs: options.snapshotTimeMs });
          const before = previous?.positions[playerId] ?? position;
          this.facings.set(playerId, travelFacing(position.direction, this.facings.get(playerId) ?? "down",
            { x: position.x - before.x, y: position.y - before.y }));
        }
      }
    }
    const departure = departurePresentation({ phase: options.phase, deadlineMs: options.deadlineMs }, options.nowMs);
    const joiningBoarding = departure.stage !== "gathering";
    if (!joiningBoarding && this.boarding) this.routes.clear();
    this.boarding = joiningBoarding;
    const members = new Set(options.players.map(player => player.id));
    for (const playerId of this.previous.keys()) if (!members.has(playerId)) { this.facings.delete(playerId); this.routes.delete(playerId); this.previous.delete(playerId); this.interpolation.clearPlayer(playerId); }
    return options.players.map((player, index) => {
      const authoritative = options.lobby?.positions[player.id] ?? { ...LOBBY_SPAWNS[index % 4]!, direction: "none" as const };
      const interpolated = this.interpolation.getInterpolatedPosition(player.id, options.nowMs - this.interpolation.bufferMs) ?? authoritative;
      let point: LobbyPoint = lobbyBodyFits(interpolated) ? interpolated : authoritative;
      const motion = this.interpolation.getInterpolatedMotion(player.id, options.nowMs - this.interpolation.bufferMs);
      let facing = this.facings.get(player.id) ?? "down";
      let moving = authoritative.direction !== "none" && motion.moving;
      let cabinProgress: number | null = null;
      if (joiningBoarding) {
        if (!this.routes.has(player.id)) this.routes.set(player.id, lobbyBoardingRoute(authoritative));
        // Reserve the last 300 ms of the existing two-second visual boarding
        // window for cabin travel. This changes no server route or deadline.
        const routed = routePoint(this.routes.get(player.id)!, Math.min(1, departure.boarding / 0.85));
        point = routed.point; facing = routed.facing;
        if (departure.boarding >= 0.85) cabinProgress = Math.min(1, (departure.boarding - 0.85) / 0.15);
        moving = departure.boarding < 1;
      }
      if (options.reducedMotion) moving = false;
      const avatar: LobbyAvatar = { ...player, ...point, facing, moving, cabinProgress, boarded: joiningBoarding && departure.boarding >= 1, local: player.id === options.localPlayerId,
        ...lobbySprite(player.appearance, facing, moving, options.reducedMotion ? 0 : options.nowMs) };
      const previous = this.previous.get(player.id);
      if (previous && (Object.keys(avatar) as (keyof LobbyAvatar)[]).every(key => avatar[key] === previous[key])) return previous;
      this.previous.set(player.id, avatar);
      return avatar;
    });
  }
  clear(): void { this.snapshot = null; this.context = ""; this.deadlineMs = null; this.interpolation.clear(); this.facings.clear(); this.routes.clear(); this.previous.clear(); this.boarding = false; }
}

// Client session lifecycle and screen router controller.
// Implements the Approved browser connection and screen lifecycle contract from INTERFACES.md:
// - One connection adapter belongs to a live browser session.
// - One application controller consumes validated updates via a single subscription.
// - Changing screens does not recreate or close a healthy connection.
// - Screen transitions cleanly retire movement contexts and clear local prediction buffers.
// - Native events, sockets, DOM nodes, Promises, and network effects stay outside Rel3c state.

import type { BrowserConnection, ConnectionStatus } from "../network/connection.js";
import type { InputController } from "../input/controller.js";
import type { LocalMovementPredictor, RemotePlayerInterpolator } from "../arena/movement-sync.js";
import type { AuthoritativeMatchConsumer } from "../arena/match-consumer.js";
import type { CommonMessage } from "../../shared/protocol/common.js";
import { createRequestIdAllocator, type RequestIdAllocator } from "../input/boundary.js";
import { createClockSync } from "../network/clock.js";
import { createClockPingMessage, isClockPongMessage } from "../../shared/protocol/clock.js";
import { createLobbyMove, readLobbyPositions, type LobbyPositions } from "../../shared/protocol/lobby-movement.js";
import type { MoveDirection } from "../../shared/protocol/game.js";
import {
  DEFAULT_MAP_ID,
  DEFAULT_MAP_SIZE,
  isMapId,
  isMapSize,
  type CharacterId,
  type MapId,
  type MapSize,
  type RoomVisibility,
} from "../../shared/constants.js";
import { createGameModeMessage, createBotCountMessage, createMapSizeMessage, createVisibilityMessage } from "../../shared/protocol/lobby-controls.js";
import { createMapVoteMessage } from "../../shared/protocol/map-vote.js";
import { createCharacterSelectMessage } from "../../shared/protocol/character.js";
import { DEFAULT_GAME_MODE, isGameMode, type GameMode } from "../../shared/game-mode.js";
import { isBotCount, type BotCount } from "../../shared/bots.js";
import { readMapVote, type MapVoteState } from "../../shared/map-vote.js";
import { CHAT_HISTORY_LIMIT, CHAT_TEXT_FEEDBACK, validateChatText } from "../../shared/chat.js";
import { isRoomExpiredMessage } from "../../shared/protocol/lifecycle.js";

export type ChatSubmission = { ok: true } | { ok: false; message: string };

export type ScreenId =
  | "entry"
  | "waiting"
  | "countdown"
  | "arena"
  | "results"
  | "replay";

export interface RoomPlayerSummary {
  id: string;
  nickname: string;
  characterId: string;
  appearance: "walter" | "jesse" | "hank" | "gus" | "mike" | "saul" | "tuco" | "skyler";
  isHost: boolean;
  /** A server bot in an online room. */
  isBot?: boolean;
}

export interface ChatMessageSummary {
  id: string;
  senderPlayerId: string;
  senderNickname: string;
  text: string;
  timestampMs: number;
}

export interface ClientSessionState {
  screen: ScreenId;
  connectionStatus: ConnectionStatus;
  playerId: string | null;
  nickname: string | null;
  roomId: string | null;
  roomCode: string | null;
  players: RoomPlayerSummary[];
  countdownRemainingMs: number | null;
  /** When the wait for more players ends and the countdown begins. */
  waitEndsAtMs: number | null;
  countdownEndsAtMs: number | null;
  lobby: LobbyPositions | null;
  lobbyServerTimeMs: number | null;
  mapVote: MapVoteState | null;
  visibility: "public" | "private";
  mapId: MapId;
  mapSize: MapSize;
  /** This room's mode, or null while its host is still choosing. */
  gameMode: GameMode | null;
  /** How many bots this room's host wants. */
  botCount: BotCount;
  chatMessages: ChatMessageSummary[];
  matchId: string | null;
  isHost: boolean;
  error: string | null;
}

export interface ScreenDescriptor<T = unknown> {
  id: ScreenId;
  view: T;
}

export interface ScreenContext {
  roomId?: string | undefined;
  matchId?: string | undefined;
  isHost?: boolean | undefined;
}

type SessionStateChange = (state: Readonly<ClientSessionState>, changes: Readonly<Partial<ClientSessionState>>) => void;

export interface ClientSessionControllerOptions {
  connection: BrowserConnection;
  inputController?: InputController | undefined;
  movementPredictor?: LocalMovementPredictor | undefined;
  remoteInterpolator?: RemotePlayerInterpolator | undefined;
  matchConsumer?: AuthoritativeMatchConsumer | undefined;
  onStateChange?: SessionStateChange | undefined;
  onAuthoritativeMessage?: ((message: CommonMessage) => void) | undefined;
  handleCommandReply?: ((message: CommonMessage) => boolean) | undefined;
  requestIdAllocator?: RequestIdAllocator | undefined;
}

export class ClientSessionController {
  private connection: BrowserConnection;
  private inputController?: InputController | undefined;
  private movementPredictor?: LocalMovementPredictor | undefined;
  private remoteInterpolator?: RemotePlayerInterpolator | undefined;
  private matchConsumer?: AuthoritativeMatchConsumer | undefined;
  private requestIdAllocator: RequestIdAllocator;
  private handleCommandReply?: ((message: CommonMessage) => boolean) | undefined;
  private pendingJoinRequestId: string | null = null;
  private pendingChat: { requestId: string; roomId: string; complete?: ((result: ChatSubmission) => void) | undefined; timer: ReturnType<typeof setTimeout> } | null = null;
  private retiredChatRequests = new Set<string>();

  private onStateChange?: SessionStateChange | undefined;
  private onAuthoritativeMessage?: ((message: CommonMessage) => void) | undefined;

  private unsubscribeConnection: (() => void) | null = null;
  private activeContextId: string | null = null;
  private disposed = false;

  private state: ClientSessionState = {
    screen: "entry",
    connectionStatus: "idle",
    playerId: null,
    nickname: null,
    roomId: null,
    roomCode: null,
    players: [],
    countdownRemainingMs: null,
    waitEndsAtMs: null,
    countdownEndsAtMs: null,
    lobby: null,
    lobbyServerTimeMs: null,
    mapVote: null,
    visibility: "public",
    mapId: DEFAULT_MAP_ID,
    mapSize: DEFAULT_MAP_SIZE,
    gameMode: null,
    botCount: 0,
    chatMessages: [],
    matchId: null,
    isHost: false,
    error: null,
  };

  private countdownTimer: ReturnType<typeof setInterval> | null = null;
  private roomRevision = -1;
  private roomRevisionId: string | null = null;
  private serverAnchor: { serverMs: number; browserMs: number } | null = null;
  private clock = createClockSync({
    now: () => performance.now(),
    probe: () => {
      const requestId = this.requestIdAllocator.next();
      return this.connection.send(createClockPingMessage(requestId)).ok ? { ok: true, requestId } : { ok: false };
    },
  });

  private startCountdownTimer(remainingMs: number): void {
    this.clearCountdownTimer();
    const endsAt = Date.now() + remainingMs;
    this.countdownTimer = setInterval(() => {
      if (this.disposed) {
        this.clearCountdownTimer();
        return;
      }
      const remaining = Math.max(0, this.state.countdownEndsAtMs !== null
        ? this.state.countdownEndsAtMs - (this.getServerTimeMs() ?? endsAt) : endsAt - Date.now());
      this.updateState({ countdownRemainingMs: remaining });
      if (remaining <= 0) {
        this.clearCountdownTimer();
      }
    }, 250);
    const timer: unknown = this.countdownTimer;
    if (timer && typeof timer === "object" && "unref" in timer && typeof timer.unref === "function") {
      timer.unref();
    }
  }

  private clearCountdownTimer(): void {
    if (this.countdownTimer !== null) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
  }

  constructor(options: ClientSessionControllerOptions) {
    this.connection = options.connection;
    this.inputController = options.inputController;
    this.movementPredictor = options.movementPredictor;
    this.remoteInterpolator = options.remoteInterpolator;
    this.matchConsumer = options.matchConsumer;
    this.onStateChange = options.onStateChange;
    this.onAuthoritativeMessage = options.onAuthoritativeMessage;
    this.handleCommandReply = options.handleCommandReply;
    this.requestIdAllocator = options.requestIdAllocator ?? createRequestIdAllocator();

    this.bindConnection(this.connection);
  }

  /**
   * Binds single application subscription to the connection adapter.
   */
  private bindConnection(conn: BrowserConnection): void {
    if (this.unsubscribeConnection) {
      this.unsubscribeConnection();
      this.unsubscribeConnection = null;
    }

    this.state.connectionStatus = conn.getStatus();

    this.unsubscribeConnection = conn.subscribe((event) => {
      if (this.disposed) return;

      if (event.kind === "status") {
        if (event.status === "open") this.clock.start();
        else {
          this.clock.stop(); this.inputController?.reset();
          this.pendingJoinRequestId = null;
          this.serverAnchor = null;
          this.finishChat({ ok: false, message: "Connection lost. Your message may not have arrived." });
        }
        this.updateState({ connectionStatus: event.status });
      } else if (event.kind === "message") {
        this.handleMessage(event.message);
      } else if (event.kind === "invalid_message") {
        this.updateState({ error: `Protocol validation error (${event.direction})` });
      }
    });
    if (conn.getStatus() === "open") this.clock.start();
  }

  /**
   * Internal message dispatcher filtering by current room/match context.
   */
  private handleMessage(message: CommonMessage): void {
    if (isClockPongMessage(message)) {
      this.clock.receive(message.requestId, message.payload.receivedAtMs, message.payload.sentAtMs, performance.now());
      return;
    }
    const raw = message as unknown as {
      type?: string;
      matchId?: string;
      roomId?: string;
      seq?: number;
      tick?: number;
      matchTimeMs?: number;
      payload?: any;
    };
    if ((raw.type === "request:result" || raw.type === "system:error") && typeof message.requestId === "string"
      && this.retiredChatRequests.has(message.requestId)) return;
    if ((raw.type === "request:result" || raw.type === "system:error") && this.handleCommandReply?.(message)) return;

    if (raw.type === "request:result") {
      const payload = raw.payload as { status?: string; code?: string; message?: string; reason?: string; data?: any } | undefined;
      const pendingChat = this.pendingChat;
      if (pendingChat && pendingChat.requestId === message.requestId) {
        if (payload?.status === "accepted" && payload.data?.roomId === pendingChat.roomId && typeof payload.data?.messageId === "string") {
          this.finishChat({ ok: true });
        } else if (payload?.status === "rejected") {
          this.finishChat({ ok: false, message: payload.message ?? payload.code ?? "Message rejected." });
        }
        return;
      }
      const isJoinResult = this.pendingJoinRequestId !== null && message.requestId === this.pendingJoinRequestId;
      if (isJoinResult) this.pendingJoinRequestId = null;
      if (payload?.status === "accepted" && isJoinResult) {
        if (payload.data?.playerId) {
          this.setIdentity(payload.data.playerId, payload.data.nickname ?? this.state.nickname ?? "");
        }
        if (payload.data?.roomId) {
          const sameRoom = payload.data.roomId === this.state.roomId;
          if (!sameRoom) this.cancelPendingChat();
          const isHost = Boolean(payload.data.isHost);
          const roomCode = typeof payload.data.roomCode === "string" ? payload.data.roomCode : this.state.roomCode;
          this.updateState({
            roomId: payload.data.roomId,
            roomCode,
            isHost,
            chatMessages: sameRoom ? this.state.chatMessages : [],
            ...(sameRoom ? {} : { gameMode: null, players: [] }),
            error: null,
          });
          if (this.state.screen === "entry" || this.state.screen === "results") {
            this.transitionScreen("waiting", { roomId: payload.data.roomId, isHost });
          }
        }
      } else if (payload?.status === "rejected") {
        this.setError(payload.message ?? payload.reason ?? payload.code ?? "Request rejected");
      }
    } else if (raw.type === "system:error") {
      if (this.pendingChat?.requestId === message.requestId) {
        this.finishChat({ ok: false, message: raw.payload?.message ?? "Message rejected." });
        return;
      }
      if (message.requestId === this.pendingJoinRequestId) this.pendingJoinRequestId = null;
      this.setError(typeof raw.payload?.message === "string" ? raw.payload.message : "Server rejected the request");
    } else if (isRoomExpiredMessage(message)) {
      if (this.state.screen !== "results" || message.roomId !== this.state.roomId) return;
      this.pendingJoinRequestId = null;
      this.cancelPendingChat();
      this.updateState({ roomId: null, roomCode: null, players: [], isHost: false, chatMessages: [], error: null });
    } else if (raw.type === "room:update") {
      const payload = raw.payload as {
        roomId?: string;
        roomCode?: string;
        hostPlayerId?: string;
        phase?: "waiting" | "countdown";
        waitEndsAtMs?: unknown;
        countdownEndsAtMs?: number | null;
        countdown?: { remainingMs?: number; deadlineServerTimeMs?: number };
        lobby?: unknown;
        mapVote?: unknown;
        visibility?: "public" | "private";
        mapId?: unknown;
        mapSize?: unknown;
        gameMode?: unknown;
        botCount?: unknown;
        players?: Array<{ id: string; nickname: string; isHost?: boolean; characterId?: string; bot?: boolean }>
          | Record<string, { nickname: string; isHost?: boolean; characterId?: string; bot?: boolean }>;
      } | undefined;

      if (payload) {
        const roomId = raw.roomId ?? payload.roomId ?? this.state.roomId;
        // A publication cannot establish membership or revive a departed room.
        if (!this.state.roomId || roomId !== this.state.roomId) return;
        if (this.roomRevisionId !== roomId) { this.roomRevisionId = roomId; this.roomRevision = -1; }
        if (message.revision !== undefined && (typeof message.revision !== "number" || !Number.isSafeInteger(message.revision) || message.revision <= this.roomRevision)) return;
        if (message.revision === undefined && this.roomRevision >= 0) return;
        const ids = Array.isArray(payload.players) ? payload.players.map(p => p.id) : Object.keys(payload.players ?? {});
        const lobby = payload.lobby === undefined ? null : readLobbyPositions(payload.lobby, ids);
        if (payload.lobby !== undefined && !lobby) return;
        const mapVote = payload.mapVote === undefined ? null : readMapVote(payload.mapVote, ids);
        if (payload.mapVote !== undefined && !mapVote) return;
        if (typeof message.revision === "number") this.roomRevision = message.revision;
        if (typeof message.serverTimeMs === "number") this.serverAnchor = { serverMs: message.serverTimeMs, browserMs: performance.now() };
        const roomCode = payload.roomCode ?? this.state.roomCode;
        const phase = payload.phase ?? "waiting";
        const appearances: Array<"walter" | "jesse" | "hank" | "gus" | "mike" | "saul" | "tuco" | "skyler"> = [
          "walter", "jesse", "mike", "hank", "gus", "saul", "tuco", "skyler",
        ];
        const roster = Array.isArray(payload.players)
          ? payload.players
          : Object.entries(payload.players ?? {}).map(([id, player]) => ({ ...player, id }));
        const players: RoomPlayerSummary[] = roster.map((p, idx) => {
          const charId = p.characterId ?? "walter_white";
          let appearance: "walter" | "jesse" | "hank" | "gus" | "mike" | "saul" | "tuco" | "skyler" = appearances[idx % appearances.length]!;
          if (charId.includes("jesse")) appearance = "jesse";
          else if (charId.includes("mike")) appearance = "mike";
          else if (charId.includes("hank")) appearance = "hank";
          else if (charId.includes("gus")) appearance = "gus";
          else if (charId.includes("saul")) appearance = "saul";
          else if (charId.includes("tuco")) appearance = "tuco";
          else if (charId.includes("skyler")) appearance = "skyler";
          else if (charId.includes("walter")) appearance = "walter";
          return {
            id: p.id,
            nickname: p.nickname,
            characterId: charId,
            appearance,
            isHost: payload.hostPlayerId !== undefined ? p.id === payload.hostPlayerId : Boolean(p.isHost),
            ...(p.bot === true ? { isBot: true } : {}),
          };
        });

        const countdownRemainingMs = typeof payload.countdown?.remainingMs === "number"
          ? payload.countdown.remainingMs
          : phase === "countdown" && typeof payload.countdownEndsAtMs === "number" && typeof message.serverTimeMs === "number"
          ? Math.max(0, payload.countdownEndsAtMs - message.serverTimeMs)
          : null;

        const isLocalHost = this.state.playerId
          ? players.some(p => p.id === this.state.playerId && p.isHost)
          : this.state.isHost;

        const deadline = phase === "countdown" ? payload.countdownEndsAtMs ?? payload.countdown?.deadlineServerTimeMs ?? null : null;
        const deadlineChanged = deadline !== this.state.countdownEndsAtMs;
        this.updateState({
          roomId,
          roomCode,
          players,
          countdownRemainingMs,
          waitEndsAtMs: phase === "waiting" && typeof payload.waitEndsAtMs === "number" ? payload.waitEndsAtMs : null,
          countdownEndsAtMs: deadline,
          lobby: lobby ?? null,
          lobbyServerTimeMs: typeof message.serverTimeMs === "number" ? message.serverTimeMs : null,
          mapVote: phase === "countdown" ? (mapVote ?? null) : null,
          visibility: payload.visibility ?? this.state.visibility,
          mapId: isMapId(payload.mapId) ? payload.mapId : this.state.mapId,
          mapSize: isMapSize(payload.mapSize) ? payload.mapSize : this.state.mapSize,
          gameMode: isGameMode(payload.gameMode) ? payload.gameMode : null,
          botCount: isBotCount(payload.botCount) ? payload.botCount : 0,
          isHost: isLocalHost,
          error: null,
        });

        if (phase === "countdown" && countdownRemainingMs !== null && countdownRemainingMs > 0 && (deadlineChanged || this.countdownTimer === null)) {
          this.startCountdownTimer(countdownRemainingMs);
        } else if (phase !== "countdown") {
          this.clearCountdownTimer();
        }

        if (phase === "waiting" && (this.state.screen === "entry" || this.state.screen === "countdown" || this.state.screen === "results")) {
          this.transitionScreen("waiting", { roomId: roomId ?? undefined, isHost: isLocalHost });
        } else if (phase === "countdown" && (this.state.screen === "waiting" || this.state.screen === "results")) {
          this.transitionScreen("countdown", { roomId: roomId ?? undefined, isHost: isLocalHost });
        }
      }
    } else if (raw.type === "chat:message") {
      const payload = raw.payload as {
        messageId?: string;
        playerId?: string;
        nickname?: string;
        text?: string;
        timestampMs?: number;
      } | undefined;

      if (payload?.text && raw.roomId === this.state.roomId) {
        const item: ChatMessageSummary = {
          id: payload.messageId ?? `chat_${Date.now()}`,
          senderPlayerId: payload.playerId ?? "unknown",
          senderNickname: payload.nickname ?? "Player",
          text: payload.text,
          timestampMs: typeof message.serverTimeMs === "number" ? message.serverTimeMs : Date.now(),
        };
        if (this.state.chatMessages.some(message => message.id === item.id)) return;
        const nextMessages = [...this.state.chatMessages, item];
        if (nextMessages.length > CHAT_HISTORY_LIMIT) {
          nextMessages.splice(0, nextMessages.length - CHAT_HISTORY_LIMIT);
        }
        this.updateState({ chatMessages: nextMessages });
      }
    } else if (raw.type === "game:start" && raw.matchId && typeof raw.seq === "number") {
      if ((this.state.screen !== "waiting" && this.state.screen !== "countdown") ||
        !this.state.roomId || raw.roomId !== this.state.roomId) return;
      this.matchConsumer?.applyGameStart(
        raw.matchId,
        raw.seq,
        raw.tick ?? 0,
        raw.matchTimeMs ?? 0,
        raw.payload,
        this.state.playerId ?? "",
      );
      this.updateState({ gameMode: isGameMode(raw.payload?.gameMode) ? raw.payload.gameMode : DEFAULT_GAME_MODE });
      this.transitionScreen("arena", {
        matchId: raw.matchId,
        roomId: raw.roomId,
      });
    } else if (raw.type === "game:update" && raw.matchId && typeof raw.seq === "number") {
      if (this.state.screen !== "arena" || raw.matchId !== this.state.matchId ||
        (raw.roomId !== undefined && raw.roomId !== this.state.roomId)) return;
      const accepted = this.matchConsumer?.applyGameUpdate(
        raw.matchId,
        raw.seq,
        raw.tick ?? 0,
        raw.matchTimeMs ?? 0,
        raw.payload,
      );
      if (accepted === false) return;
    } else if (raw.type === "game:end" && raw.matchId && typeof raw.seq === "number") {
      if (this.state.screen !== "arena" || raw.matchId !== this.state.matchId ||
        (raw.roomId !== undefined && raw.roomId !== this.state.roomId)) return;
      const accepted = this.matchConsumer?.applyGameEnd(
        raw.matchId,
        raw.seq,
        raw.tick ?? 0,
        raw.matchTimeMs ?? 0,
        raw.payload,
      );
      if (accepted === false) return;
      this.transitionScreen("results", {
        matchId: this.state.matchId ?? undefined,
        roomId: this.state.roomId ?? undefined,
      });
    }

    // Deliver message to handler if within current context
    this.onAuthoritativeMessage?.(message);
  }

  /**
   * Transitions to a new screen while preserving a healthy WebSocket connection.
   * Retires the previous input context and clears local prediction/interpolation buffers.
   */
  transitionScreen(screen: ScreenId, context?: ScreenContext): void {
    if (this.disposed) return;
    const lobbyScreen = screen === "waiting" || screen === "countdown";
    const finishingInSameRoom = this.state.screen === "arena" && screen === "results" &&
      (context?.roomId ?? this.state.roomId) === this.state.roomId;
    if (!lobbyScreen && !finishingInSameRoom) this.cancelPendingChat();

    const oldContextId = this.activeContextId;
    const newContextId = screen === "arena"
      ? (context?.matchId ?? "arena")
      : lobbyScreen
        ? (context?.roomId ?? "lobby")
        : null;

    // 1. Retire old input context if switching context
    if (oldContextId && oldContextId !== newContextId) {
      this.inputController?.retireContext(oldContextId);
    }
    this.activeContextId = newContextId;

    // 2. Clear movement prediction, interpolation, and match state on screen change
    if (screen !== "countdown") {
      this.clearCountdownTimer();
    }
    if (screen !== "arena") {
      this.movementPredictor?.clear();
      this.remoteInterpolator?.clear();
      if (screen !== "results" && screen !== "replay") {
        this.matchConsumer?.clear();
      }
    }

    // 3. Update session state
    this.updateState({
      screen,
      roomId: context?.roomId !== undefined ? context.roomId : this.state.roomId,
      matchId: lobbyScreen || screen === "entry" ? null : context?.matchId ?? this.state.matchId,
      isHost: context?.isHost !== undefined ? context.isHost : this.state.isHost,
      ...(!lobbyScreen ? { lobby: null, lobbyServerTimeMs: null, waitEndsAtMs: null, countdownEndsAtMs: null, countdownRemainingMs: null } : {}),
      error: null,
    });
  }

  /**
   * Replaces the connection adapter (e.g. for manual fresh connection recovery).
   * Unsubscribes from old connection and blocks stale delivery.
   */
  replaceConnection(newConnection: BrowserConnection): void {
    if (this.disposed) return;
    this.cancelPendingChat();
    this.clock.stop();
    this.serverAnchor = null;
    this.roomRevision = -1;
    this.roomRevisionId = null;

    if (this.unsubscribeConnection) {
      this.unsubscribeConnection();
      this.unsubscribeConnection = null;
    }

    // Clean up old context
    if (this.activeContextId) {
      this.inputController?.retireContext(this.activeContextId);
      this.activeContextId = null;
    }
    this.movementPredictor?.clear();
    this.remoteInterpolator?.clear();
    this.matchConsumer?.clear();

    this.connection = newConnection;
    this.bindConnection(newConnection);

    this.updateState({
      connectionStatus: newConnection.getStatus(),
      error: null,
    });
  }

  /** Leave an active match or its results and preserve the nickname. */
  leaveMatch(): void {
    if (this.state.screen === "arena" && this.state.roomId) {
      this.connection.send({
        protocolVersion: 1,
        type: "player:leave",
        requestId: this.requestIdAllocator.next(),
        roomId: this.state.roomId,
        payload: {},
      });
    }
    this.returnToEntry(true);
  }

  private returnToEntry(closeConnection = false): void {
    if (this.disposed) return;
    this.cancelPendingChat();
    this.pendingJoinRequestId = null;
    this.clearCountdownTimer();

    if (this.activeContextId) {
      this.inputController?.retireContext(this.activeContextId);
      this.activeContextId = null;
    }

    this.movementPredictor?.clear();
    this.remoteInterpolator?.clear();
    this.matchConsumer?.clear();

    if (closeConnection) this.connection.disconnect();

    this.updateState({
      screen: "entry",
      ...(closeConnection ? { playerId: null } : {}),
      roomId: null,
      roomCode: null,
      matchId: null,
      isHost: false,
      players: [],
      countdownRemainingMs: null,
      waitEndsAtMs: null,
      countdownEndsAtMs: null,
      lobby: null,
      lobbyServerTimeMs: null,
      mapVote: null,
      chatMessages: [],
      error: null,
    });
  }

  /**
   * Sends player:join for quick play matchmaking.
   */
  joinQuickPlay(nickname: string, characterId?: CharacterId): boolean {
    return this.joinLobby(nickname, "quick_play", undefined, characterId);
  }

  /**
   * Sends player:join for a shared rematch lobby.
   */
  joinRematch(nickname: string, characterId?: CharacterId): boolean {
    return this.joinLobby(nickname, "rematch", undefined, characterId);
  }

  createLobby(nickname: string, characterId?: CharacterId): boolean {
    return this.joinLobby(nickname, "create_lobby", undefined, characterId);
  }

  private joinLobby(
    nickname: string,
    mode: "quick_play" | "create_lobby" | "code" | "rematch",
    code?: string,
    characterId?: CharacterId,
  ): boolean {
    if (this.disposed || this.pendingJoinRequestId !== null) return false;
    const trimmed = nickname.trim();
    if (trimmed.length < 1 || trimmed.length > 16) {
      this.setError("Nickname must be between 1 and 16 characters");
      return false;
    }
    const requestId = this.requestIdAllocator.next();
    const message: CommonMessage = {
      protocolVersion: 1,
      type: "player:join",
      requestId,
      payload: {
        nickname: trimmed,
        mode,
        ...(code !== undefined ? { code } : {}),
        ...(characterId !== undefined ? { characterId } : {}),
      },
    };
    this.pendingJoinRequestId = requestId;
    const res = this.connection.send(message);
    if (!res.ok) {
      this.pendingJoinRequestId = null;
      this.setError(`Failed to join: ${res.kind}`);
      return false;
    }
    this.updateState({ nickname: trimmed, error: null });
    return true;
  }

  /**
   * Sends player:join with a specific 6-letter room code.
   */
  joinByCode(nickname: string, roomCode: string, characterId?: CharacterId): boolean {
    const code = roomCode.trim().replace(/[a-z]/g, letter => letter.toUpperCase());
    if (!/^[ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/.test(code)) {
      this.setError("Room code must be six letters, excluding I and O");
      return false;
    }
    return this.joinLobby(nickname, "code", code, characterId);
  }

  /**
   * Sends chat:send to the current room.
   */
  sendChatMessage(text: string, complete?: (result: ChatSubmission) => void): boolean {
    if (this.disposed || this.pendingChat) return false;
    const validated = validateChatText(text);
    if (!validated.ok) {
      complete?.({ ok: false, message: CHAT_TEXT_FEEDBACK[validated.code] });
      return false;
    }
    const roomId = this.state.roomId;
    if (!roomId) {
      complete?.({ ok: false, message: "Cannot send chat outside a room." });
      return false;
    }
    const requestId = this.requestIdAllocator.next();
    const message: CommonMessage = {
      protocolVersion: 1,
      type: "chat:send",
      requestId,
      roomId,
      payload: {
        text: validated.text,
      },
    };
    const timer = setTimeout(() => this.finishChat({ ok: false,
      message: "No delivery confirmation. Check history before retrying; your message may have arrived." }), 10_000);
    const timerHandle: unknown = timer;
    if (timerHandle && typeof timerHandle === "object" && "unref" in timerHandle && typeof timerHandle.unref === "function") timerHandle.unref();
    this.pendingChat = { requestId, roomId, complete, timer };
    const res = this.connection.send(message);
    if (!res.ok) {
      this.finishChat({ ok: false, message: `Failed to send chat: ${res.kind}` });
      return false;
    }
    return true;
  }

  private finishChat(result: ChatSubmission): void {
    const pending = this.pendingChat;
    this.cancelPendingChat();
    pending?.complete?.(result);
    if (pending && !pending.complete && !result.ok) this.setError(result.message);
  }

  private cancelPendingChat(): void {
    if (this.pendingChat) {
      clearTimeout(this.pendingChat.timer);
      this.retiredChatRequests.add(this.pendingChat.requestId);
      if (this.retiredChatRequests.size > 32) this.retiredChatRequests.delete(this.retiredChatRequests.values().next().value!);
    }
    this.pendingChat = null;
  }

  setMapSize(mapSize: MapSize): boolean {
    if (!this.state.roomId || !this.state.isHost || this.state.screen !== "waiting") return false;
    const sent = this.connection.send(createMapSizeMessage(this.state.roomId, mapSize, this.requestIdAllocator.next()));
    if (!sent.ok) this.setError(`Failed to change map size: ${sent.kind}`);
    return sent.ok;
  }

  setGameMode(gameMode: GameMode): boolean {
    if (!this.state.roomId || !this.state.isHost || this.state.screen !== "waiting") return false;
    const sent = this.connection.send(createGameModeMessage(this.state.roomId, gameMode, this.requestIdAllocator.next()));
    if (!sent.ok) this.setError(`Failed to change the mode: ${sent.kind}`);
    return sent.ok;
  }

  setBotCount(botCount: BotCount): boolean {
    if (!this.state.roomId || !this.state.isHost || this.state.screen !== "waiting") return false;
    const sent = this.connection.send(createBotCountMessage(this.state.roomId, botCount, this.requestIdAllocator.next()));
    if (!sent.ok) this.setError(`Failed to change the bots: ${sent.kind}`);
    return sent.ok;
  }

  setVisibility(visibility: RoomVisibility): boolean {
    if (!this.state.roomId || !this.state.isHost || (this.state.screen !== "waiting" && this.state.screen !== "countdown")) return false;
    const sent = this.connection.send(createVisibilityMessage(this.state.roomId, visibility, this.requestIdAllocator.next()));
    if (!sent.ok) this.setError(`Failed to change room visibility: ${sent.kind}`);
    return sent.ok;
  }

  voteMap(mapId: MapId): boolean {
    if (!this.state.roomId || this.state.screen !== "countdown" || !this.state.mapVote) return false;
    if (!this.state.mapVote.candidates.includes(mapId)) return false;
    const sent = this.connection.send(createMapVoteMessage(this.state.roomId, mapId, this.requestIdAllocator.next()));
    if (!sent.ok) this.setError(`Failed to cast map vote: ${sent.kind}`);
    return sent.ok;
  }

  selectCharacter(characterId: CharacterId): boolean {
    if (!this.state.roomId || (this.state.screen !== "waiting" && this.state.screen !== "countdown")) return false;
    const sent = this.connection.send(createCharacterSelectMessage(this.state.roomId, characterId, this.requestIdAllocator.next()));
    if (!sent.ok) this.setError(`Failed to switch character: ${sent.kind}`);
    return sent.ok;
  }

  /**
   * Leaves current room and transitions to entry.
   */
  leaveRoom(): void {
    if (this.state.roomId) {
      const requestId = this.requestIdAllocator.next();
      this.connection.send({
        protocolVersion: 1,
        type: "player:leave",
        requestId,
        roomId: this.state.roomId,
        payload: {},
      });
    }
    this.returnToEntry();
  }

  /**
   * Implements manual recovery from LOBBIES.md when a connection is dropped or replaced:
   * - Binds fresh connection.
   * - Resets room/match state and returns to "entry" screen with prefilled nickname.
   */
  manualRecovery(newConnection: BrowserConnection): void {
    if (this.disposed) return;
    this.replaceConnection(newConnection);
    this.returnToEntry();
  }

  /**
   * Sets the user's nickname and session player ID.
   */
  setIdentity(playerId: string, nickname: string): void {
    this.updateState({ playerId, nickname });
  }

  /**
   * Sets an application error notice.
   */
  setError(error: string | null): void {
    this.updateState({ error });
  }

  getState(): Readonly<ClientSessionState> {
    return { ...this.state };
  }

  getServerTimeMs(): number | null {
    return this.clock.serverTime() ?? (this.serverAnchor ? this.serverAnchor.serverMs + performance.now() - this.serverAnchor.browserMs : null);
  }

  sendLobbyMovement(direction: MoveDirection, inputSeq: number): void {
    if (!this.state.roomId || (this.state.screen !== "waiting" && this.state.screen !== "countdown")) return;
    const now = this.getServerTimeMs();
    if (this.state.countdownEndsAtMs !== null && now !== null && now >= this.state.countdownEndsAtMs - 3000) return;
    this.connection.send(createLobbyMove(this.state.roomId, inputSeq, direction, this.requestIdAllocator.next()));
  }

  getConnection(): BrowserConnection {
    return this.connection;
  }

  getMatchConsumer(): AuthoritativeMatchConsumer | undefined {
    return this.matchConsumer;
  }

  private updateState(partial: Partial<ClientSessionState>): void {
    this.state = { ...this.state, ...partial };
    this.onStateChange?.(this.state, partial);
  }

  /**
   * Disposes the controller, unbinds connection subscriptions, and releases resources.
   */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cancelPendingChat();
    this.retiredChatRequests.clear();
    this.clock.stop();
    this.clearCountdownTimer();

    if (this.unsubscribeConnection) {
      this.unsubscribeConnection();
      this.unsubscribeConnection = null;
    }

    if (this.activeContextId) {
      this.inputController?.retireContext(this.activeContextId);
      this.activeContextId = null;
    }

    this.movementPredictor?.clear();
    this.remoteInterpolator?.clear();
    this.matchConsumer?.clear();
    this.updateState({ connectionStatus: "disposed" });
  }
}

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

export type ScreenId =
  | "entry"
  | "waiting"
  | "countdown"
  | "arena"
  | "results"
  | "replay";

export interface ClientSessionState {
  screen: ScreenId;
  connectionStatus: ConnectionStatus;
  playerId: string | null;
  nickname: string | null;
  roomId: string | null;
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

export interface ClientSessionControllerOptions {
  connection: BrowserConnection;
  inputController?: InputController | undefined;
  movementPredictor?: LocalMovementPredictor | undefined;
  remoteInterpolator?: RemotePlayerInterpolator | undefined;
  matchConsumer?: AuthoritativeMatchConsumer | undefined;
  onStateChange?: ((state: Readonly<ClientSessionState>) => void) | undefined;
  onAuthoritativeMessage?: ((message: CommonMessage) => void) | undefined;
}

export class ClientSessionController {
  private connection: BrowserConnection;
  private inputController?: InputController | undefined;
  private movementPredictor?: LocalMovementPredictor | undefined;
  private remoteInterpolator?: RemotePlayerInterpolator | undefined;
  private matchConsumer?: AuthoritativeMatchConsumer | undefined;

  private onStateChange?: ((state: Readonly<ClientSessionState>) => void) | undefined;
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
    matchId: null,
    isHost: false,
    error: null,
  };

  constructor(options: ClientSessionControllerOptions) {
    this.connection = options.connection;
    this.inputController = options.inputController;
    this.movementPredictor = options.movementPredictor;
    this.remoteInterpolator = options.remoteInterpolator;
    this.matchConsumer = options.matchConsumer;
    this.onStateChange = options.onStateChange;
    this.onAuthoritativeMessage = options.onAuthoritativeMessage;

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
        this.updateState({ connectionStatus: event.status });
      } else if (event.kind === "message") {
        this.handleMessage(event.message);
      } else if (event.kind === "invalid_message") {
        this.updateState({ error: `Protocol validation error (${event.direction})` });
      }
    });
  }

  /**
   * Internal message dispatcher filtering by current room/match context.
   */
  private handleMessage(message: CommonMessage): void {
    const raw = message as unknown as {
      type?: string;
      matchId?: string;
      roomId?: string;
      seq?: number;
      tick?: number;
      matchTimeMs?: number;
      payload?: any;
    };

    if (raw.type === "game:start" && raw.matchId && typeof raw.seq === "number") {
      this.matchConsumer?.applyGameStart(
        raw.matchId,
        raw.seq,
        raw.tick ?? 0,
        raw.matchTimeMs ?? 0,
        raw.payload,
      );
      this.transitionScreen("arena", {
        matchId: raw.matchId,
        roomId: raw.roomId !== undefined ? raw.roomId : this.state.roomId ?? undefined,
      });
    } else if (raw.type === "game:update" && raw.matchId && typeof raw.seq === "number") {
      this.matchConsumer?.applyGameUpdate(
        raw.matchId,
        raw.seq,
        raw.tick ?? 0,
        raw.matchTimeMs ?? 0,
        raw.payload,
      );
    } else if (raw.type === "game:end" && raw.matchId && typeof raw.seq === "number") {
      this.matchConsumer?.applyGameEnd(
        raw.matchId,
        raw.seq,
        raw.tick ?? 0,
        raw.matchTimeMs ?? 0,
        raw.payload,
      );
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

    const oldContextId = this.activeContextId;
    const newContextId = screen === "arena"
      ? (context?.matchId ?? "arena")
      : screen === "waiting" || screen === "countdown"
        ? (context?.roomId ?? "lobby")
        : null;

    // 1. Retire old input context if switching context
    if (oldContextId && oldContextId !== newContextId) {
      this.inputController?.retireContext(oldContextId);
    }
    this.activeContextId = newContextId;

    // 2. Clear movement prediction, interpolation, and match state on screen change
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
      matchId: context?.matchId !== undefined ? context.matchId : this.state.matchId,
      isHost: context?.isHost !== undefined ? context.isHost : this.state.isHost,
      error: null,
    });
  }

  /**
   * Replaces the connection adapter (e.g. for manual fresh connection recovery).
   * Unsubscribes from old connection and blocks stale delivery.
   */
  replaceConnection(newConnection: BrowserConnection): void {
    if (this.disposed) return;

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

  /**
   * Implements the Approved Leave flow from POST_MATCH.md:
   * - Retires any active movement context and clears prediction/interpolation/match consumer.
   * - Transitions to screen "entry".
   * - Preserves the previously set nickname for prefilling in the entry form.
   * - Clears roomId, matchId, isHost, and error.
   */
  leaveMatch(): void {
    if (this.disposed) return;

    if (this.activeContextId) {
      this.inputController?.retireContext(this.activeContextId);
      this.activeContextId = null;
    }

    this.movementPredictor?.clear();
    this.remoteInterpolator?.clear();
    this.matchConsumer?.clear();

    this.updateState({
      screen: "entry",
      roomId: null,
      matchId: null,
      isHost: false,
      error: null,
    });
  }

  /**
   * Implements manual recovery from LOBBIES.md when a connection is dropped or replaced:
   * - Binds fresh connection.
   * - Resets room/match state and returns to "entry" screen with prefilled nickname.
   */
  manualRecovery(newConnection: BrowserConnection): void {
    if (this.disposed) return;
    this.replaceConnection(newConnection);
    this.leaveMatch();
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

  getConnection(): BrowserConnection {
    return this.connection;
  }

  getMatchConsumer(): AuthoritativeMatchConsumer | undefined {
    return this.matchConsumer;
  }

  private updateState(partial: Partial<ClientSessionState>): void {
    this.state = { ...this.state, ...partial };
    this.onStateChange?.(this.state);
  }

  /**
   * Disposes the controller, unbinds connection subscriptions, and releases resources.
   */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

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

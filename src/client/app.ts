import { createApp, createActionSchema, element, type ActionSchema, type ViewContext } from "Rel3c";
import { createConnection, type BrowserConnection, type ConnectionStatus } from "./network/connection.js";
import {
  ClientSessionController,
  type ScreenId,
  type RoomPlayerSummary,
  type ChatMessageSummary,
} from "./session/lifecycle.js";
import {
  AuthoritativeMatchConsumer,
  type AuthoritativeOutcomeRecord,
} from "./arena/match-consumer.js";
import { LocalMovementPredictor, RemotePlayerInterpolator } from "./arena/movement-sync.js";
import { MatchCaptureSession } from "./replay/capture.js";
import { createInputController, type InputController } from "./input/controller.js";
import {
  createIntentionCommandDestination,
  createRequestIdAllocator,
} from "./input/boundary.js";
import { keyboardScope, timeoutScheduler } from "./input/rel3c.js";
import type { FixtureEntity } from "./arena/fixture.js";
import { createEntryScreen } from "./screens/entry.js";
import { createLobbyScreen } from "./screens/lobby.js";
import { createArenaScreen } from "./screens/arena.js";

import {
  initialClientAppState,
  clientAppSchema,
  type ClientAppState,
} from "./state.js";

export {
  initialClientAppState,
  clientAppSchema,
  type ClientAppState,
};

export interface ClientAppOptions {
  wsUrl?: string | undefined;
}

export function createClientApp(host: HTMLElement, options: ClientAppOptions = {}) {
  // Determine WebSocket URL from current origin
  const defaultWsUrl = typeof window !== "undefined"
    ? `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws`
    : "ws://127.0.0.1:5173/ws";

  const url = options.wsUrl ?? defaultWsUrl;
  const connection = createConnection({ url });

  // Core synchronization engines
  const movementPredictor = new LocalMovementPredictor();
  const remoteInterpolator = new RemotePlayerInterpolator();
  const captureSession = new MatchCaptureSession();

  let sessionController: ClientSessionController;
  const matchConsumer = new AuthoritativeMatchConsumer({
    localPlayerId: "",
    movementPredictor,
    remoteInterpolator,
    captureSession,
  });

  return createApp({
    initialState: initialClientAppState(),
    schema: clientAppSchema,
    view: context => {
      // 1. Resize observer for responsive stage fitting
      const observer = new ResizeObserver(entries => {
        const entry = entries[0];
        if (entry) {
          context.actions.resize({
            width: entry.contentRect.width,
            height: entry.contentRect.height,
          });
        }
      });
      context.onDispose(() => observer.disconnect());
      context.schedule("frame", () => observer.observe(host));

      // 2. Setup Keyboard Input Controller for Arena
      const requestAllocator = createRequestIdAllocator();
      let currentMatchId: string | null = null;
      const initialDest = {
        contextId: undefined,
        commands: { move: () => {}, bomb: () => {} },
        usable: () => false,
        combat: false,
      };
      const inputController = createInputController({
        destination: initialDest,
        scheduler: timeoutScheduler,
        onStatus: status => {
          movementPredictor.recordInput(status.inputSeq, status.direction);
        },
      });

      const setupInputDestination = (matchId: string) => {
        if (currentMatchId === matchId) return;
        currentMatchId = matchId;
        const dest = createIntentionCommandDestination({
          context: { kind: "match", matchId },
          connection,
          requestAllocator,
          onLocalError: err => console.warn("Movement intention local warning:", err),
        });
        inputController.replaceDestination(dest);
      };

      // 3. Setup Session Controller
      sessionController = new ClientSessionController({
        connection,
        inputController,
        movementPredictor,
        remoteInterpolator,
        matchConsumer,
        onStateChange: state => {
          context.actions.updateFromSession(state);
          if (state.screen === "results" && matchConsumer.getOutcome()) {
            context.actions.setOutcome(matchConsumer.getOutcome());
          }
          if (state.screen === "arena" && state.matchId) {
            setupInputDestination(state.matchId);
          } else if (state.screen !== "arena") {
            if (currentMatchId !== null) {
              currentMatchId = null;
              inputController.replaceDestination(initialDest);
            }
          }
        },
      });

      // 4. Connect session on startup (queued outside view mounting/frame lane to avoid ACTION_REENTRANT)
      queueMicrotask(() => {
        connection.connect();
      });

      // 5. Authoritative match sync frame loop
      let live = true;
      let frameHandle = 0;
      let lastTime = performance.now();
      const syncTick = (now: number) => {
        if (!live) return;
        const dt = Math.min(100, Math.max(0, now - lastTime));
        lastTime = now;

        const currentScreen = sessionController.getState().screen;
        if (currentScreen === "arena" || currentScreen === "results") {
          const map = matchConsumer.getMapPresentation();
          if (context.state.arenaMap.settingId !== map.settingId
            || context.state.arenaMap.columns !== map.columns || context.state.arenaMap.rows !== map.rows) {
            context.actions.setArenaMap(map);
          }
          movementPredictor.updateLocal(dt, matchConsumer.getCollisionQuery());

          matchConsumer.advancePresentation(dt);
          const entities = matchConsumer.getSceneEntities();
          if (entities.length > 0) {
            context.actions.syncSceneEntities(entities);
          }
          const time = matchConsumer.getFormattedRemainingTime();
          context.actions.updateMatchTime(time);

          // Ensure local player ID is assigned to match consumer
          const myId = sessionController.getState().playerId;
          if (myId && (matchConsumer as any).localPlayerId !== myId) {
            (matchConsumer as any).localPlayerId = myId;
          }
          const curMatchId = sessionController.getState().matchId;
          if (curMatchId && currentMatchId !== curMatchId) {
            setupInputDestination(curMatchId);
          }
        }
        frameHandle = requestAnimationFrame(syncTick);
      };
      frameHandle = requestAnimationFrame(syncTick);

      context.onDispose(() => {
        live = false;
        cancelAnimationFrame(frameHandle);
        inputController.dispose();
        sessionController.dispose();
      });

      // 6. User commands passed down to screens
      const entryCommands = {
        joinQuickPlay: (nickname: string) => sessionController.joinQuickPlay(nickname),
        createLobby: (nickname: string) => sessionController.createLobby(nickname),
        joinByCode: (nickname: string, code: string) => sessionController.joinByCode(nickname, code),
        setNickname: (name: string) => context.actions.setNickname(name),
        setRoomCode: (code: string) => context.actions.setRoomCodeInput(code),
      };

      const lobbyCommands = {
        leaveRoom: () => sessionController.leaveRoom(),
        sendChat: (text: string) => sessionController.sendChatMessage(text),
        setChatDraft: (draft: string) => context.actions.setChatDraft(draft),
      };

      const arenaCommands = {
        sendChat: (text: string) => sessionController.sendChatMessage(text),
        setChatDraft: (draft: string) => context.actions.setChatDraft(draft),
        textFocus: () => inputController?.setFocused(false),
        playAgain: () => {
          context.actions.setRematchStatus({ status: "pending" });
          const nick = sessionController.getState().nickname ?? "Player";
          sessionController.joinRematch(nick);
        },
        openReplay: () => context.actions.openReplay(),
        closeReplay: () => context.actions.closeReplay(),
        leave: () => sessionController.leaveMatch(),
      };

      const arenaScope = inputController ? keyboardScope(inputController) : {};

      // 7. Route and render screens
      return element("main", { class: "client-main-shell" },
        context.when(context.derive(s => s.screen === "entry"), () =>
          createEntryScreen(context, entryCommands), () =>
          context.when(context.derive(s => s.screen === "waiting" || s.screen === "countdown"), () =>
            createLobbyScreen(context, lobbyCommands), () =>
            createArenaScreen(context, arenaScope, arenaCommands),
          ),
        ),
      );
    },
  });
}

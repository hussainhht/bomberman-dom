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
import { WorkerMatchCapture } from "./replay/worker-capture.js";
import { createInputController, standardKeyMap } from "./input/controller.js";
import {
  createIntentionCommandDestination,
  createRequestIdAllocator,
} from "./input/boundary.js";
import { splitKeyboardScope, timeoutScheduler } from "./input/rel3c.js";
import {
  createKeyboardPartner,
  localTestKeys,
  partnerTestKeys,
} from "./testing/same-keyboard.js";
import type { FixtureEntity } from "./arena/fixture.js";
import { sceneFrameChanges } from "./arena/scene-equality.js";
import { compareDepth } from "./arena/geometry.js";
import { piecesPreview, selectMapPieces } from "./arena/map-pieces.js";
import { createEntryScreen } from "./screens/entry.js";
import { createLobbyScreen } from "./screens/lobby.js";
import { createClassicEntryScreen, createClassicLobbyScreen } from "./screens/classic-lobby.js";
import { LobbyPresenter, type LobbyAvatar } from "./screens/lobby-presentation.js";
import { departurePresentation } from "./screens/lobby-scene.js";
import { createArenaScreen } from "./screens/arena.js";

import {
  initialClientAppState,
  clientAppSchema,
  type ClientAppState,
} from "./state.js";
import type { MapId, RoomVisibility } from "../shared/constants.js";
import type { ChatSubmission } from "./session/lifecycle.js";

export {
  initialClientAppState,
  clientAppSchema,
  type ClientAppState,
};

export interface ClientAppOptions {
  wsUrl?: string | undefined;
}

export function createClientApp(host: HTMLElement, options: ClientAppOptions = {}) {
  let classicLobby = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("client") === "lobby";
  // Determine WebSocket URL from current origin
  const defaultWsUrl = typeof window !== "undefined"
    ? `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}/ws`
    : "ws://127.0.0.1:5173/ws";

  const url = options.wsUrl ?? defaultWsUrl;
  const connection = createConnection({ url });

  return createApp({
    initialState: initialClientAppState(),
    schema: clientAppSchema,
    view: context => {
      let live = true;
      const captureSession = new WorkerMatchCapture({
        onReadinessChange: readiness => {
          if (live) context.actions.setReplayReadiness(readiness);
        },
      });
      const movementPredictor = new LocalMovementPredictor();
      const remoteInterpolator = new RemotePlayerInterpolator();
      const matchConsumer = new AuthoritativeMatchConsumer({
        localPlayerId: "",
        movementPredictor,
        remoteInterpolator,
        captureSession,
      });
      let sessionController: ClientSessionController;
      // 1. Resize observer for responsive stage fitting
      const observer = new ResizeObserver(entries => {
        const entry = entries[0];
        if (entry && live) {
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
          if (status.combat) movementPredictor.recordInput(status.inputSeq, status.direction);
        },
      });
      const partnerController = createInputController({
        destination: initialDest,
        scheduler: timeoutScheduler,
        keys: partnerTestKeys,
      });
      partnerController.setEnabled(false);
      let splitKeys = false;
      const keyboardPartner = createKeyboardPartner({
        url,
        controller: partnerController,
        onChange: view => {
          if (!live) return;
          const split = view.status === "joined" || view.status === "in_match";
          if (split !== splitKeys) {
            splitKeys = split;
            inputController.setKeys(split ? localTestKeys : standardKeyMap);
          }
          context.actions.setKeyboardPartner(view);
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
      let currentLobbyId: string | null = null;
      // Input teardown can run after Rel3c state is disposed. Keep its gate in
      // the effect closure as well as the serializable HUD presentation state.
      let lobbyChatActive = false;
      const lobbyPresenter = new LobbyPresenter();
      const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
      let lobbyInputFrozen = false;
      let previousAvatars: readonly LobbyAvatar[] = [];
      let previousLobbyUi = "";
      let previousScene: FixtureEntity[] = [];
      let sceneMatchId: string | null = null;
      let hasMapArtwork = false;
      const setupLobbyInput = (roomId: string) => {
        if (currentLobbyId === roomId) return;
        currentLobbyId = roomId;
        inputController.replaceDestination({ contextId: roomId, combat: false,
          usable: () => {
            const state = sessionController.getState();
            return !lobbyChatActive && connection.getStatus() === "open" && state.roomId === roomId && (state.screen === "waiting" || state.screen === "countdown") &&
              departurePresentation({ phase: state.screen === "countdown" ? "countdown" : "waiting", deadlineMs: state.countdownEndsAtMs }, sessionController.getServerTimeMs()).stage === "gathering";
          }, commands: { move: (direction, seq) => sessionController.sendLobbyMovement(direction, seq), bomb() {} },
        });
      };

      // 3. Setup Session Controller
      sessionController = new ClientSessionController({
        connection,
        inputController,
        movementPredictor,
        remoteInterpolator,
        matchConsumer,
        onStateChange: state => {
          if (!live) return;
          if (state.screen === "arena" && state.connectionStatus === "closed") captureSession.abortCapture();
          const isLobby = state.screen === "waiting" || state.screen === "countdown";
          const changedLobby = currentLobbyId !== null && state.roomId !== currentLobbyId;
          if (!isLobby || changedLobby) lobbyChatActive = false;
          const active = host.ownerDocument.activeElement;
          const leavingLobby = (context.state.screen === "waiting" || context.state.screen === "countdown") && !isLobby;
          if (leavingLobby || changedLobby) {
            lobbyPresenter.clear();
            previousAvatars = [];
            lobbyInputFrozen = false;
          }
          if (sceneMatchId !== null && state.screen !== "arena" && state.screen !== "results" && state.screen !== "replay") {
            sceneMatchId = null;
            previousScene = [];
            hasMapArtwork = false;
          }
          const disablingMap = active?.id === "lobby-map-select" && (state.screen !== "waiting" || state.connectionStatus !== "open");
          const disablingSize = active instanceof HTMLElement && active.matches(".lobby-size-button") && (state.screen !== "waiting" || state.connectionStatus !== "open");
          const disablingControl = state.connectionStatus !== "open" && active instanceof HTMLElement && active.matches(".lobby-screen-wrapper button, .lobby-screen-wrapper select");
          if (leavingLobby || disablingMap || disablingSize || disablingControl) {
            // Disabling/removing a focused native control emits blur. Hand focus
            // to the stable shell before the next Rel3c render applies it.
            queueMicrotask(() => {
              if (live && host.ownerDocument.activeElement === active) host.querySelector<HTMLElement>(".client-main-shell")?.focus({ preventScroll: true });
            });
          }
          // Position publications arrive often; roster, chat and controls do not.
          // The frame sampler below consumes lobby positions without invalidating
          // the whole Rel3c lobby tree for each server movement step.
          const lobbyUi = isLobby
            ? JSON.stringify({ screen: state.screen, connectionStatus: state.connectionStatus, nickname: state.nickname,
                roomId: state.roomId, roomCode: state.roomCode, isHost: state.isHost, players: state.players,
                chatMessages: state.chatMessages, playerId: state.playerId, countdownEndsAtMs: state.countdownEndsAtMs,
                visibility: state.visibility, mapId: state.mapId,
                mapSize: state.mapSize, error: state.error }) : "";
          if (!lobbyUi || lobbyUi !== previousLobbyUi) context.actions.updateFromSession(state);
          previousLobbyUi = lobbyUi;
          if (state.screen === "results" && matchConsumer.getOutcome()) {
            context.actions.setOutcome(matchConsumer.getOutcome());
          }
          if (state.screen === "arena" && state.matchId) {
            if (classicLobby && typeof window !== "undefined") {
              window.history.replaceState(window.history.state, "", window.location.pathname);
              classicLobby = false;
            }
            currentLobbyId = null;
            setupInputDestination(state.matchId);
          } else if (isLobby && state.roomId) {
            currentMatchId = null;
            setupLobbyInput(state.roomId);
          } else if (state.screen !== "arena") {
            if (currentMatchId !== null || currentLobbyId !== null) {
              currentMatchId = null;
              currentLobbyId = null;
              inputController.replaceDestination(initialDest);
            }
          }
        },
      });

      // 4. Connect session on startup (queued outside view mounting/frame lane to avoid ACTION_REENTRANT)
      queueMicrotask(() => {
        if (live) connection.connect();
      });

      // 5. Authoritative match sync frame loop
      let frameHandle = 0;
      let lastTime = performance.now();
      const syncTick = (now: number) => {
        if (!live) return;
        const dt = Math.min(100, Math.max(0, now - lastTime));
        lastTime = now;

        const currentScreen = sessionController.getState().screen;
        if (currentScreen === "waiting" || currentScreen === "countdown") {
          const state = sessionController.getState();
          const serverNow = sessionController.getServerTimeMs();
          if (state.roomId && serverNow !== null) {
            const phase = currentScreen === "countdown" ? "countdown" : "waiting";
            const frozen = departurePresentation({ phase, deadlineMs: state.countdownEndsAtMs }, serverNow).stage !== "gathering";
            if (frozen && !lobbyInputFrozen) {
              inputController.reset();
              partnerController.reset();
            }
            lobbyInputFrozen = frozen;
            const avatars = lobbyPresenter.sample({ roomId: state.roomId,
              lobby: state.lobby, players: state.players, localPlayerId: state.playerId, phase, deadlineMs: state.countdownEndsAtMs,
              snapshotTimeMs: state.lobbyServerTimeMs, nowMs: serverNow, reducedMotion: motionPreference.matches,
            });
            if (frozen || avatars.length !== previousAvatars.length || avatars.some((avatar, index) => avatar !== previousAvatars[index])) {
              context.actions.showLobbyFrame({ time: serverNow, avatars });
              previousAvatars = avatars;
            }
          }
        }
        if (currentScreen === "arena" || currentScreen === "results") {
          const matchId = sessionController.getState().matchId;
          if (matchId !== sceneMatchId) {
            previousScene = [];
            sceneMatchId = matchId;
            const map = matchConsumer.getMapPresentation();
            hasMapArtwork = Boolean(selectMapPieces(map.settingId, piecesPreview()));
            if (matchId) context.actions.setArenaMap({
              ...map, walls: matchConsumer.getWallRows(), artwork: hasMapArtwork,
            });
          }
          movementPredictor.updateLocal(dt, matchConsumer.getCollisionQuery());

          matchConsumer.advancePresentation(dt);
          // Sort the plain frame before committing it. Keyed reconciliation then
          // observes membership/order and never subscribes to moving coordinates.
          const entities = matchConsumer.getSceneEntities(undefined, !hasMapArtwork).sort(compareDepth);
          const changes = sceneFrameChanges(previousScene, entities);
          if (changes) context.actions.patchSceneEntities(changes);
          previousScene = entities;
          const time = matchConsumer.getFormattedRemainingTime();
          if (context.state.matchTime !== time) context.actions.updateMatchTime(time);

          // Ensure local player ID is assigned to match consumer
          const myId = sessionController.getState().playerId;
          if (myId && (matchConsumer as any).localPlayerId !== myId) {
            (matchConsumer as any).localPlayerId = myId;
          }
          const curMatchId = sessionController.getState().matchId;
          if (currentScreen === "arena" && curMatchId && currentMatchId !== curMatchId) {
            setupInputDestination(curMatchId);
          }
        }
        frameHandle = requestAnimationFrame(syncTick);
      };
      frameHandle = requestAnimationFrame(syncTick);

      context.onDispose(() => {
        live = false;
        cancelAnimationFrame(frameHandle);
        captureSession.dispose();
        keyboardPartner.dispose();
        partnerController.dispose();
        inputController.dispose();
        sessionController.dispose();
        connection.dispose();
      });

      // 6. User commands passed down to screens
      const entryCommands = {
        connect: () => connection.connect(),
        joinQuickPlay: (nickname: string) => sessionController.joinQuickPlay(nickname),
        createLobby: (nickname: string) => sessionController.createLobby(nickname),
        joinByCode: (nickname: string, code: string) => sessionController.joinByCode(nickname, code),
        setNickname: (name: string) => context.actions.setNickname(name),
        setRoomCode: (code: string) => context.actions.setRoomCodeInput(code),
      };

      const lobbyCommands = {
        leaveRoom: () => {
          keyboardPartner.disconnect();
          sessionController.leaveRoom();
        },
        sendChat: (text: string, complete?: (result: ChatSubmission) => void) => sessionController.sendChatMessage(text, complete),
        setChatDraft: (draft: string) => context.actions.setChatDraft(draft),
        setChatUI: (value: { open?: boolean; pending?: boolean; feedback?: string | null }) => {
          if (value.open !== undefined) lobbyChatActive = value.open;
          context.actions.setLobbyChat(value);
        },
        setChatPreviews: (messages: ChatMessageSummary[]) => context.actions.setChatPreviews(messages),
        setCopyFeedback: (message: string | null) => context.actions.setCopyFeedback(message),
        resetInput: () => {
          inputController.setFocused(false);
          partnerController.setFocused(false);
          inputController.reset();
          partnerController.reset();
        },
        focus: (target: "world" | "chat") => {
          host.querySelector<HTMLElement>(target === "world" ? "#lobby-world" : "#lobby-chat-input")?.focus({ preventScroll: true });
        },
        input: splitKeyboardScope(inputController, partnerController),
        addKeyboardPartner: () => {
          const code = context.state.roomCode;
          if (code) keyboardPartner.connect(code);
        },
        setMapSize: (size: Parameters<ClientSessionController["setMapSize"]>[0]) => sessionController.setMapSize(size),
        setMap: (mapId: Parameters<ClientSessionController["setMap"]>[0]) => sessionController.setMap(mapId),
        setVisibility: (visibility: Parameters<ClientSessionController["setVisibility"]>[0]) => sessionController.setVisibility(visibility),
      };

      const arenaCommands = {
        sendChat: (text: string) => sessionController.sendChatMessage(text),
        setChatDraft: (draft: string) => context.actions.setChatDraft(draft),
        textFocus: () => {
          inputController.setFocused(false);
          partnerController.setFocused(false);
        },
        playAgain: () => {
          keyboardPartner.disconnect();
          context.actions.setRematchStatus({ status: "pending" });
          const nick = sessionController.getState().nickname ?? "Player";
          sessionController.joinRematch(nick);
        },
        openReplay: () => context.actions.openReplay(),
        closeReplay: () => context.actions.closeReplay(),
        leave: () => {
          keyboardPartner.disconnect();
          sessionController.leaveMatch();
        },
      };

      const arenaScope = splitKeyboardScope(inputController, partnerController);

      // 7. Route and render screens
      return element("main", { class: "client-main-shell", tabindex: -1 },
        context.when(context.derive(s => s.screen === "entry"), entryContext =>
          classicLobby ? createClassicEntryScreen(entryContext, entryCommands) : createEntryScreen(entryContext, entryCommands), () =>
          context.when(context.derive(s => s.screen === "waiting" || s.screen === "countdown"), lobbyContext =>
            classicLobby ? createClassicLobbyScreen(lobbyContext, lobbyCommands) : createLobbyScreen(lobbyContext, lobbyCommands), arenaContext =>
            createArenaScreen(arenaContext, arenaScope, arenaCommands),
          ),
        ),
      );
    },
  });
}

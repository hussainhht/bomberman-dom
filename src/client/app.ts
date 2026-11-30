import { createApp, element } from "Rel3c";
import { createConnection } from "./network/connection.js";
import { ClientSessionController } from "./session/lifecycle.js";
import { AuthoritativeMatchConsumer } from "./arena/match-consumer.js";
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
import { LobbyPresenter, type LobbyAvatar } from "./screens/lobby-presentation.js";
import { departurePresentation } from "./screens/lobby-scene.js";
import { createArenaScreen } from "./screens/arena.js";
import type { RoomChatCommands } from "./screens/room-chat.js";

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
      const resetKeyboardInput = () => {
        inputController.setFocused(false);
        partnerController.setFocused(false);
        inputController.reset();
        partnerController.reset();
      };
      const focus = (selector: string) => host.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
      const focusShell = () => focus(".client-main-shell");
      const focusResultsAfterFrame = () => context.schedule("frame", () => {
        queueMicrotask(() => {
          if (live && context.state.screen === "results" && !context.state.postMatch.replayActive) focus("#match-results-heading");
        });
      });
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

      let matchInputEliminated = false;
      const setupInputDestination = (matchId: string) => {
        if (currentMatchId === matchId) return;
        currentMatchId = matchId;
        matchInputEliminated = false;
        const dest = createIntentionCommandDestination({
          context: { kind: "match", matchId },
          connection,
          requestAllocator,
          onLocalError: err => console.warn("Movement intention local warning:", err),
        });
        inputController.replaceDestination({ ...dest, usable: () => !chatActive && !matchInputEliminated && dest.usable() });
      };
      let currentLobbyId: string | null = null;
      // Input teardown can run after Rel3c state is disposed. Keep its gate in
      // the effect closure as well as the serializable HUD presentation state.
      let chatActive = false;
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
            return !chatActive && connection.getStatus() === "open" && state.roomId === roomId && (state.screen === "waiting" || state.screen === "countdown") &&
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
        onStateChange: (state, changes) => {
          if (!live) return;
          if (changes.chatMessages && Object.keys(changes).length === 1) {
            context.actions.setChatHistory(changes.chatMessages);
            return;
          }
          if (state.screen === "arena" && state.connectionStatus === "closed") captureSession.abortCapture();
          const isLobby = state.screen === "waiting" || state.screen === "countdown";
          const changedLobby = currentLobbyId !== null && state.roomId !== currentLobbyId;
          const active = host.ownerDocument.activeElement;
          const previousScreen = context.state.screen;
          const leavingLobby = (previousScreen === "waiting" || previousScreen === "countdown") && !isLobby;
          const wasMatch = previousScreen === "arena" || previousScreen === "results" || previousScreen === "replay";
          const leavingMatch = wasMatch && state.screen !== "arena" && state.screen !== "results" && state.screen !== "replay";
          const enteringResults = previousScreen === "arena" && state.screen === "results";
          const losingMatchConnection = wasMatch && context.state.connectionStatus === "open" && state.connectionStatus !== "open";
          const roomChatUnavailable = context.state.roomId !== state.roomId || state.connectionStatus !== "open";
          const relinquishMatchFocus = active instanceof HTMLElement && (
            ((leavingMatch || enteringResults) && active.closest(".arena-screen-wrapper") !== null) ||
            (roomChatUnavailable && active.closest(".play-again-btn") !== null)
          );
          const relinquishChatFocus = roomChatUnavailable && active instanceof HTMLElement &&
            active.closest(".room-chat-overlay, .room-chat-toggle") !== null;
          if (leavingMatch || enteringResults || losingMatchConnection) resetKeyboardInput();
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
          if (leavingLobby || disablingMap || disablingSize || disablingControl || relinquishMatchFocus || relinquishChatFocus) {
            // Disabling/removing a focused native control emits blur. Hand focus
            // to the stable shell before the next Rel3c render applies it.
            queueMicrotask(() => {
              if (live && host.ownerDocument.activeElement === active) focusShell();
            });
          }
          // Position publications arrive often; roster, chat and controls do not.
          // The frame sampler below consumes lobby positions without invalidating
          // the whole Rel3c lobby tree for each server movement step.
          const lobbyUi = isLobby
            ? JSON.stringify({ screen: state.screen, connectionStatus: state.connectionStatus, nickname: state.nickname,
                roomId: state.roomId, roomCode: state.roomCode, isHost: state.isHost, players: state.players,
                playerId: state.playerId, countdownEndsAtMs: state.countdownEndsAtMs,
                visibility: state.visibility, mapId: state.mapId,
                mapSize: state.mapSize, error: state.error }) : "";
          if (!lobbyUi || lobbyUi !== previousLobbyUi) context.actions.updateFromSession(state);
          chatActive = context.state.chatOpen;
          previousLobbyUi = lobbyUi;
          if (state.screen === "results" && matchConsumer.getOutcome()) {
            context.actions.setOutcome(matchConsumer.getOutcome());
          }
          if (enteringResults || ((relinquishMatchFocus || relinquishChatFocus) && state.screen === "results")) focusResultsAfterFrame();
          if (losingMatchConnection && state.screen === "arena") {
            context.schedule("frame", () => {
              queueMicrotask(() => {
                if (live && context.state.screen === "arena" && context.state.connectionStatus !== "open") {
                  host.querySelector<HTMLElement>("#match-connection-heading")?.focus({ preventScroll: true });
                }
              });
            });
          }
          if (state.screen === "arena" && state.matchId) {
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
        onAuthoritativeMessage: message => {
          if (message.type !== "game:update" || matchInputEliminated) return;
          const playerId = context.state.playerId;
          const player = playerId ? matchConsumer.getPlayer(playerId) : undefined;
          if (player && (player.eliminated || player.lives === 0)) {
            matchInputEliminated = true;
            inputController.reset();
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
          const entities = matchConsumer.getSceneEntities(undefined, !hasMapArtwork, context.state.debugHitboxes).sort(compareDepth);
          const changes = sceneFrameChanges(previousScene, entities);
          if (changes) context.actions.patchSceneEntities(changes);
          previousScene = entities;
          const time = matchConsumer.getFormattedRemainingTime();
          if (context.state.matchTime !== time) context.actions.updateMatchTime(time);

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

      const roomChatCommands: RoomChatCommands = {
        sendChat: (text, complete) => sessionController.sendChatMessage(text, complete),
        setChatDraft: draft => context.actions.setChatDraft(draft),
        setChatUI: patch => {
          if (patch.open !== undefined) chatActive = patch.open;
          context.actions.setRoomChat(patch);
        },
        setChatPreviews: messages => context.actions.setChatPreviews(messages),
        resetInput: resetKeyboardInput,
        focusChatTarget: target => {
          if (target === "composer") focus("#room-chat-input");
          else if (context.state.screen === "results") focus("#match-results-heading");
          else if (context.state.screen === "arena") focus("#match-arena");
          else focus("#lobby-world");
        },
        scrollChatHistory: () => {
          const history = host.querySelector<HTMLElement>("#room-chat-history");
          if (history) history.scrollTop = history.scrollHeight;
        },
      };

      const lobbyCommands = {
        ...roomChatCommands,
        leaveRoom: () => {
          keyboardPartner.disconnect();
          sessionController.leaveRoom();
        },
        setCopyFeedback: (message: string | null) => context.actions.setCopyFeedback(message),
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
        ...roomChatCommands,
        playAgain: () => {
          const state = context.state;
          if (state.screen !== "results" || !state.roomId || state.connectionStatus !== "open" || state.postMatch.rematchStatus === "pending") return;
          context.actions.setRematchStatus({ status: "pending" });
          keyboardPartner.disconnect();
          const nick = sessionController.getState().nickname ?? "Player";
          if (!sessionController.joinRematch(nick) && context.state.postMatch.rematchStatus === "pending") {
            context.actions.setRematchStatus({ status: "failed", error: sessionController.getState().error ?? "Could not request a rematch." });
          }
        },
        openReplay: () => {
          const state = context.state;
          const readiness = state.postMatch.replayReadiness;
          if (state.screen !== "results" || state.postMatch.replayActive || readiness?.status !== "ready" || readiness.matchId !== state.matchId) return;
          resetKeyboardInput();
          chatActive = false;
          const active = host.ownerDocument.activeElement;
          queueMicrotask(() => {
            if (live && host.ownerDocument.activeElement === active) focusShell();
          });
          context.actions.openReplay();
        },
        closeReplay: () => {
          queueMicrotask(() => {
            if (!live || !context.state.postMatch.replayActive) return;
            focusShell();
            context.actions.closeReplay();
            focusResultsAfterFrame();
          });
        },
        leave: () => {
          keyboardPartner.disconnect();
          sessionController.leaveMatch();
        },
      };

      const arenaScope = splitKeyboardScope(inputController, partnerController);

      // 7. Route and render screens
      return element("main", { class: "client-main-shell", tabindex: -1 },
        context.when(context.derive(s => s.screen === "entry"), entryContext =>
          createEntryScreen(entryContext, entryCommands), () =>
          context.when(context.derive(s => s.screen === "waiting" || s.screen === "countdown"), lobbyContext =>
            createLobbyScreen(lobbyContext, lobbyCommands), arenaContext =>
            createArenaScreen(arenaContext, arenaScope, arenaCommands),
          ),
        ),
      );
    },
  });
}

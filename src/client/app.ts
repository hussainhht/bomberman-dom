import { createApp, element, type KeyboardHandler } from "Rel3c";
import { localPlay } from "./local/mode.js";
import { createLocalConnection, SOLO_SEAT, type LocalOptions } from "./local/connection.js";
import { createSwitchableConnection } from "./local/switch.js";
import { DEFAULT_MAP_ID, DEFAULT_MAP_SIZE, type CharacterId } from "../shared/constants.js";
import { createConnection } from "./network/connection.js";
import { ClientSessionController } from "./session/lifecycle.js";
import { createSeatStore, screenPath } from "./session/seat.js";
import { AuthoritativeMatchConsumer } from "./arena/match-consumer.js";
import { MATCH_LIMIT_MS } from "../game/match.js";
import { LocalMovementPredictor, RemotePlayerInterpolator } from "./arena/movement-sync.js";
import { WorkerMatchCapture } from "./replay/worker-capture.js";
import { createInputController } from "./input/controller.js";
import {
  createIntentionCommandDestination,
  createRequestIdAllocator,
} from "./input/boundary.js";
import { editable, splitKeyboardScope, timeoutScheduler } from "./input/rel3c.js";
import {
  createKeyboardPartner,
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
import { createArenaScreen, type ArenaCommands } from "./screens/arena.js";
import type { RoomChatCommands } from "./screens/room-chat.js";
import { defaultSettings, gameplayKeyMap, loadPlayerSettings, savePlayerSettings, tryRebind, type PlayerSettings } from "./input/settings.js";
import type { ArenaMenuPage, ArenaMenuState } from "./screens/arena-menu-state.js";
import { createPauseClient, type PauseCommand } from "./arena/pause-client.js";
import { remainingSeconds } from "./countdown.js";
import { formatRemainingMatchTime } from "./hud/match-timer.js";
import { createSceneEventTracker } from "./arena/scene-events.js";
import { createArtPreloader } from "./arena/preload.js";
import { createSoundPlayer } from "./audio/sound.js";
import { createIntroMusic } from "./audio/intro.js";
import { createEventMusic } from "./audio/event-music.js";
import type { SoundCue } from "./audio/sound.js";
import { readAbilityHud, sameAbilityHud } from "./arena/ability-hud.js";
import { VICTORY_TIMELINE } from "./victory/timeline.js";
import type { HelpTopic } from "./screens/help-topics.js";
import { modePickerVisible } from "./screens/mode-select.js";
import type { GameMode } from "../shared/game-mode.js";
import { evaluateMatchEvent, INITIAL_MATCH_EVENT, sameMatchEvent } from "./arena/match-events.js";
import { touchEnabled } from "./screens/touch.js";
import { fetchSharedOrigin, invitedRoomCode, inviteLink, loadCharacter, loadNickname, saveCharacter, saveNickname } from "./invite.js";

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
  const savedCharacter = loadCharacter();
  const localOptions: LocalOptions = { mapId: DEFAULT_MAP_ID, mapSize: DEFAULT_MAP_SIZE, characterId: savedCharacter };
  const connection = createSwitchableConnection(createConnection({ url }), createLocalConnection(localOptions));
  const startingState = initialClientAppState();
  startingState.settings = loadPlayerSettings();
  startingState.nickname = loadNickname();
  startingState.preferredCharacterId = savedCharacter;
  if (!localPlay && typeof window !== "undefined") startingState.roomCodeInput = invitedRoomCode(window.location.search, window.location.pathname);
  const seats = createSeatStore();
  // A link to another room wins over the seat this tab still had.
  if (startingState.roomCodeInput && seats.load()?.roomCode !== startingState.roomCodeInput) seats.clear();
  const startingSeat = seats.load();
  startingState.resuming = startingSeat !== null;
  const startsSolo = localPlay || startingSeat?.token === SOLO_SEAT;
  startingState.solo = startsSolo;

  return createApp({
    initialState: startingState,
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
      const pause = createPauseClient(connection, requestAllocator);
      let currentMatchId: string | null = null;
      const initialDest = {
        contextId: undefined,
        commands: { move: () => {}, bomb: () => {} },
        usable: () => false,
        combat: false,
      };
      let padDirection: ClientAppState["padDirection"] = "none";
      const inputController = createInputController({
        destination: initialDest,
        scheduler: timeoutScheduler,
        keys: gameplayKeyMap(context.state.settings),
        onStatus: status => {
          padDirection = status.direction;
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
          if (live && context.state.screen === "results" && !context.state.postMatch.replayActive) {
            focus(context.state.postMatch.stage === "scene" ? ".victory-scene" : "#match-results-heading");
          }
        });
      });
      const calmMotion = () => motionPreference.matches || context.state.settings.display.reducedMotion;
      const showRanking = (animateBoard: boolean) => {
        if (sceneStartedAt === null) return;
        sceneStartedAt = null;
        const active = host.ownerDocument.activeElement;
        // Never remove the focused scene from under its own key event.
        queueMicrotask(() => {
          if (!live || context.state.screen !== "results") return;
          if (active instanceof HTMLElement && active.closest(".victory-scene")) focusShell();
          context.actions.setResultsStage({ stage: "board", animateBoard });
          focusResultsAfterFrame();
        });
      };
      let splitKeys = false;
      const keyboardPartner = createKeyboardPartner({
        url,
        controller: partnerController,
        onChange: view => {
          if (!live) return;
          const split = view.status === "joined" || view.status === "in_match";
          if (split !== splitKeys) {
            splitKeys = split;
            inputController.setKeys(gameplayKeyMap(context.state.settings, split));
          }
          context.actions.setKeyboardPartner(view);
        },
      });

      /** The address follows the screen, so a refresh or a copied link leads back here. */
      const showPath = () => {
        if (localPlay || !live) return;
        const { screen, roomCode, solo } = context.state;
        const address = new URL(window.location.href);
        const path = screenPath({ screen, roomCode, solo });
        if (address.pathname === path && !address.searchParams.has("room")) return;
        address.pathname = path;
        address.searchParams.delete("room");
        window.history.replaceState(window.history.state, "", address);
      };
      let matchStartsHere = true;
      let matchInputEliminated = false;
      const pendingAbilities = new Set<string>();
      let abilityNoticeUntil = 0;
      /** Set while the winner's scene plays. */
      let sceneStartedAt: number | null = null;
      let menuOpen = false;
      let matchFrozen = false;
      const setupInputDestination = (matchId: string) => {
        if (currentMatchId === matchId) return;
        currentMatchId = matchId;
        matchInputEliminated = false;
        pendingAbilities.clear();
        const dest = createIntentionCommandDestination({
          context: { kind: "match", matchId },
          connection,
          requestAllocator,
          ...(sessionController.getState().gameMode === "bad_blood" ? { onAbility: (requestId: string) => { pendingAbilities.add(requestId); } } : {}),
          onLocalError: err => console.warn("Movement intention local warning:", err),
        });
        inputController.replaceDestination({ ...dest, usable: () => !chatActive && !menuOpen && !matchFrozen && !matchInputEliminated && dest.usable() });
      };
      let currentLobbyId: string | null = null;
      // Input teardown can run after Rel3c state is disposed. Keep its gate in
      // the effect closure as well as the serializable HUD presentation state.
      let chatActive = false;
      const lobbyPresenter = new LobbyPresenter();
      const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
      const sound = createSoundPlayer(() => live && context.state.settings.display.sound);
      const intro = createIntroMusic();
      const eventMusic = createEventMusic(() => live && context.state.settings.display.sound);
      const syncIntro = () => {
        if (!live || !context.state.settings.display.sound) intro.stop();
        else if (context.state.screen === "entry") intro.play();
        else intro.finish();
      };
      const sceneEvents = createSceneEventTracker();
      let sceneCue = 0;
      const resultCue = (): SoundCue => {
        const outcome = matchConsumer.getOutcome();
        if (outcome?.kind !== "winner") return "draw";
        const winner = outcome.winnerPlayerId ? matchConsumer.getPlayer(outcome.winnerPlayerId) : undefined;
        return winner ? `victory_${winner.appearance}` : "win";
      };
      const preloadArt = createArtPreloader();
      let sharedOrigin: string | null = null;
      let lastTickSecond = 0;
      let lobbyInputFrozen = false;
      let previousAvatars: readonly LobbyAvatar[] = [];
      let previousLobbyUi = "";
      let previousScene: FixtureEntity[] = [];
      let sceneMatchId: string | null = null;
      let frozenSceneSeq: number | null = null;
      let hasMapArtwork = false;
      const setupLobbyInput = (roomId: string) => {
        if (currentLobbyId === roomId) return;
        currentLobbyId = roomId;
        inputController.replaceDestination({ contextId: roomId, combat: false,
          usable: () => {
            const state = sessionController.getState();
            return !chatActive && !menuOpen && !modePickerVisible(context.state) && connection.getStatus() === "open" && state.roomId === roomId && (state.screen === "waiting" || state.screen === "countdown") &&
              departurePresentation({ phase: state.screen === "countdown" ? "countdown" : "waiting", deadlineMs: state.countdownEndsAtMs }, sessionController.getServerTimeMs()).stage === "gathering";
          }, commands: { move: (direction, seq) => sessionController.sendLobbyMovement(direction, seq), bomb() {} },
        });
      };

      const activeArena = () => context.state.screen === "arena" && context.state.connectionStatus === "open";
      const activeLobby = () => context.state.screen === "waiting" || context.state.screen === "countdown";
      const pauseIdentity = () => {
        const { roomId, matchId, playerId } = context.state;
        return activeArena() && roomId && matchId && playerId ? { roomId, matchId, playerId } : null;
      };
      const publishPause = () => {
        const identity = pauseIdentity();
        if (!identity) return;
        context.actions.setPauseMenu(pause.project(identity, !matchInputEliminated, sessionController.getServerTimeMs(), performance.now()));
      };
      const focusArenaAfterFrame = () => context.schedule("frame", () => queueMicrotask(() => {
        if (!live || !activeArena() || context.state.chatOpen) return;
        focus(menuOpen || matchFrozen ? "#arena-menu-heading" : "#match-arena");
      }));
      const blurArenaControl = () => {
        const active = host.ownerDocument.activeElement;
        if (active instanceof Element && active.closest(".arena-menu-layer, .arena-pause-vote")) {
          focus(".arena-screen-wrapper");
        }
      };
      const setMenu = (next: ArenaMenuState, moveFocus = true) => {
        if (!activeArena() && !activeLobby()) return;
        if (next.page !== null && !menuOpen) resetKeyboardInput();
        menuOpen = next.page !== null;
        if (activeLobby() && !menuOpen) {
          // Move focus before removing the dialog. Native blur during a Rel3c
          // render would re-enter the lobby's focus handlers.
          queueMicrotask(() => {
            if (live && activeLobby() && !menuOpen) focus("#lobby-world");
          });
        }
        context.actions.setArenaMenu(next);
        if (activeLobby()) {
          if (moveFocus && menuOpen) context.schedule("frame", () => queueMicrotask(() => {
            if (live && activeLobby() && menuOpen && !context.state.chatOpen) focus("#arena-menu-heading");
          }));
          return;
        }
        if (moveFocus && !context.state.chatOpen) {
          const active = host.ownerDocument.activeElement;
          queueMicrotask(() => {
            if (live && activeArena() && host.ownerDocument.activeElement === active) focus(".arena-screen-wrapper");
          });
          focusArenaAfterFrame();
        }
      };
      // The closed mode cards are inert, which would drop focus on the page body
      // and leave the keyboard dead until the next click.
      const changeModePicker = (change: () => void) => {
        const open = modePickerVisible(context.state);
        change();
        if (!open || modePickerVisible(context.state)) return;
        queueMicrotask(() => {
          if (live && activeLobby() && !menuOpen && !context.state.chatOpen) focus("#lobby-world");
        });
      };
      const closeModePicker = () => changeModePicker(() => context.actions.setModePicker(false));
      const showMenu = (page: ArenaMenuPage) => setMenu({ page, capture: null, error: null });
      const backMenu = () => {
        const menu = context.state.arenaMenu;
        if (menu.capture) {
          setMenu({ ...menu, capture: null, error: null }, false);
        } else if (menu.page && menu.page !== "main") {
          showMenu(activeLobby() || matchFrozen ? null : "main");
        } else if (menu.page || !matchFrozen) {
          showMenu(null);
        }
      };
      const updateSettings = (settings: PlayerSettings) => {
        inputController.setKeys(gameplayKeyMap(settings, splitKeys));
        context.actions.setPlayerSettings(settings);
        savePlayerSettings(settings);
      };
      const handleMenuKey: KeyboardHandler = (key, event) => {
        if (key.type !== "keydown" || (!activeArena() && !activeLobby()) || key.isComposing || key.altKey || key.ctrlKey || key.metaKey) return false;
        const menu = context.state.arenaMenu;
        if (key.key === "Escape" && activeLobby() && !menuOpen && modePickerVisible(context.state)) {
          if (context.state.gameMode !== null) closeModePicker();
          event.preventDefault();
          return true;
        }
        if (key.key === "Escape" && (activeLobby() || menuOpen || matchFrozen || !editable(event.target))) {
          if (!key.repeat) {
            if (menuOpen || matchFrozen) backMenu();
            else showMenu(activeLobby() ? "settings" : "main");
          }
          event.preventDefault();
          return true;
        }
        if (menu.capture && key.key !== "Tab" && key.key !== "ContextMenu" && !/^F\d{1,2}$/.test(key.key)) {
          if (!key.repeat) {
            const result = tryRebind(context.state.settings, menu.capture, key, splitKeys);
            if ("error" in result) setMenu({ ...menu, error: result.error }, false);
            else {
              updateSettings(result.settings);
              setMenu({ ...menu, capture: null, error: null }, false);
            }
          }
          event.preventDefault();
          return true;
        }
        if ((menuOpen || matchFrozen) && key.key === "Tab") {
          const selector = context.state.chatOpen
            ? ".room-chat-overlay button, .room-chat-overlay input, #room-chat-history"
            : "#arena-menu-panel button:not([tabindex='-1']), #arena-menu-panel input, #arena-menu-panel .help-panel, .arena-pause-vote button";
          const focusable = [...host.querySelectorAll<HTMLElement>(selector)]
            .filter(node => !node.matches(":disabled, [aria-disabled='true']") && node.getClientRects().length > 0);
          if (!focusable.length) return false;
          const activeIndex = focusable.indexOf(host.ownerDocument.activeElement as HTMLElement);
          const backwards = (event.nativeEvent as KeyboardEvent).shiftKey;
          const nextIndex = backwards
            ? (activeIndex < 1 ? focusable.length - 1 : activeIndex - 1)
            : (activeIndex + 1) % focusable.length;
          queueMicrotask(() => {
            if (live && (activeArena() || activeLobby()) && (menuOpen || matchFrozen)) focusable[nextIndex]?.focus();
          });
          event.preventDefault();
          return true;
        }
        return false;
      };

      // 3. Setup Session Controller
      sessionController = new ClientSessionController({
        connection,
        requestIdAllocator: requestAllocator,
        inputController,
        movementPredictor,
        remoteInterpolator,
        matchConsumer,
        seats,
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
          if (isLobby && typeof Image !== "undefined") {
            preloadArt(state.mapId);
            if (state.mapVote) {
              for (const candidate of state.mapVote.candidates) preloadArt(candidate);
            }
          }
          if (isLobby && state.players.length > context.state.players.length) sound.play("join");
          const leavingLobby = (previousScreen === "waiting" || previousScreen === "countdown") && !isLobby;
          const wasMatch = previousScreen === "arena" || previousScreen === "results" || previousScreen === "replay";
          const leavingMatch = wasMatch && state.screen !== "arena" && state.screen !== "results" && state.screen !== "replay";
          const enteringResults = previousScreen === "arena" && state.screen === "results";
          const losingMatchConnection = wasMatch && context.state.connectionStatus === "open" && state.connectionStatus !== "open";
          // The notice goes away under the focus it was given when the connection dropped.
          const matchConnectionBack = previousScreen === "arena" && state.screen === "arena" && state.connectionStatus === "open" &&
            active instanceof HTMLElement && active.closest(".arena-connection-notice") !== null;
          if (state.screen === "arena" && previousScreen !== "arena") matchStartsHere = !state.resuming;
          const pathChanged = previousScreen !== state.screen || context.state.roomCode !== state.roomCode || (context.state.resuming && !state.resuming);
          const lostSoloGame = context.state.solo && context.state.resuming && !state.resuming && state.screen === "entry";
          const roomChatUnavailable = context.state.roomId !== state.roomId || state.connectionStatus !== "open";
          const relinquishMatchFocus = active instanceof HTMLElement && (
            ((leavingMatch || enteringResults) && active.closest(".arena-screen-wrapper") !== null) ||
            (roomChatUnavailable && active.closest(".play-again-btn") !== null)
          );
          const relinquishChatFocus = roomChatUnavailable && active instanceof HTMLElement &&
            active.closest(".room-chat-overlay, .room-chat-toggle") !== null;
          if (leavingMatch || enteringResults || losingMatchConnection) resetKeyboardInput();
          if (state.matchId !== context.state.matchId || leavingMatch || enteringResults || losingMatchConnection) {
            pause.reset();
            menuOpen = false;
            matchFrozen = false;
          }
          if (leavingLobby || changedLobby) {
            menuOpen = false;
            lobbyPresenter.clear();
            previousAvatars = [];
            lobbyInputFrozen = false;
          }
          if (sceneMatchId !== null && state.screen !== "arena" && state.screen !== "results" && state.screen !== "replay") {
            sceneMatchId = null;
            previousScene = [];
            hasMapArtwork = false;
          }
          const disablingSize = active instanceof HTMLElement && active.matches(".lobby-size-button") && (state.screen !== "waiting" || state.connectionStatus !== "open");
          const disablingControl = state.connectionStatus !== "open" && active instanceof HTMLElement && active.matches(".lobby-screen-wrapper button, .lobby-screen-wrapper select");
          if (leavingLobby || disablingSize || disablingControl || relinquishMatchFocus || relinquishChatFocus || matchConnectionBack) {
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
                playerId: state.playerId, waitEndsAtMs: state.waitEndsAtMs, countdownEndsAtMs: state.countdownEndsAtMs,
                mapVote: state.mapVote, visibility: state.visibility, mapId: state.mapId,
                mapSize: state.mapSize, gameMode: state.gameMode, botCount: state.botCount, botDifficulty: state.botDifficulty,
                joinRequests: state.joinRequests, resuming: state.resuming, error: state.error }) : "";
          if (!lobbyUi || lobbyUi !== previousLobbyUi) changeModePicker(() => context.actions.updateFromSession(state));
          if (state.screen !== previousScreen) syncIntro();
          if (pathChanged) showPath();
          if (lostSoloGame) queueMicrotask(() => { if (live) endSolo(); });
          chatActive = context.state.chatOpen;
          previousLobbyUi = lobbyUi;
          if (state.screen === "results" && matchConsumer.getOutcome()) {
            context.actions.setOutcome(matchConsumer.getOutcome());
          }
          if (enteringResults) {
            // Purely local: the server finished the match before this begins.
            // Someone coming back to a finished match already saw it, or missed it.
            const scene = matchConsumer.getOutcome() !== null && !calmMotion() && !state.resuming;
            sceneStartedAt = scene ? performance.now() : null;
            sceneCue = 0;
            context.actions.setResultsStage({ stage: scene ? "scene" : "board", animateBoard: false });
            if (!state.resuming) sound.play(scene ? "finale" : resultCue());
            context.actions.setAbilityHud(null);
          } else if (state.screen === "arena" && previousScreen !== "arena" && !state.resuming) {
            sound.play("start");
          }
          if (enteringResults || ((relinquishMatchFocus || relinquishChatFocus) && state.screen === "results")) focusResultsAfterFrame();
          if (matchConnectionBack) focusArenaAfterFrame();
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
            if (currentMatchId !== state.matchId) {
              setupInputDestination(state.matchId);
              publishPause();
            }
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
        handleCommandReply: message => {
          if (typeof message.requestId === "string" && pendingAbilities.delete(message.requestId)) {
            const { status, message: reason, data } = message.payload as { status?: string; message?: string; data?: { fakeBombId?: unknown } };
            if (typeof data?.fakeBombId === "string") matchConsumer.markOwnFake(data.fakeBombId);
            if (status === "rejected" && context.state.screen === "arena") {
              abilityNoticeUntil = performance.now() + 1_600;
              context.actions.showAbilityNotice(reason ?? "Not right now.");
              sound.play("refused");
            }
            return true;
          }
          if (!pause.handleReply(message, performance.now())) return false;
          publishPause();
          return true;
        },
        onAuthoritativeMessage: message => {
          const identity = pauseIdentity();
          if (identity && pause.accept(message, identity, performance.now())) {
            const frozen = pause.isFrozen();
            if (frozen !== matchFrozen) {
              if (!context.state.chatOpen) blurArenaControl();
              if (frozen) matchFrozen = true;
              resetKeyboardInput();
              movementPredictor.resetToConfirmed();
              matchFrozen = frozen;
              if (!frozen) matchConsumer.alignPresentationToAuthority();
              if (context.state.arenaMenu.page === "main") setMenu({ page: null, capture: null, error: null }, false);
              focusArenaAfterFrame();
            }
            publishPause();
          }
          if (message.type !== "game:update" || matchInputEliminated) return;
          const playerId = context.state.playerId;
          const player = playerId ? matchConsumer.getPlayer(playerId) : undefined;
          if (player && (player.eliminated || player.lives === 0)) {
            inputController.reset();
            matchInputEliminated = true;
            publishPause();
          }
        },
      });

      // 4. Connect session on startup (queued outside view mounting/frame lane to avoid ACTION_REENTRANT)
      queueMicrotask(() => {
        if (!live) return;
        if (startsSolo) connection.playSolo();
        else connection.connect();
      });
      if (!localPlay && ["localhost", "127.0.0.1", "[::1]"].includes(window.location?.hostname ?? "")) {
        fetchSharedOrigin().then(origin => { sharedOrigin = origin; });
      }

      // 5. Authoritative match sync frame loop
      let frameHandle = 0;
      let lastTime = performance.now();
      let fpsWindowStart: number | null = null;
      let fpsFrames = 0;
      const syncTick = (now: number) => {
        if (!live) return;
        if (touchEnabled && context.state.padDirection !== padDirection) context.actions.setPadDirection(padDirection);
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
              snapshotTimeMs: state.lobbyServerTimeMs, nowMs: serverNow,
              reducedMotion: motionPreference.matches || context.state.settings.display.reducedMotion,
            });
            // The number must keep moving even when every avatar stands still.
            const startStep = state.countdownEndsAtMs ?? state.waitEndsAtMs;
            const second = startStep === null ? 0 : remainingSeconds(startStep, serverNow);
            if (frozen || second !== lastTickSecond || avatars.length !== previousAvatars.length || avatars.some((avatar, index) => avatar !== previousAvatars[index])) {
              context.actions.showLobbyFrame({ time: serverNow, avatars });
              previousAvatars = avatars;
            }
            if (second !== lastTickSecond) {
              lastTickSecond = second;
              if (phase === "countdown" && second > 0 && second <= 5) sound.play("tick");
            }
          }
        }
        if (currentScreen === "arena" || currentScreen === "results") {
          const matchId = sessionController.getState().matchId;
          if (matchId !== sceneMatchId) {
            previousScene = [];
            sceneMatchId = matchId;
            sceneEvents.reset();
            frozenSceneSeq = null;
            const map = matchConsumer.getMapPresentation();
            hasMapArtwork = Boolean(selectMapPieces(map.settingId, piecesPreview()));
            if (matchId) context.actions.setArenaMap({
              ...map, walls: matchConsumer.getWallRows(), artwork: hasMapArtwork,
            });
          }
          if (!matchFrozen) {
            movementPredictor.updateLocal(dt, matchConsumer.getCollisionQuery());
            matchConsumer.advancePresentation(dt);
          }
          const sequence = matchConsumer.getLastSeq();
          if (!matchFrozen || sequence !== frozenSceneSeq) {
            // Keyed reconciliation observes membership/order, independent of coordinates.
            const entities = matchConsumer.getSceneEntities(undefined, !hasMapArtwork, context.state.debugHitboxes, matchFrozen).sort(compareDepth);
            const changes = sceneFrameChanges(previousScene, entities);
            if (changes) {
              context.actions.patchSceneEntities(changes);
              const events = sceneEvents.update(entities, context.state.playerId);
              for (const event of events) sound.play(event);
              if (events.has("explosion")) context.actions.shakeArena();
            }
            previousScene = entities;
          }
          frozenSceneSeq = matchFrozen ? sequence : null;
          const time = matchFrozen ? formatRemainingMatchTime(pause.frozenMatchTime(), MATCH_LIMIT_MS) : matchConsumer.getFormattedRemainingTime();
          if (context.state.matchTime !== time) context.actions.updateMatchTime(time);
          const currentMatchTimeMs = matchFrozen ? pause.frozenMatchTime() : matchConsumer.getMatchTimeMs();
          const nextEvent = evaluateMatchEvent(matchId, currentMatchTimeMs);
          if (!sameMatchEvent(context.state.matchEvent, nextEvent)) context.actions.setMatchEvent(nextEvent);
          eventMusic.sync(nextEvent.kind, currentScreen === "arena" && !matchFrozen);
          if (currentScreen === "arena") {
            const localId = context.state.playerId;
            const hud = readAbilityHud(localId ? matchConsumer.getPlayer(localId) : undefined, currentMatchTimeMs);
            const before = context.state.abilityHud;
            if (!sameAbilityHud(before, hud)) {
              context.actions.setAbilityHud(hud);
              if (hud?.phase === "ready" && before?.phase === "cooling") sound.play("ready");
            }
            if (abilityNoticeUntil && now >= abilityNoticeUntil) {
              abilityNoticeUntil = 0;
              context.actions.showAbilityNotice("");
            }
            if (pause.needsRefresh(now)) publishPause();
            if (pause.hasDeadline()) {
              const seconds = pause.seconds(sessionController.getServerTimeMs(), now);
              if (seconds !== context.state.pauseMenu.seconds) context.actions.setPauseSeconds(seconds);
            }
          }

          const curMatchId = sessionController.getState().matchId;
          if (currentScreen === "arena" && curMatchId && currentMatchId !== curMatchId) {
            setupInputDestination(curMatchId);
          }
        } else {
          if (context.state.matchEvent.kind !== null) context.actions.setMatchEvent(INITIAL_MATCH_EVENT);
          eventMusic.sync(null, false);
        }
        if (sceneStartedAt !== null) {
          const elapsed = now - sceneStartedAt;
          const outcome = matchConsumer.getOutcome();
          const won = outcome?.kind === "winner";
          if (currentScreen !== "results") sceneStartedAt = null;
          else if (elapsed >= (won ? VICTORY_TIMELINE.endMs : VICTORY_TIMELINE.drawMs)) {
            if (!won) sound.play("draw");
            showRanking(true);
          } else if (won && sceneCue === 0 && elapsed >= VICTORY_TIMELINE.spotlightMs) {
            sceneCue = 1;
            sound.play(resultCue());
          }
        }
        if (currentScreen === "arena" && context.state.settings.display.showFps) {
          fpsWindowStart ??= now;
          if (now - fpsWindowStart >= 1000) {
            const fps = Math.round(fpsFrames * 1000 / (now - fpsWindowStart));
            if (context.state.arenaFps !== fps) context.actions.setArenaFps(fps);
            fpsWindowStart = now;
            fpsFrames = 0;
          }
          fpsFrames++;
        } else {
          if (context.state.arenaFps !== 0) context.actions.setArenaFps(0);
          fpsWindowStart = null;
          fpsFrames = 0;
        }
        frameHandle = requestAnimationFrame(syncTick);
      };
      frameHandle = requestAnimationFrame(syncTick);

      context.onDispose(() => {
        live = false;
        cancelAnimationFrame(frameHandle);
        sound.dispose();
        intro.stop();
        eventMusic.dispose();
        captureSession.dispose();
        keyboardPartner.dispose();
        partnerController.dispose();
        inputController.dispose();
        sessionController.dispose();
        connection.dispose();
      });

      // 6. User commands passed down to screens
      const toggleSound = () => {
        const settings = context.state.settings;
        const enabled = !settings.display.sound;
        updateSettings({ ...settings, display: { ...settings.display, sound: enabled } });
        syncIntro();
        sound.play("tick");
      };
      const setHelpTopic = (topic: HelpTopic) => context.actions.setHelpTopic(topic);
      /** Back at the start screen, the normal game returns to its server. */
      const endSolo = () => {
        if (localPlay || !context.state.solo) return;
        context.actions.setSolo(false);
        connection.playOnline();
      };
      const entryCommands = {
        playIntro: syncIntro,
        connect: () => connection.connect(),
        joinQuickPlay: (nickname: string) => {
          saveNickname(nickname);
          sessionController.joinQuickPlay(nickname, context.state.preferredCharacterId);
        },
        createLobby: (nickname: string) => {
          saveNickname(nickname);
          sessionController.createLobby(nickname, context.state.preferredCharacterId);
        },
        playBots: (nickname: string) => {
          saveNickname(nickname);
          context.actions.setSolo(true);
          connection.playSolo();
          sessionController.createLobby(nickname, context.state.preferredCharacterId);
        },
        joinByCode: (nickname: string, code: string) => {
          saveNickname(nickname);
          sessionController.joinByCode(nickname, code, context.state.preferredCharacterId);
        },
        joinRoom: (nickname: string, roomId: string) => {
          saveNickname(nickname);
          sessionController.joinRoom(nickname, roomId, context.state.preferredCharacterId);
        },
        cancelJoin: () => sessionController.cancelJoin(),
        setRoomSearch: (text: string) => context.actions.setRoomSearch(text),
        toggleSound,
        setNickname: (name: string) => context.actions.setNickname(name),
        setCharacter: (characterId: CharacterId) => {
          saveCharacter(characterId);
          localOptions.characterId = characterId;
          context.actions.setPreferredCharacter(characterId);
        },
        setRoomCode: (code: string) => context.actions.setRoomCodeInput(code),
        setHelpTopic,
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
          else if (context.state.screen === "arena") focus(menuOpen || matchFrozen ? "#arena-menu-heading" : "#match-arena");
          else focus("#lobby-world");
        },
        scrollChatHistory: () => {
          const history = host.querySelector<HTMLElement>("#room-chat-history");
          if (history) history.scrollTop = history.scrollHeight;
        },
      };

      const settingsCommands: Pick<ArenaCommands, "showMenu" | "backMenu" | "handleMenuKey" | "captureBinding" | "resetBindings" | "updateDisplay"> = {
        showMenu,
        backMenu,
        handleMenuKey,
        captureBinding: capture => {
          resetKeyboardInput();
          setMenu({ page: "settings", capture, error: null }, false);
        },
        resetBindings: () => {
          updateSettings({ ...context.state.settings, bindings: defaultSettings().bindings });
          setMenu({ page: "settings", capture: null, error: null }, false);
        },
        updateDisplay: (key, value) => {
          const settings = context.state.settings;
          updateSettings({ ...settings, display: { ...settings.display, [key]: value } });
        },
      };
      const lobbyCommands = {
        ...settingsCommands,
        pad: inputController,
        startMatch: () => {
          const { roomId, screen } = sessionController.getState();
          if (context.state.solo && roomId && screen === "waiting") {
            connection.send({ protocolVersion: 1, type: "local:start", roomId, payload: {} });
          }
        },
        ...roomChatCommands,
        leaveRoom: () => {
          keyboardPartner.disconnect();
          sessionController.leaveRoom();
          // Enter on the next screen should start a new game, not return here.
          // An invite survives a solo warm-up.
          if (!context.state.solo) context.actions.setRoomCodeInput("");
          endSolo();
        },
        setCopyFeedback: (message: string | null) => context.actions.setCopyFeedback(message),
        inviteLink: (code: string) => inviteLink(window.location.origin, sharedOrigin, code),
        input: splitKeyboardScope(inputController, partnerController),
        addKeyboardPartner: () => {
          const code = context.state.roomCode;
          if (code) keyboardPartner.connect(code);
        },
        setMapSize: (size: Parameters<ClientSessionController["setMapSize"]>[0]) => sessionController.setMapSize(size),
        setBotCount: (count: Parameters<ClientSessionController["setBotCount"]>[0]) => sessionController.setBotCount(count),
        setBotDifficulty: (difficulty: Parameters<ClientSessionController["setBotDifficulty"]>[0]) => sessionController.setBotDifficulty(difficulty),
        setReady: (ready: boolean) => sessionController.setReady(ready),
        answerJoin: (joinRequestId: string, accept: boolean) => sessionController.answerJoin(joinRequestId, accept),
        setVisibility: (visibility: Parameters<ClientSessionController["setVisibility"]>[0]) => sessionController.setVisibility(visibility),
        chooseGameMode: (mode: GameMode) => {
          closeModePicker();
          return mode === sessionController.getState().gameMode || sessionController.setGameMode(mode);
        },
        openModePicker: () => {
          resetKeyboardInput();
          context.actions.setModePicker(true);
        },
        closeModePicker,
        voteMap: (mapId: Parameters<ClientSessionController["voteMap"]>[0]) => sessionController.voteMap(mapId),
        selectCharacter: (characterId: CharacterId) => {
          saveCharacter(characterId);
          localOptions.characterId = characterId;
          return sessionController.selectCharacter(characterId);
        },
      };

      const sendPause = (type: PauseCommand, vote?: boolean) => {
        const identity = pauseIdentity();
        if (!identity) return;
        pause.send(type, identity, performance.now(), vote);
        publishPause();
      };
      const arenaCommands: ArenaCommands = {
        pad: inputController,
        startsHere: () => matchStartsHere,
        ...roomChatCommands,
        ...settingsCommands,
        requestPause: () => {
          if (context.state.pauseMenu.canRequest) sendPause("game:pause-request");
        },
        votePause: accept => {
          queueMicrotask(() => {
            if (!live || !activeArena() || !context.state.pauseMenu.canVote) return;
            blurArenaControl();
            sendPause("game:pause-vote", accept);
            focusArenaAfterFrame();
          });
        },
        votePartnerPause: accept => {
          queueMicrotask(() => {
            if (!live || !activeArena() || !context.state.keyboardPartner.canVotePause) return;
            blurArenaControl();
            keyboardPartner.votePause(accept);
            focusArenaAfterFrame();
          });
        },
        setHelpTopic,
        skipVictory: () => {
          if (sceneStartedAt === null || performance.now() - sceneStartedAt < VICTORY_TIMELINE.skipAfterMs) return;
          if (sceneCue === 0) sound.play(resultCue());
          showRanking(false);
        },
        encore: () => {
          if (context.state.screen !== "results" || calmMotion()) return;
          context.actions.encore();
          sound.play(resultCue());
        },
        returnToLobby: () => {
          localOptions.stayInLobby = true;
          arenaCommands.playAgain();
        },
        resumeMatch: () => {
          if (context.state.pauseMenu.canResume) sendPause("game:resume-request");
        },
        playAgain: () => {
          const state = context.state;
          if (state.screen !== "results" || !state.roomId || state.connectionStatus !== "open" || state.postMatch.rematchStatus === "pending") return;
          context.actions.setRematchStatus({ status: "pending" });
          keyboardPartner.disconnect();
          const nick = sessionController.getState().nickname ?? "Player";
          if (!sessionController.joinRematch(nick, context.state.preferredCharacterId) && context.state.postMatch.rematchStatus === "pending") {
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
          resetKeyboardInput();
          keyboardPartner.disconnect();
          sessionController.leaveRoom();
          endSolo();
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

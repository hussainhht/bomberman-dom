import { createActionSchema } from "Rel3c";
import { isMoveDirection, type MoveDirection } from "../shared/protocol/game.js";
import type { ConnectionStatus } from "./network/connection.js";
import type {
  ScreenId,
  RoomPlayerSummary,
  ChatMessageSummary,
  ClientSessionState,
} from "./session/lifecycle.js";
import type { AuthoritativeOutcomeRecord } from "./arena/match-consumer.js";
import type { FixtureEntity } from "./arena/fixture.js";
import { sameSceneValue, isSceneFrameChanges, patchSceneRow } from "./arena/scene-equality.js";
import type { LobbyAvatar } from "./screens/lobby-presentation.js";
import type { LobbyPositions } from "../shared/protocol/lobby-movement.js";
import {
  DEFAULT_CHARACTER_ID,
  DEFAULT_MAP_ID,
  DEFAULT_MAP_SIZE,
  isCharacterId,
  type CharacterId,
  type MapId,
  type MapSize,
} from "../shared/constants.js";
import { cloneMapVote, type MapVoteState } from "../shared/map-vote.js";
import type { ReplayReadiness } from "./replay/types.js";
import type { RoomChatPatch } from "./screens/room-chat.js";
import { CHAT_HISTORY_LIMIT } from "../shared/chat.js";
import { remainingSeconds } from "./countdown.js";
import type { GameMode } from "../shared/game-mode.js";
import { DEFAULT_BOT_DIFFICULTY, type BotCount, type BotDifficulty } from "../shared/bots.js";
import type { JoinRequestSummary, RoomListing } from "../shared/protocol/rooms.js";
import { copyStandings } from "../shared/standings.js";
import type { AbilityHudState } from "./arena/ability-hud.js";
import { HELP_TOPICS, type HelpTopic } from "./screens/help-topics.js";
import { bindingActions, defaultSettings, type PlayerSettings } from "./input/settings.js";
import { initialArenaMenu, initialPauseMenu, type ArenaMenuState, type PauseMenuState } from "./screens/arena-menu-state.js";
import { INITIAL_MATCH_EVENT, type MatchEventState } from "./arena/match-events.js";

export type KeyboardPartnerStatus = "off" | "connecting" | "joined" | "in_match" | "failed";

export interface KeyboardPartnerView {
  status: KeyboardPartnerStatus;
  detail: string;
  canVotePause?: boolean;
}

export interface ClientAppState {
  /** Playing against bots in this browser, with no server. */
  solo: boolean;
  screen: ScreenId;
  connectionStatus: ConnectionStatus;
  nickname: string;
  preferredCharacterId: CharacterId;
  roomCodeInput: string;
  error: string | null;

  // Rooms on the start screen
  rooms: RoomListing[];
  roomSearch: string;
  /** The private room whose host has not answered yet. */
  askingRoomId: string | null;
  /** A refresh or a lost connection is being put back in its seat. */
  resuming: boolean;

  // Room & Lobby
  roomId: string | null;
  roomCode: string | null;
  isHost: boolean;
  phase: "waiting" | "countdown";
  countdownSeconds: number;
  players: RoomPlayerSummary[];
  playerId: string | null;
  lobby: LobbyPositions | null;
  lobbyAvatars: LobbyAvatar[];
  lobbyDeadlineMs: number | null;
  sceneTimeMs: number | null;
  mapVote: MapVoteState | null;
  visibility: "public" | "private";
  mapId: MapId;
  mapSize: MapSize;
  gameMode: GameMode | null;
  botCount: BotCount;
  botDifficulty: BotDifficulty;
  /** People asking this private room's host to let them in. */
  joinRequests: JoinRequestSummary[];
  /** The host reopened the mode cards. They open by themselves until a mode exists. */
  modePickerOpen: boolean;
  helpTopic: HelpTopic;

  // Chat
  chatMessages: ChatMessageSummary[];
  chatDraft: string;
  chatOpen: boolean;
  chatPending: boolean;
  chatFeedback: string | null;
  chatPreviews: ChatMessageSummary[];
  copyFeedback: string | null;

  // Arena & Stage
  debugHitboxes: boolean;
  layout: { width: number; height: number };
  sceneEntities: FixtureEntity[];
  arenaMap: { settingId: string; columns: number; rows: number; walls: readonly string[]; artwork: boolean };
  matchId: string | null;
  matchTime: string;
  matchEvent: MatchEventState;
  outcome: AuthoritativeOutcomeRecord | null;
  settings: PlayerSettings;
  arenaMenu: ArenaMenuState;
  pauseMenu: PauseMenuState;
  arenaFps: number;
  padDirection: MoveDirection;
  /** Counts displayed explosions so each one restarts the board shake. */
  arenaShake: number;
  /** Null in Classic, which has no ability button at all. */
  abilityHud: AbilityHudState | null;
  /** Why the last press was refused. `count` replays the shake. */
  abilityNotice: { text: string; count: number };

  // TESTING ONLY same-keyboard second player. Remove before development.
  keyboardPartner: KeyboardPartnerView;

  // Post match
  postMatch: {
    rematchStatus: "idle" | "pending" | "failed";
    rematchError: string | null;
    replayActive: boolean;
    replayReadiness: ReplayReadiness | null;
    /** The winner's scene plays once per match, then the ranking stays. */
    stage: "scene" | "board";
    /** The ranking builds up after a scene that was not skipped. */
    animateBoard: boolean;
    /** Each poke at the winner replays the performance. */
    encores: number;
  };
}

function initialArenaMap() {
  return { settingId: "super_meth_lab", columns: 13, rows: 11, walls: [], artwork: true };
}

function isChatMessageList(value: unknown): value is ChatMessageSummary[] {
  return Array.isArray(value) && value.every((item: Partial<ChatMessageSummary> | null) =>
    item !== null && typeof item === "object" && typeof item.id === "string" &&
    typeof item.senderPlayerId === "string" && typeof item.senderNickname === "string" &&
    typeof item.text === "string" && Number.isFinite(item.timestampMs));
}

export function initialClientAppState(): ClientAppState {
  return {
    solo: false,
    debugHitboxes: false,
    screen: "entry",
    connectionStatus: "idle",
    nickname: "",
    preferredCharacterId: DEFAULT_CHARACTER_ID,
    roomCodeInput: "",
    error: null,
    rooms: [],
    roomSearch: "",
    askingRoomId: null,
    resuming: false,
    roomId: null,
    roomCode: null,
    isHost: false,
    phase: "waiting",
    countdownSeconds: 10,
    players: [],
    playerId: null,
    lobby: null,
    lobbyAvatars: [],
    lobbyDeadlineMs: null,
    sceneTimeMs: null,
    mapVote: null,
    visibility: "public",
    mapId: DEFAULT_MAP_ID,
    mapSize: DEFAULT_MAP_SIZE,
    gameMode: null,
    botCount: 0,
    botDifficulty: DEFAULT_BOT_DIFFICULTY,
    joinRequests: [],
    modePickerOpen: false,
    helpTopic: "play",
    chatMessages: [],
    chatDraft: "",
    chatOpen: false,
    chatPending: false,
    chatFeedback: null,
    chatPreviews: [],
    copyFeedback: null,
    layout: { width: 1280, height: 720 },
    sceneEntities: [],
    arenaMap: initialArenaMap(),
    matchId: null,
    matchTime: "05:00",
    matchEvent: { ...INITIAL_MATCH_EVENT },
    outcome: null,
    settings: defaultSettings(),
    arenaMenu: initialArenaMenu(),
    pauseMenu: initialPauseMenu(),
    arenaFps: 0,
    padDirection: "none",
    arenaShake: 0,
    abilityHud: null,
    abilityNotice: { text: "", count: 0 },
    keyboardPartner: {
      status: "off",
      detail: "Arrow keys also move you until the second player is added.",
    },
    postMatch: {
      rematchStatus: "idle",
      rematchError: null,
      replayActive: false,
      replayReadiness: null,
      stage: "board",
      animateBoard: true,
      encores: 0,
    },
  };
}

export const clientAppSchema = createActionSchema<ClientAppState>()(({ action }) => ({
  setPlayerSettings: action((value: unknown): value is PlayerSettings =>
    typeof value === "object" && value !== null && "bindings" in value && "display" in value,
    (draft, settings) => {
      for (const action of bindingActions) draft.settings.bindings[action] = [...settings.bindings[action]];
      draft.settings.display = { ...settings.display };
    }),
  setArenaMenu: action((value: unknown): value is ArenaMenuState =>
    typeof value === "object" && value !== null && "page" in value && "capture" in value && "error" in value,
    (draft, menu) => { draft.arenaMenu = menu; }),
  setPauseMenu: action((value: unknown): value is PauseMenuState =>
    typeof value === "object" && value !== null && "phase" in value && "seconds" in value,
    (draft, menu) => { draft.pauseMenu = menu; }),
  setPauseSeconds: action((value: unknown): value is number =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0,
    (draft, seconds) => { draft.pauseMenu.seconds = seconds; }),
  setPadDirection: action(isMoveDirection, (draft, direction) => { draft.padDirection = direction; }),
  setArenaFps: action((value: unknown): value is number =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0,
    (draft, fps) => { draft.arenaFps = fps; }),
  shakeArena: action(draft => { draft.arenaShake++; }),
  setModePicker: action((value: unknown): value is boolean => typeof value === "boolean", (draft, open) => { draft.modePickerOpen = open; }),
  setHelpTopic: action((value: unknown): value is HelpTopic => HELP_TOPICS.some(topic => topic === value), (draft, topic) => { draft.helpTopic = topic; }),
  setAbilityHud: action((value: unknown): value is AbilityHudState | null =>
    value === null || (typeof value === "object" && "phase" in value && "cycle" in value),
    (draft, hud) => { draft.abilityHud = hud && { ...hud }; }),
  showAbilityNotice: action((value: unknown): value is string => typeof value === "string", (draft, text) => {
    draft.abilityNotice = { text, count: draft.abilityNotice.count + (text ? 1 : 0) };
  }),
  setResultsStage: action((value: unknown): value is { stage: "scene" | "board"; animateBoard: boolean } =>
    typeof value === "object" && value !== null && "stage" in value && (value.stage === "scene" || value.stage === "board")
      && "animateBoard" in value && typeof value.animateBoard === "boolean",
    (draft, { stage, animateBoard }) => {
      draft.postMatch.stage = stage;
      draft.postMatch.animateBoard = animateBoard;
    }),
  encore: action(draft => { draft.postMatch.encores++; }),
  toggleHitboxes: action(draft => { draft.debugHitboxes = !draft.debugHitboxes; }),
  resize: action((val: unknown): val is ClientAppState["layout"] => {
    return typeof val === "object" && val !== null
      && "width" in val && typeof val.width === "number" && Number.isFinite(val.width)
      && "height" in val && typeof val.height === "number" && Number.isFinite(val.height);
  }, (draft, size) => {
    draft.layout = { width: size.width, height: size.height };
  }),

  setSolo: action((value: unknown): value is boolean => typeof value === "boolean", (draft, solo) => { draft.solo = solo; }),

  setNickname: action((val: unknown): val is string => typeof val === "string", (draft, name) => {
    draft.nickname = name;
  }),

  setPreferredCharacter: action(isCharacterId, (draft, characterId) => {
    draft.preferredCharacterId = characterId;
  }),

  setRoomCodeInput: action((val: unknown): val is string => typeof val === "string", (draft, code) => {
    draft.roomCodeInput = code;
  }),

  setRoomSearch: action((val: unknown): val is string => typeof val === "string", (draft, text) => {
    draft.roomSearch = text;
  }),

  setChatDraft: action((val: unknown): val is string => typeof val === "string", (draft, text) => {
    draft.chatDraft = text;
  }),

  setRoomChat: action((value: unknown): value is RoomChatPatch => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
    const patch = value as RoomChatPatch;
    return (patch.open === undefined || typeof patch.open === "boolean") &&
      (patch.pending === undefined || typeof patch.pending === "boolean") &&
      (patch.feedback === undefined || patch.feedback === null || typeof patch.feedback === "string");
  }, (draft, value) => {
    if (value.open !== undefined) draft.chatOpen = value.open;
    if (value.pending !== undefined) draft.chatPending = value.pending;
    if (value.feedback !== undefined) draft.chatFeedback = value.feedback;
  }),
  setChatHistory: action(isChatMessageList, (draft, messages) => {
    draft.chatMessages = messages.slice(-CHAT_HISTORY_LIMIT).map(message => ({ ...message }));
  }),
  setChatPreviews: action(isChatMessageList, (draft, messages) => {
    draft.chatPreviews = messages.slice(-3).map(message => ({ ...message }));
  }),
  setCopyFeedback: action((value: unknown): value is string | null => value === null || typeof value === "string", (draft, message) => {
    draft.copyFeedback = message;
  }),

  setError: action((val: unknown): val is string | null => typeof val === "string" || val === null, (draft, err) => {
    draft.error = err;
  }),

  updateFromSession: action((val: unknown): val is ClientSessionState => typeof val === "object" && val !== null && "screen" in val, (draft, session) => {
    const wasLobby = draft.screen === "waiting" || draft.screen === "countdown";
    const isLobby = session.screen === "waiting" || session.screen === "countdown";
    const changedRoom = draft.roomId !== session.roomId;
    if (wasLobby && (!isLobby || changedRoom)) {
      draft.lobbyAvatars = [];
      draft.sceneTimeMs = null;
    }
    const wasMatchView = draft.screen === "arena" || draft.screen === "results" || draft.screen === "replay";
    const isMatchView = session.screen === "arena" || session.screen === "results" || session.screen === "replay";
    if (wasMatchView && !isMatchView) {
      draft.sceneEntities = [];
      draft.arenaMap = initialArenaMap();
      draft.matchTime = "05:00";
      draft.matchEvent = { ...INITIAL_MATCH_EVENT };
      draft.outcome = null;
      draft.arenaShake = 0;
      draft.abilityHud = null;
      draft.abilityNotice = { text: "", count: 0 };
      draft.postMatch.stage = "board";
      draft.postMatch.encores = 0;
    }
    if (session.screen !== "arena" || session.connectionStatus !== "open" || draft.matchId !== session.matchId) {
      if (draft.arenaMenu.page !== null && !(wasLobby && isLobby && !changedRoom)) draft.arenaMenu = initialArenaMenu();
      if (draft.pauseMenu.phase !== "running" || draft.pauseMenu.notice !== null || draft.pauseMenu.canRequest) {
        draft.pauseMenu = initialPauseMenu();
      }
      if (draft.arenaFps !== 0) draft.arenaFps = 0;
    }
    if (changedRoom || wasMatchView !== isMatchView || session.connectionStatus !== "open") {
      draft.chatOpen = false;
      draft.chatPending = false;
      draft.chatFeedback = null;
      draft.chatPreviews = [];
    } else if (draft.screen === "arena" && session.screen === "results") {
      draft.chatOpen = false;
      draft.chatPreviews = [];
    }
    if (changedRoom || !isLobby) draft.copyFeedback = null;
    if (changedRoom) draft.chatDraft = "";
    draft.screen = session.screen;
    draft.connectionStatus = session.connectionStatus;
    if (session.nickname && !draft.nickname) draft.nickname = session.nickname;
    draft.roomId = session.roomId;
    draft.roomCode = session.roomCode;
    draft.matchId = session.matchId;
    draft.isHost = session.isHost;
    draft.players = (session.players ?? []).map(p => ({ ...p }));
    const messages = session.chatMessages ?? [];
    if (changedRoom || draft.chatMessages.length !== messages.length || draft.chatMessages.at(-1)?.id !== messages.at(-1)?.id) {
      draft.chatMessages = messages.map(message => ({ ...message }));
    }
    draft.playerId = session.playerId;
    draft.lobby = isLobby ? session.lobby : null;
    draft.mapVote = session.screen === "countdown" && session.mapVote ? cloneMapVote(session.mapVote) : null;
    const lobbyDeadline = isLobby ? session.countdownEndsAtMs ?? session.waitEndsAtMs : null;
    if (draft.lobbyDeadlineMs !== lobbyDeadline) draft.sceneTimeMs = null;
    draft.lobbyDeadlineMs = lobbyDeadline;
    draft.visibility = session.visibility;
    draft.mapId = session.mapId;
    draft.mapSize = session.mapSize;
    if (changedRoom || !session.isHost || session.screen !== "waiting" || draft.gameMode !== session.gameMode) draft.modePickerOpen = false;
    draft.gameMode = session.gameMode;
    draft.botCount = session.botCount;
    draft.botDifficulty = session.botDifficulty;
    draft.joinRequests = isLobby ? session.joinRequests.map(request => ({ ...request })) : [];
    draft.rooms = session.rooms.map(room => ({ ...room }));
    draft.askingRoomId = session.askingRoomId;
    draft.resuming = session.resuming;
    const localMember = session.playerId ? session.players.find(p => p.id === session.playerId) : undefined;
    if (localMember && isCharacterId(localMember.characterId)) {
      draft.preferredCharacterId = localMember.characterId;
    }
    if (session.error !== undefined) {
      draft.error = session.error;
      if (session.error && draft.postMatch.rematchStatus === "pending") {
        draft.postMatch.rematchStatus = "failed";
        draft.postMatch.rematchError = session.error;
      }
    }
    if (session.screen !== "results") {
      draft.postMatch.rematchStatus = "idle";
      draft.postMatch.rematchError = null;
      draft.postMatch.replayActive = false;
    } else if (draft.postMatch.rematchStatus === "pending" && (!session.roomId || session.connectionStatus !== "open")) {
      draft.postMatch.rematchStatus = "failed";
      draft.postMatch.rematchError = session.connectionStatus === "open"
        ? "The room expired before rematch admission was confirmed."
        : "The connection closed before rematch admission was confirmed.";
    }

    if (isLobby && session.countdownRemainingMs !== null) {
      draft.phase = "countdown";
      draft.countdownSeconds = remainingSeconds(session.countdownRemainingMs, 0);
    } else {
      draft.phase = session.screen === "countdown" ? "countdown" : "waiting";
    }
  }),

  showLobbyFrame: action((value: unknown): value is { time: number; avatars: LobbyAvatar[] } =>
    typeof value === "object" && value !== null && "time" in value && typeof value.time === "number" && Number.isFinite(value.time)
      && "avatars" in value && Array.isArray(value.avatars), (draft, frame) => {
    if (draft.lobbyDeadlineMs !== null) draft.sceneTimeMs = frame.time;
    if (draft.lobbyAvatars.length !== frame.avatars.length || frame.avatars.some((avatar, index) => avatar.id !== draft.lobbyAvatars[index]?.id)) {
      draft.lobbyAvatars = frame.avatars.map(avatar => ({ ...avatar }));
    } else {
      frame.avatars.forEach((avatar, index) => {
        const current = draft.lobbyAvatars[index]!;
        for (const key of Object.keys(avatar) as (keyof LobbyAvatar)[]) {
          if (current[key] !== avatar[key]) (current as unknown as Record<string, unknown>)[key] = avatar[key];
        }
      });
    }
    if (draft.lobbyDeadlineMs !== null) draft.countdownSeconds = remainingSeconds(draft.lobbyDeadlineMs, frame.time);
  }),

  syncSceneEntities: action(
    (val: unknown): val is FixtureEntity[] => Array.isArray(val),
    (draft, entities) => {
      // Preserve unchanged rows so static terrain/sprite bindings keep their
      // dependencies. Replacing the whole array dirties every keyed row at 60 Hz.
      for (let index = 0; index < entities.length; index++) {
        const entity = entities[index]!;
        if (!sameSceneValue(draft.sceneEntities[index], entity)) draft.sceneEntities[index] = { ...entity };
      }
      if (draft.sceneEntities.length !== entities.length) draft.sceneEntities.length = entities.length;
    },
  ),

  patchSceneEntities: action(isSceneFrameChanges, (draft, frame) => {
    for (const { index, entity } of frame.updates) {
      const current = draft.sceneEntities[index];
      if (current?.id === entity.id && current.kind === entity.kind) patchSceneRow(current, entity);
      else draft.sceneEntities[index] = { ...entity };
    }
    if (draft.sceneEntities.length !== frame.length) draft.sceneEntities.length = frame.length;
  }),

  setArenaMap: action(
    (value: unknown): value is ClientAppState["arenaMap"] => {
      if (typeof value !== "object" || value === null) return false;
      const map = value as Partial<ClientAppState["arenaMap"]>;
      return typeof map.settingId === "string" && Number.isInteger(map.columns) && Number.isInteger(map.rows)
        && (map.columns ?? 0) > 0 && (map.rows ?? 0) > 0 && typeof map.artwork === "boolean"
        && Array.isArray(map.walls) && map.walls.length === map.rows
        && map.walls.every(row => typeof row === "string" && row.length === map.columns);
    },
    (draft, map) => { draft.arenaMap = { ...map, walls: [...map.walls] }; },
  ),

  updateMatchTime: action((val: unknown): val is string => typeof val === "string", (draft, time) => {
    draft.matchTime = time;
  }),

  setMatchEvent: action(
    (value: unknown): value is MatchEventState => {
      if (typeof value !== "object" || value === null) return false;
      const e = value as Partial<MatchEventState>;
      const validKind = e.kind === null || e.kind === "snowfall" || e.kind === "sandstorm" || e.kind === "blue_sky";
      const validPhase = e.phase === "none" || e.phase === "starting" || e.phase === "peak" || e.phase === "fading";
      return validKind && validPhase && typeof e.announce === "boolean" && typeof e.occurrence === "number" && Number.isSafeInteger(e.occurrence);
    },
    (draft, event) => {
      draft.matchEvent = { ...event };
    },
  ),

  setOutcome: action(
    (val: unknown): val is AuthoritativeOutcomeRecord | null => typeof val === "object",
    (draft, outcome) => {
      draft.outcome = outcome && { ...outcome, standings: copyStandings(outcome.standings ?? []) };
      if (outcome) {
        draft.screen = "results";
      }
    },
  ),

  openReplay: action(draft => {
    draft.chatOpen = false;
    draft.chatPreviews = [];
    draft.postMatch.replayActive = true;
    // Returning from the replay must not count everything up again.
    draft.postMatch.animateBoard = false;
  }),

  setReplayReadiness: action((value: unknown): value is ReplayReadiness => {
    if (typeof value !== "object" || value === null || !("matchId" in value) || typeof value.matchId !== "string" || !("status" in value)) return false;
    return value.status === "recording" || value.status === "preparing" || value.status === "ready" ||
      (value.status === "unavailable" && "reason" in value && typeof value.reason === "string");
  }, (draft, readiness) => {
    draft.postMatch.replayReadiness = readiness;
  }),

  closeReplay: action(draft => {
    draft.postMatch.replayActive = false;
  }),

  setKeyboardPartner: action((val: unknown): val is KeyboardPartnerView => {
    return typeof val === "object" && val !== null
      && "status" in val
      && (val.status === "off" || val.status === "connecting" || val.status === "joined"
        || val.status === "in_match" || val.status === "failed")
      && "detail" in val && typeof val.detail === "string";
  }, (draft, view) => {
    draft.keyboardPartner = { status: view.status, detail: view.detail, canVotePause: view.canVotePause === true };
  }),

  setRematchStatus: action(
    (val: unknown): val is { status: "idle" | "pending" | "failed"; error?: string | null } =>
      typeof val === "object" && val !== null && "status" in val,
    (draft, rem) => {
      draft.postMatch.rematchStatus = rem.status;
      draft.postMatch.rematchError = rem.error ?? null;
    },
  ),
}));

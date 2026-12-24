import { clearMatchMovement, createMatch, getMatchSnapshot, returnPlayer, stepMatch, STEP_INTERVAL_MS,
  type MatchInput, type MatchState, type StepMatchResult } from "../../game/match.js";
import {
  CHARACTER_IDS,
  CHARACTER_LABELS,
  DEFAULT_CHARACTER_ID,
  isCharacterId,
  type CharacterId,
  type MapId,
  type MapSize,
} from "../../shared/constants.js";
import {
  cloneMapVote,
  createMapVote,
  MAP_VOTE_DURATION_MS,
  resolveMapVoteWinner,
  type MapVoteState,
} from "../../shared/map-vote.js";
import { DEFAULT_GAME_MODE, type GameMode } from "../../shared/game-mode.js";
import { nicknameKey, validateNickname } from "../../shared/nickname.js";
import { createClockPongMessage, isClockPingMessage } from "../../shared/protocol/clock.js";
import { isCounterId, type CommonMessage } from "../../shared/protocol/common.js";
import { isInputSeq, isMoveDirection } from "../../shared/protocol/game.js";
import { readPauseRequest, type MatchPauseState } from "../../shared/protocol/pause.js";
import type { BrowserConnection, ConnectionNotification, ConnectionStatus } from "../network/connection.js";
import { isLobbyMove } from "../../shared/protocol/lobby-movement.js";
import { isLobbyControlMessage } from "../../shared/protocol/lobby-controls.js";
import { isMapVoteMessage } from "../../shared/protocol/map-vote.js";
import { isCharacterSelectMessage } from "../../shared/protocol/character.js";
import { createLocalLobby } from "./lobby.js";
import { botInputs } from "../../game/bots.js";
import { BOT_CHARACTER_ORDER, DEFAULT_BOT_DIFFICULTY, type BotDifficulty } from "../../shared/bots.js";

import { crewReply } from "./chat.js";
import { CHAT_TEXT_FEEDBACK, validateChatText } from "../../shared/chat.js";

export interface LocalOptions {
  mapId: MapId;
  mapSize: MapSize;
  characterId?: CharacterId;
  botDifficulty?: BotDifficulty;
  /** The next rematch waits in the lobby instead of going straight to the map vote. */
  stayInLobby?: boolean;
}

/** The seat of solo play. Its game is kept in this tab instead of on a server. */
export const SOLO_SEAT = "solo";
const SAVE_KEY = "bombing-bad:solo";

/** Everything needed to go on after a refresh. Times are kept as time left, because the page clock restarts. */
interface SavedGame {
  version: 1;
  roomId: string;
  playerId: string;
  nickname: string;
  options: Pick<LocalOptions, "mapId" | "mapSize" | "characterId" | "botDifficulty">;
  gameMode: GameMode | null;
  lobby: {
    roster: ReturnType<typeof buildLocalRoster>;
    positions: ReturnType<typeof createLocalLobby>["positions"]["positions"];
    countdownLeftMs: number | null;
    mapVote: MapVoteState | null;
    quickStart: boolean;
  } | null;
  match: MatchState | null;
  pauseLeftMs: number | null;
}

// crypto.randomUUID needs HTTPS or localhost. Someone on a LAN address has neither.
function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

function botNickname(characterId: CharacterId, humanNickname: string): string {
  const base = CHARACTER_LABELS[characterId];
  return nicknameKey(humanNickname) === nicknameKey(base) ? `${base} CPU` : base;
}

function buildLocalRoster(playerId: string, humanNickname: string, chosenCharacter: CharacterId) {
  const botCharacters = BOT_CHARACTER_ORDER.filter(id => id !== chosenCharacter).slice(0, 3);
  return [
    { id: playerId, nickname: humanNickname, characterId: chosenCharacter },
    ...botCharacters.map(characterId => ({
      id: newId(),
      characterId,
      nickname: botNickname(characterId, humanNickname),
    })),
  ];
}

// Keep the existing session, prediction, replay and results consumers on one protocol.
export function createLocalConnection(options: LocalOptions, storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">): BrowserConnection {
  const listeners = new Set<(event: ConnectionNotification) => void>();
  let status: ConnectionStatus = "idle";
  let frame = 0, last = 0, debt = 0, seq = 0, revision = 0, generation = 0;
  let roomId = "", playerId = "", humanNickname = "";
  let match: MatchState | undefined;
  let lobby: ReturnType<typeof createLocalLobby> | undefined;
  let lobbyPhase: "waiting" | "countdown" = "waiting";
  let countdownEndsAtMs: number | null = null;
  let mapVote: MapVoteState | undefined;
  let gameMode: GameMode | null = null;
  let botVotes: Array<{ playerId: string; mapId: MapId; atMs: number }> = [];
  let roomRevision = 0;
  let quickStart = false;
  let chatId = 0, replyTurn = 0;
  let replyTimer: ReturnType<typeof setTimeout> | undefined;
  let pause: MatchPauseState = { phase: "running" };
  const pending: MatchInput[] = [];
  const paths = new Map<string, { x: number; y: number }[]>();

  function notify(event: ConnectionNotification) {
    for (const listener of listeners) listener(event);
  }
  function message(type: string, payload: CommonMessage["payload"], fields: Record<string, unknown>) {
    notify({ kind: "message", message: { protocolVersion: 1, type, payload, ...fields } });
  }
  function reset() {
    generation++;
    cancelAnimationFrame(frame);
    clearTimeout(replyTimer);
    chatId = replyTurn = 0;
    match = undefined;
    lobby = undefined;
    lobbyPhase = "waiting";
    countdownEndsAtMs = null;
    mapVote = undefined;
    gameMode = null;
    botVotes = [];
    roomRevision = 0;
    quickStart = false;
    paths.clear();
    pending.length = 0;
    seq = revision = debt = 0;
    pause = { phase: "running" };
  }
  function postChat(sender: { id: string; nickname: string }, text: string) {
    const messageId = "chat_" + ++chatId;
    message("chat:message", { messageId, playerId: sender.id, nickname: sender.nickname, text },
      { roomId, serverTimeMs: performance.now() });
    return messageId;
  }
  function chat(requestId: string, draft: string) {
    const roster = lobby?.roster ?? Object.values(match?.players ?? {});
    const human = roster.find(p => p.id === playerId);
    if (!human) return;
    const checked = validateChatText(draft);
    if (!checked.ok) {
      message("request:result", { status: "rejected", code: checked.code, message: CHAT_TEXT_FEEDBACK[checked.code] }, { requestId });
      return;
    }
    const messageId = postChat(human, checked.text);
    message("request:result", { status: "accepted", data: { roomId, messageId } }, { requestId });
    // For a burst of messages, keep every player line but answer only the latest.
    clearTimeout(replyTimer);
    const bots = roster.filter(p => p.id !== playerId).map(({ id, nickname, characterId }) => ({ id, nickname, characterId }));
    replyTimer = setTimeout(() => {
      const scene = lobby ? { lobby: lobby.positions } : match ? { match } : undefined;
      if (!scene) return;
      const reply = crewReply(checked.text, bots, replyTurn++, scene, options.mapId);
      if (reply) postChat(reply.speaker, reply.text);
    }, 850 + (replyTurn % 3) * 180);
  }
  function save() {
    try {
      const store = storage ?? window.sessionStorage;
      if (!lobby && !match) return store.removeItem(SAVE_KEY);
      const now = performance.now();
      const { mapId, mapSize, characterId, botDifficulty } = options;
      const saved: SavedGame = {
        version: 1, roomId, playerId, nickname: humanNickname, gameMode,
        options: { mapId, mapSize, ...(characterId ? { characterId } : {}), ...(botDifficulty ? { botDifficulty } : {}) },
        lobby: lobby ? {
          roster: lobby.roster as ReturnType<typeof buildLocalRoster>, positions: lobby.positions.positions, quickStart,
          countdownLeftMs: countdownEndsAtMs === null ? null : Math.max(0, countdownEndsAtMs - now), mapVote: mapVote ?? null,
        } : null,
        match: match ?? null,
        pauseLeftMs: pause.phase === "running" ? null : Math.max(0, pause.deadlineMs - now),
      };
      store.setItem(SAVE_KEY, JSON.stringify(saved));
    } catch { /* Without storage a refresh simply ends solo play. */ }
  }
  function restore(): boolean {
    let saved: SavedGame | null;
    try { saved = JSON.parse((storage ?? window.sessionStorage).getItem(SAVE_KEY) ?? "null"); } catch { return false; }
    if (saved?.version !== 1 || (!saved.lobby && !saved.match)) return false;
    reset();
    const now = performance.now();
    ({ roomId, playerId, nickname: humanNickname, gameMode } = saved);
    Object.assign(options, saved.options);
    if (saved.match) {
      match = returnPlayer(saved.match, playerId);
      if (saved.pauseLeftMs !== null) pause = pausedFor(match, saved.pauseLeftMs);
    } else if (saved.lobby) {
      const { roster, positions, countdownLeftMs, mapVote: vote } = saved.lobby;
      lobby = createLocalLobby(roster, now, positions);
      quickStart = saved.lobby.quickStart;
      if (vote && countdownLeftMs !== null) {
        countdownEndsAtMs = now + countdownLeftMs;
        mapVote = { ...vote, endsAtMs: countdownEndsAtMs };
        lobbyPhase = "countdown";
      }
    }
    last = now;
    return true;
  }
  function pausedFor(state: MatchState, leftMs: number): MatchPauseState {
    return { phase: "paused", requesterPlayerId: playerId, requesterNickname: state.players[playerId]!.nickname,
      eligiblePlayerIds: [playerId], deadlineMs: performance.now() + leftMs, voteId: revision + 1 };
  }
  function publish(state: MatchState, transitions: StepMatchResult["transitions"] = []) {
    const snapshot = getMatchSnapshot(state);
    const { matchId, tick, matchTimeMs, outcome } = state;
    const start = seq === 0;
    if (!start) for (const p of Object.values(snapshot.players)) {
      p.path = paths.get(p.id) ?? [{ x: p.x, y: p.y }];
    }
    paths.clear();
    message(start ? "game:start" : outcome ? "game:end" : "game:update", {
      ...(start ? { rulesVersion: "draft-1", gameMode: state.gameMode, map: { ...state.map, blocks: snapshot.blocks }, ...(outcome ? { over: true } : {}) } : {}),
      state: snapshot, transitions, pause, pauseRevision: revision,
    }, { roomId, matchId, tick, matchTimeMs, seq: ++seq, serverTimeMs: performance.now() });
  }
  function publishLobby() {
    if (!lobby) return;
    message("room:update", {
      players: lobby.roster.map(member => ({ ...member })),
      hostPlayerId: playerId,
      lobby: lobby.positions,
      phase: lobbyPhase,
      countdownEndsAtMs,
      ...(mapVote ? { mapVote: cloneMapVote(mapVote) } : {}),
      mapId: options.mapId,
      mapSize: options.mapSize,
      gameMode,
      botDifficulty: options.botDifficulty ?? DEFAULT_BOT_DIFFICULTY,
    }, { roomId, revision: ++roomRevision, serverTimeMs: performance.now() });
  }
  function beginMapVote() {
    if (!lobby || lobbyPhase === "countdown") return;
    const now = performance.now();
    const seeds = crypto.getRandomValues(new Uint32Array(4));
    countdownEndsAtMs = now + MAP_VOTE_DURATION_MS;
    mapVote = createMapVote(seeds[0]!, countdownEndsAtMs);
    lobbyPhase = "countdown";
    gameMode ??= DEFAULT_GAME_MODE;
    const bots = lobby.roster.filter(member => member.id !== playerId);
    botVotes = bots.map((bot, index) => {
      const roll = seeds[(index + 1) % seeds.length]!;
      const chosen = mapVote!.candidates[roll % mapVote!.candidates.length]!;
      const delayMs = 1400 + index * 1450 + (roll % 700);
      return { playerId: bot.id, mapId: chosen, atMs: now + delayMs };
    });
    publishLobby();
  }
  function startMatch() {
    if (!lobby) return;
    if (mapVote) {
      options.mapId = resolveMapVoteWinner(mapVote, options.mapId);
      mapVote = undefined;
    }
    lobbyPhase = "waiting";
    countdownEndsAtMs = null;
    botVotes = [];
    const seeds = crypto.getRandomValues(new Uint32Array(2));
    match = createMatch({ matchId: "match_" + newId(), roster: lobby.roster.map(member => ({ ...member, bot: member.id !== playerId })), mapId: options.mapId, mapSize: options.mapSize,
      gameMode: gameMode ?? DEFAULT_GAME_MODE, seeds: { map: seeds[0]!, drops: seeds[1]! } });
    lobby = undefined;
    publish(match);
    last = performance.now();
  }
  function selectCharacter(requestId: string | undefined, nextCharacter: CharacterId) {
    if (!lobby) {
      if (requestId) message("request:result", { status: "rejected", code: "INVALID_REQUEST", message: "Characters are locked once the match starts." }, { requestId });
      return;
    }
    const human = lobby.roster.find(member => member.id === playerId);
    if (!human) return;
    const previous = human.characterId as CharacterId;
    if (previous !== nextCharacter) {
      const occupant = lobby.roster.find(member => member.id !== playerId && member.characterId === nextCharacter);
      human.characterId = nextCharacter;
      if (occupant) {
        const used = new Set(lobby.roster.map(member => member.characterId));
        const replacement = (!used.has(previous) ? previous : CHARACTER_IDS.find(id => !used.has(id))) ?? previous;
        occupant.characterId = replacement;
        occupant.nickname = botNickname(replacement, humanNickname);
      }
      options.characterId = nextCharacter;
    }
    if (requestId) message("request:result", { status: "accepted", data: { characterId: nextCharacter } }, { requestId });
    publishLobby();
  }
  function advance(now: number) {
    if (lobby) {
      let dirty = false;
      if (lobbyPhase === "countdown" && mapVote && countdownEndsAtMs !== null) {
        if (botVotes.length > 0) {
          const remaining: typeof botVotes = [];
          for (const entry of botVotes) {
            if (entry.atMs <= now) {
              mapVote.votes[entry.playerId] = entry.mapId;
              dirty = true;
            } else {
              remaining.push(entry);
            }
          }
          botVotes = remaining;
        }
        if (now >= countdownEndsAtMs) {
          startMatch();
          frame = requestAnimationFrame(advance);
          return;
        }
      }
      frame = requestAnimationFrame(advance);
      if (lobby.advance(now) || dirty) publishLobby();
      return;
    }
    if (!match || match.outcome) return;
    frame = requestAnimationFrame(advance);
    // Bound catch-up after a slow frame or a background tab.
    debt += Math.min(100, Math.max(0, now - last));
    last = now;
    if (pause.phase !== "running") {
      debt = 0;
      if (now >= pause.deadlineMs) {
        pause = { phase: "running" };
        revision++;
        publish(match);
      }
      return;
    }
    while (debt >= STEP_INTERVAL_MS && match && !match.outcome) {
      debt -= STEP_INTERVAL_MS;
      const inputs = pending.splice(0);
      for (const player of Object.values(match.players)) {
        if (player.id !== playerId) inputs.push(...botInputs(match, player, options.botDifficulty));
      }
      const result = stepMatch(match, { tick: match.tick + 1, inputs });
      match = result.state;
      for (const p of Object.values(match.players)) {
        const path = paths.get(p.id) ?? [];
        path.push(...(p.path ?? [{ x: p.x, y: p.y }]));
        paths.set(p.id, path);
      }
      for (const reply of result.inputResults) {
        if (reply.kind !== "move" && reply.playerId === playerId) {
          message("request:result", reply, { requestId: reply.requestId });
        }
      }
      // Publish every 60 Hz simulation step in local mode (zero network overhead)
      // so both local prediction and bots glide smoothly without 50ms stepping.
      publish(match, result.transitions);
    }
  }
  function handle(msg: CommonMessage) {
    const { type, payload, requestId } = msg;
    if (isClockPingMessage(msg)) {
      notify({ kind: "message", message: createClockPongMessage(msg.requestId, performance.now(), performance.now()) });
    } else if (type === "player:resume") {
      if (!restore()) {
        message("request:result", { status: "rejected", code: "SEAT_GONE", message: "That game is over." }, { requestId });
        return;
      }
      message("request:result", { status: "accepted", data: { playerId, roomId, nickname: humanNickname, seatToken: SOLO_SEAT,
        phase: match ? match.outcome ? "results" : "playing" : lobbyPhase } }, { requestId });
      if (match) publish(match);
      if (match?.outcome) publish(match);
      publishLobby();
      frame = requestAnimationFrame(advance);
    } else if (type === "player:join") {
      const name = validateNickname(String(payload.nickname ?? ""));
      if (!name.ok) {
        message("request:result", { status: "rejected", message: name.message }, { requestId });
        return;
      }
      const previousMode = gameMode;
      reset();
      roomId = "room_" + newId();
      playerId = newId();
      humanNickname = name.nickname;
      const chosen: CharacterId = isCharacterId(payload.characterId)
        ? payload.characterId
        : (options.characterId ?? DEFAULT_CHARACTER_ID);
      options.characterId = chosen;
      const roster = buildLocalRoster(playerId, name.nickname, chosen);
      lobby = createLocalLobby(roster, performance.now());
      // A rematch keeps the mode it was played in and goes straight on.
      if (payload.mode === "rematch") gameMode = previousMode;
      message("request:result", { status: "accepted", data: { playerId, roomId, nickname: name.nickname, characterId: chosen, seatToken: SOLO_SEAT } }, { requestId });
      publishLobby();
      const wait = payload.mode === "create_lobby" || options.stayInLobby === true;
      options.stayInLobby = false;
      if (!wait && gameMode !== null) beginMapVote();
      quickStart = !wait && gameMode === null;
      frame = requestAnimationFrame(advance);
    } else if (type === "chat:send" && msg.roomId === roomId && isCounterId(requestId, "req") && typeof payload.text === "string") {
      chat(requestId, payload.text);
    } else if (lobby && msg.roomId === roomId && type === "local:start") {
      beginMapVote();
    } else if (lobby && msg.roomId === roomId && isMapVoteMessage(msg)) {
      if (lobbyPhase !== "countdown" || !mapVote || !mapVote.candidates.includes(msg.payload.mapId)) {
        message("request:result", { status: "rejected", code: "INVALID_REQUEST", message: "Choose one of the three maps up for vote." }, { requestId });
        return;
      }
      mapVote.votes[playerId] = msg.payload.mapId;
      message("request:result", { status: "accepted", data: {} }, { requestId });
      publishLobby();
    } else if (lobby && msg.roomId === roomId && isCharacterSelectMessage(msg)) {
      selectCharacter(msg.requestId, msg.payload.characterId);
    } else if (lobby && msg.roomId === roomId && isLobbyMove(msg)) {
      lobby.move(msg.payload, performance.now());
    } else if (lobby && msg.roomId === roomId && isLobbyControlMessage(msg)) {
      if (msg.type === "room:set-map-size") options.mapSize = msg.payload.mapSize;
      if (msg.type === "room:set-bot-difficulty") options.botDifficulty = msg.payload.botDifficulty;
      if (msg.type === "room:set-mode" && lobbyPhase === "waiting") gameMode = msg.payload.gameMode;
      publishLobby();
      // Quick Play only waited for this answer.
      if (quickStart && gameMode !== null) { quickStart = false; beginMapVote(); }
    } else if (type === "player:leave") reset();
    else if (match && !match.outcome && match.matchId === msg.matchId) {
      const command = readPauseRequest(msg);
      if (command && command.roomId === roomId) {
        if (command.type === "game:pause-request" && pause.phase === "running") {
          pause = pausedFor(match, 60_000);
          match = clearMatchMovement(match, new Map());
          pending.length = 0;
        } else if (command.type === "game:resume-request" && pause.phase === "paused") {
          pause = { phase: "running" };
          last = performance.now();
        } else return;
        revision++;
        message("request:result", { status: "accepted", data: {} }, { requestId });
        publish(match);
      } else if (pause.phase === "running") {
        const { direction, inputSeq } = payload;
        if (type === "player:move" && isMoveDirection(direction) && isInputSeq(inputSeq)) {
          pending.push({ kind: "move", playerId, direction, inputSeq });
        } else if ((type === "player:bomb" || type === "player:ability") && typeof requestId === "string") {
          pending.push({ kind: type === "player:bomb" ? "bomb" : "ability", playerId, requestId });
        }
      }
    }
  }
  if (typeof window !== "undefined") window.addEventListener?.("pagehide", save);
  return {
    connect() {
      if (status === "disposed" || status === "open") return;
      status = "open";
      notify({ kind: "status", status });
    },
    disconnect() {
      if (status === "disposed") return;
      reset();
      status = "closed";
      notify({ kind: "status", status });
    },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    getStatus: () => status,
    send(msg) {
      if (status !== "open") return { ok: false, kind: "closed" };
      const token = generation;
      queueMicrotask(() => { if (token === generation) handle(msg); });
      return { ok: true };
    },
    dispose() {
      if (typeof window !== "undefined") window.removeEventListener?.("pagehide", save);
      reset(); status = "disposed"; listeners.clear();
    },
  };
}

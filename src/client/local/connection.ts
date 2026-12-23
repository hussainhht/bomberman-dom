import { clearMatchMovement, createMatch, getMatchSnapshot, stepMatch, STEP_INTERVAL_MS,
  type MatchInput, type MatchState, type StepMatchResult } from "../../game/match.js";
import type { MapId, MapSize } from "../../shared/constants.js";
import { nicknameKey, validateNickname } from "../../shared/nickname.js";
import { createClockPongMessage, isClockPingMessage } from "../../shared/protocol/clock.js";
import { isCounterId, type CommonMessage } from "../../shared/protocol/common.js";
import { isInputSeq, isMoveDirection } from "../../shared/protocol/game.js";
import { readPauseRequest, type MatchPauseState } from "../../shared/protocol/pause.js";
import type { BrowserConnection, ConnectionNotification, ConnectionStatus } from "../network/connection.js";
import { isLobbyMove } from "../../shared/protocol/lobby-movement.js";
import { isLobbyControlMessage } from "../../shared/protocol/lobby-controls.js";
import { createLocalLobby } from "./lobby.js";
import { botInputs } from "./bots.js";
import { crewReply } from "./chat.js";
import { CHAT_TEXT_FEEDBACK, validateChatText } from "../../shared/chat.js";

export interface LocalOptions { mapId: MapId; mapSize: MapSize }

// Keep the existing session, prediction, replay and results consumers on one protocol.
export function createLocalConnection(options: LocalOptions): BrowserConnection {
  const listeners = new Set<(event: ConnectionNotification) => void>();
  let status: ConnectionStatus = "idle";
  let frame = 0, last = 0, debt = 0, seq = 0, revision = 0, generation = 0;
  let roomId = "", playerId = "";
  let match: MatchState | undefined;
  let lobby: ReturnType<typeof createLocalLobby> | undefined;
  let roomRevision = 0;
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
    roomRevision = 0;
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
  function publish(state: MatchState, transitions: StepMatchResult["transitions"] = []) {
    const snapshot = getMatchSnapshot(state);
    const { matchId, tick, matchTimeMs, outcome } = state;
    const start = seq === 0;
    if (!start) for (const p of Object.values(snapshot.players)) {
      p.path = paths.get(p.id) ?? [{ x: p.x, y: p.y }];
    }
    paths.clear();
    message(start ? "game:start" : outcome ? "game:end" : "game:update", {
      ...(start ? { rulesVersion: "draft-1", map: { ...state.map, blocks: snapshot.blocks } } : {}),
      state: snapshot, transitions, pause, pauseRevision: revision,
    }, { roomId, matchId, tick, matchTimeMs, seq: ++seq, serverTimeMs: performance.now() });
  }
  function publishLobby() {
    if (!lobby) return;
    message("room:update", { players: lobby.roster, hostPlayerId: playerId, lobby: lobby.positions,
      phase: "waiting", ...options }, { roomId, revision: ++roomRevision, serverTimeMs: performance.now() });
  }
  function startMatch() {
    if (!lobby) return;
    const seeds = crypto.getRandomValues(new Uint32Array(2));
    match = createMatch({ matchId: "match_" + crypto.randomUUID(), roster: lobby.roster, ...options,
      seeds: { map: seeds[0]!, drops: seeds[1]! } });
    lobby = undefined;
    publish(match);
    last = performance.now();
  }
  function advance(now: number) {
    if (lobby) {
      frame = requestAnimationFrame(advance);
      if (lobby.advance(now)) publishLobby();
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
        if (player.id !== playerId) inputs.push(...botInputs(match, player));
      }
      const result = stepMatch(match, { tick: match.tick + 1, inputs });
      match = result.state;
      for (const p of Object.values(match.players)) {
        const path = paths.get(p.id) ?? [];
        path.push(...(p.path ?? [{ x: p.x, y: p.y }]));
        paths.set(p.id, path);
      }
      for (const reply of result.inputResults) {
        if (reply.kind === "bomb" && reply.playerId === playerId) {
          message("request:result", reply, { requestId: reply.requestId });
        }
      }
      if (match.tick % 3 === 0 || result.important || result.transitions.length || match.outcome) publish(match, result.transitions);
    }
  }
  function handle(msg: CommonMessage) {
    const { type, payload, requestId } = msg;
    if (isClockPingMessage(msg)) {
      notify({ kind: "message", message: createClockPongMessage(msg.requestId, performance.now(), performance.now()) });
    } else if (type === "player:join") {
      const name = validateNickname(String(payload.nickname ?? ""));
      if (!name.ok) {
        message("request:result", { status: "rejected", message: name.message }, { requestId });
        return;
      }
      reset();
      roomId = "room_" + crypto.randomUUID();
      playerId = crypto.randomUUID();
      const roster = [{ id: playerId, nickname: name.nickname, characterId: "walter_white" },
        ...([["Jesse", "jesse_s1"], ["Hank", "hank"], ["Gus", "gus_fring"]] as const).map(([nick, characterId]) => ({
          id: crypto.randomUUID(), characterId, nickname: nicknameKey(name.nickname) === nicknameKey(nick) ? nick + " CPU" : nick,
        }))];
      lobby = createLocalLobby(roster, performance.now());
      message("request:result", { status: "accepted", data: { playerId, roomId, nickname: name.nickname } }, { requestId });
      publishLobby();
      if (payload.mode !== "create_lobby") startMatch();
      frame = requestAnimationFrame(advance);
    } else if (type === "chat:send" && msg.roomId === roomId && isCounterId(requestId, "req") && typeof payload.text === "string") {
      chat(requestId, payload.text);
    } else if (lobby && msg.roomId === roomId && type === "local:start") {
      startMatch();
    } else if (lobby && msg.roomId === roomId && isLobbyMove(msg)) {
      lobby.move(msg.payload, performance.now());
    } else if (lobby && msg.roomId === roomId && isLobbyControlMessage(msg)) {
      if (msg.type === "room:set-map") options.mapId = msg.payload.mapId;
      if (msg.type === "room:set-map-size") options.mapSize = msg.payload.mapSize;
      publishLobby();
    } else if (type === "player:leave") reset();
    else if (match && !match.outcome && match.matchId === msg.matchId) {
      const command = readPauseRequest(msg);
      if (command && command.roomId === roomId) {
        if (command.type === "game:pause-request" && pause.phase === "running") {
          pause = { phase: "paused", requesterPlayerId: playerId, requesterNickname: match.players[playerId]!.nickname,
            eligiblePlayerIds: [playerId], deadlineMs: performance.now() + 60000, voteId: revision + 1 };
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
        } else if (type === "player:bomb" && typeof requestId === "string") {
          pending.push({ kind: "bomb", playerId, requestId });
        }
      }
    }
  }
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
    dispose() { reset(); status = "disposed"; listeners.clear(); },
  };
}

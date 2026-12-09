import { PROTOCOL_VERSION, type CommonMessage } from "../../shared/protocol/common.js";
import { readPauseStateMessage, type MatchPauseState } from "../../shared/protocol/pause.js";
import type { IntentionDestinationOptions } from "../input/boundary.js";
import { remainingSeconds } from "../countdown.js";
import { initialPauseMenu, type PauseMenuState } from "../screens/arena-menu-state.js";

type PauseIdentity = { roomId: string; matchId: string; playerId: string };
export type PauseCommand = "game:pause-request" | "game:pause-vote" | "game:resume-request";

const notices = {
  declined: "The crew declined the pause request.",
  expired: "The pause request expired.",
  roster_changed: "The pause request ended because the active crew changed.",
  resumed: null,
};

export function createPauseClient(
  connection: IntentionDestinationOptions["connection"],
  requests: IntentionDestinationOptions["requestAllocator"],
) {
  let state: MatchPauseState = { phase: "running" };
  let revision = -1;
  let matchTimeMs = 0;
  let anchor = { serverMs: 0, browserMs: 0 };
  let pending: { requestId: string; sentAt: number } | null = null;
  let notice: { text: string; expiresAt: number } | null = null;
  const sentIds = new Set<string>();

  function setNotice(text: string | null, now: number): void {
    notice = text ? { text, expiresAt: now + 6500 } : null;
  }

  function accept(message: CommonMessage, identity: PauseIdentity, now: number): boolean {
    if (message.roomId !== identity.roomId || message.matchId !== identity.matchId) return false;
    const fromSnapshot = message.type === "game:start" || message.type === "game:update";
    if (!fromSnapshot && message.type !== "game:pause-state") return false;
    const incomingRevision = fromSnapshot ? message.payload.pauseRevision : message.revision;
    if (typeof incomingRevision !== "number" || incomingRevision <= revision) return false;
    const publication = readPauseStateMessage(fromSnapshot
      ? { ...message, type: "game:pause-state", revision: incomingRevision } : message);
    if (!publication) return false;
    revision = publication.revision;
    matchTimeMs = publication.matchTimeMs;
    anchor = { serverMs: publication.serverTimeMs, browserMs: now };
    state = publication.payload.pause;
    setNotice(state.phase === "running" && state.reason ? notices[state.reason] : null, now);
    return true;
  }

  function seconds(serverNow: number | null, now: number): number {
    return state.phase === "running" ? 0 :
      remainingSeconds(state.deadlineMs, serverNow ?? anchor.serverMs + now - anchor.browserMs);
  }

  return {
    accept,
    seconds,
    isFrozen: () => state.phase === "paused" || state.phase === "resuming",
    frozenMatchTime: () => matchTimeMs,
    hasDeadline: () => state.phase !== "running",
    needsRefresh: (now: number) => Boolean((pending && now - pending.sentAt >= 5000) || (notice && notice.expiresAt <= now)),
    reset() {
      state = { phase: "running" };
      revision = -1;
      pending = null;
      notice = null;
    },
    project(identity: PauseIdentity, active: boolean, serverNow: number | null, now: number): PauseMenuState {
      if (pending && now - pending.sentAt >= 5000) {
        pending = null;
        setNotice("Pause command timed out. Try again.", now);
      }
      if (notice && notice.expiresAt <= now) notice = null;
      const view = initialPauseMenu();
      view.notice = notice?.text ?? null;
      if (state.phase === "running") {
        view.canRequest = active && pending === null;
      } else {
        const eligible = active && state.eligiblePlayerIds.includes(identity.playerId);
        view.phase = state.phase === "resuming" ? "countdown" : state.phase;
        view.seconds = seconds(serverNow, now);
        view.requesterName = state.requesterNickname;
        view.eligible = state.eligiblePlayerIds.length;
        if (state.phase === "voting") {
          view.accepted = state.acceptedPlayerIds.length;
          view.canVote = eligible && !state.acceptedPlayerIds.includes(identity.playerId) && pending === null && view.seconds > 0;
        }
        view.canResume = eligible && state.phase === "paused" && pending === null;
      }
      return view;
    },
    send(type: PauseCommand, identity: PauseIdentity, now: number, acceptVote?: boolean): void {
      if (pending) return;
      const payload = type === "game:pause-request" ? {} : state.phase === "running" ? null :
        type === "game:pause-vote" ? { voteId: state.voteId, accept: acceptVote } : { voteId: state.voteId };
      if (!payload) return;
      const requestId = requests.next();
      const result = connection.send({
        protocolVersion: PROTOCOL_VERSION, type, requestId, roomId: identity.roomId, matchId: identity.matchId, payload,
      });
      if (!result.ok) {
        setNotice("Pause command could not be sent. Try again when connected.", now);
        return;
      }
      pending = { requestId, sentAt: now };
      sentIds.add(requestId);
      if (sentIds.size > 16) sentIds.delete(sentIds.values().next().value!);
    },
    handleReply(message: CommonMessage, now: number): boolean {
      if (typeof message.requestId !== "string" || !sentIds.has(message.requestId)) return false;
      if (pending?.requestId !== message.requestId) return true;
      pending = null;
      const { status, message: feedback } = message.payload;
      if (message.type === "system:error" || status === "rejected") {
        setNotice(typeof feedback === "string" ? feedback : "The server rejected the pause command.", now);
      }
      return true;
    },
  };
}

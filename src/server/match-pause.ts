import type { MatchPauseState, PauseRequest } from "../shared/protocol/pause.js";
import { rejection, type RequestResult } from "./realtime/replies.js";

export const PAUSE_DEFAULTS = {
  pauseVoteDurationMs: 15_000, pauseRequestCooldownMs: 30_000, maxPauseDurationMs: 60_000, resumeCountdownMs: 3_000,
};
export type PauseTiming = typeof PAUSE_DEFAULTS;

type Voter = { id: string; nickname: string };
type Vote = Extract<MatchPauseState, { phase: "voting" }>;
type Frozen = Extract<MatchPauseState, { phase: "paused" | "resuming" }>;

const isFrozen = (state: MatchPauseState): state is Frozen => state.phase === "paused" || state.phase === "resuming";

/** Votes, the pause itself and the countdown back, for one match. */
export class MatchPause {
  state: MatchPauseState = { phase: "running" };
  revision = 0;
  private nextVoteId = 1;
  private readonly requestedAtMs = new Map<string, number>();

  constructor(private readonly timing: PauseTiming, private readonly match: {
    /** Connected people who are still alive in it. */
    voters(): Voter[];
    /** Whether anyone alive has a seat, connected or not. */
    mayReturn(): boolean;
    /** Tell the room about `state`, and have the scheduler wake up at the new `deadlineMs`. */
    publish(now: number): void;
    /** Before the pause is announced: nothing pressed earlier may act any more. */
    stopInputs(): void;
    /** After it is announced: the exact position in which everything stands still. */
    publishFrozen(): void;
    /** Match time goes on from here, without the paused time. */
    restartClock(now: number): void;
  }) {}

  get frozen(): boolean { return isFrozen(this.state); }

  /** When this state ends by itself. */
  get deadlineMs(): number { return this.state.phase === "running" ? Infinity : this.state.deadlineMs; }

  apply(playerId: string | null, request: PauseRequest, now: number): RequestResult {
    this.advance(now);
    this.checkVoters(now);
    const voters = this.match.voters();
    const player = voters.find(({ id }) => id === playerId);
    if (!player) return rejection("PLAYER_NOT_ACTIVE", "Only active players can use pause controls.");
    const state = this.state;
    if (request.type === "game:pause-request") {
      if (state.phase !== "running") return rejection("PAUSE_IN_PROGRESS", "A pause request or pause is already in progress.");
      const previous = this.requestedAtMs.get(player.id);
      const remaining = previous === undefined ? 0 : previous + this.timing.pauseRequestCooldownMs - now;
      if (remaining > 0) return rejection("PAUSE_COOLDOWN", `Wait ${Math.ceil(remaining / 1000)}s before requesting another pause.`);
      this.requestedAtMs.set(player.id, now);
      const voteId = this.nextVoteId++;
      this.count({
        phase: "voting", voteId, requesterPlayerId: player.id, requesterNickname: player.nickname,
        eligiblePlayerIds: voters.map(({ id }) => id), acceptedPlayerIds: [player.id],
        deadlineMs: now + this.timing.pauseVoteDurationMs,
      }, now);
      return { status: "accepted", data: { voteId } };
    }
    if (request.type === "game:pause-vote") {
      if (state.phase !== "voting" || state.voteId !== request.payload.voteId) {
        return rejection("PAUSE_VOTE_INACTIVE", "This pause vote is no longer active.");
      }
      if (state.acceptedPlayerIds.includes(player.id)) return rejection("PAUSE_ALREADY_VOTED", "You have already voted.");
      if (request.payload.accept) this.count({ ...state, acceptedPlayerIds: [...state.acceptedPlayerIds, player.id] }, now);
      else this.set({ phase: "running", reason: "declined" }, now);
    } else {
      if (state.phase !== "paused" || state.voteId !== request.payload.voteId) {
        return rejection("PAUSE_NOT_ACTIVE", "This pause is no longer available to resume.");
      }
      this.set({ ...state, phase: "resuming", deadlineMs: now + this.timing.resumeCountdownMs }, now);
    }
    return { status: "accepted", data: { voteId: state.voteId } };
  }

  /** Ends whatever has run out of time. */
  advance(now: number): void {
    const state = this.state;
    if (now < this.deadlineMs) return;
    if (state.phase === "voting") this.set({ phase: "running", reason: "expired" }, now);
    else if (state.phase === "paused") {
      this.set({ ...state, phase: "resuming", deadlineMs: now + this.timing.resumeCountdownMs }, now);
    } else if (state.phase === "resuming") {
      this.match.restartClock(now);
      this.set({ phase: "running", reason: "resumed" }, now);
    }
  }

  /** Someone left, dropped out or came back: votes restart, and a pause goes on for whoever is here. */
  rosterChanged(now: number): void {
    if (!isFrozen(this.state)) return this.checkVoters(now);
    const eligiblePlayerIds = this.match.voters().map(({ id }) => id);
    if (eligiblePlayerIds.length) this.set({ ...this.state, eligiblePlayerIds }, now);
    // The last one who could resume may only have lost the connection. If they left, those who watch need not wait.
    else if (!this.match.mayReturn()) {
      this.match.restartClock(now);
      this.set({ phase: "running", reason: "roster_changed" }, now);
    }
  }

  /** A vote is void once other people would have to agree. */
  checkVoters(now: number): void {
    const state = this.state;
    if (state.phase !== "voting") return;
    const voters = this.match.voters();
    if (voters.length !== state.eligiblePlayerIds.length || voters.some(({ id }) => !state.eligiblePlayerIds.includes(id))) {
      this.set({ phase: "running", reason: "roster_changed" }, now);
    }
  }

  private count(vote: Vote, now: number): void {
    if (vote.acceptedPlayerIds.length < vote.eligiblePlayerIds.length) return this.set(vote, now);
    const { voteId, requesterPlayerId, requesterNickname, eligiblePlayerIds } = vote;
    this.match.stopInputs();
    this.set({
      phase: "paused", voteId, requesterPlayerId, requesterNickname, eligiblePlayerIds,
      deadlineMs: now + this.timing.maxPauseDurationMs,
    }, now);
    this.match.publishFrozen();
  }

  private set(state: MatchPauseState, now: number): void {
    this.state = state;
    this.revision++;
    this.match.publish(now);
  }
}

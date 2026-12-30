import type { WebSocket } from "ws";
import type { MatchInput } from "../game/match.js";
import { movementExpiryServerTimeMs } from "../game/movementSnapshot.js";
import type { MoveDirection } from "../shared/protocol/game.js";

type PendingRequest = { playerId: string; socket: WebSocket; requestId: string };

const MAX_PENDING_INPUTS_PER_PLAYER = 32;

const requestKey = (playerId: string, requestId: string) => `${playerId}:${requestId}`;

/** What people pressed and no step has used yet, in order of receipt, for one match. */
export class MatchInputs {
  queuedInputs: { input: MatchInput; receivedAtMs: number }[] = [];
  readonly pendingInputCounts = new Map<string, number>();
  /** Bombs and abilities whose private answer comes from the step that uses them. */
  readonly pendingRequests = new Map<string, PendingRequest>();
  /** The newest movement number accepted from each player. */
  readonly admittedMovementSeq = new Map<string, number>();

  move(playerId: string, direction: MoveDirection, inputSeq: number, receivedAtMs: number): void {
    if (inputSeq <= (this.admittedMovementSeq.get(playerId) ?? 0)) return;
    const expiresAtServerTimeMs = movementExpiryServerTimeMs(receivedAtMs);
    if (this.queue({ kind: "move", playerId, direction, inputSeq, expiresAtServerTimeMs }, receivedAtMs)) {
      this.admittedMovementSeq.set(playerId, inputSeq);
    }
  }

  /** False when this player has too much waiting. A repeat of a waiting request changes nothing. */
  press(kind: "bomb" | "ability", request: PendingRequest, receivedAtMs: number): boolean {
    const { playerId, requestId } = request;
    const key = requestKey(playerId, requestId);
    if (this.pendingRequests.has(key)) return true;
    if (!this.queue({ kind, playerId, requestId }, receivedAtMs)) return false;
    this.pendingRequests.set(key, request);
    return true;
  }

  private queue(input: MatchInput, receivedAtMs: number): boolean {
    const pending = this.pendingInputCounts.get(input.playerId) ?? 0;
    if (pending >= MAX_PENDING_INPUTS_PER_PLAYER) return false;
    this.pendingInputCounts.set(input.playerId, pending + 1);
    this.queuedInputs.push({ input, receivedAtMs });
    return true;
  }

  /** Removes everything received by the start of a step. */
  take(startMs: number): MatchInput[] {
    let dueCount = 0;
    while (dueCount < this.queuedInputs.length && this.queuedInputs[dueCount]!.receivedAtMs <= startMs) dueCount++;
    return this.queuedInputs.splice(0, dueCount).map(({ input }) => {
      const pending = this.pendingInputCounts.get(input.playerId)!;
      if (pending === 1) this.pendingInputCounts.delete(input.playerId);
      else this.pendingInputCounts.set(input.playerId, pending - 1);
      return input;
    });
  }

  /** Who is waiting for this answer, or nobody (bots, and people who left). */
  answer(playerId: string, requestId: string): PendingRequest | undefined {
    const key = requestKey(playerId, requestId);
    const pending = this.pendingRequests.get(key);
    this.pendingRequests.delete(key);
    return pending;
  }

  /** Nothing a closed connection sent may still act. */
  forget(playerId: string): void {
    this.queuedInputs = this.queuedInputs.filter(entry => entry.input.playerId !== playerId);
    this.pendingInputCounts.delete(playerId);
    this.admittedMovementSeq.delete(playerId);
    for (const [key, pending] of this.pendingRequests) if (pending.playerId === playerId) this.pendingRequests.delete(key);
  }

  /** Drops the queue and returns the requests that will never get a step. */
  clear(): PendingRequest[] {
    const unanswered = [...this.pendingRequests.values()];
    this.queuedInputs.length = 0;
    this.pendingInputCounts.clear();
    this.pendingRequests.clear();
    return unanswered;
  }
}

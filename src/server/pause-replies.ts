import type { PauseRequest } from "../shared/protocol/pause.js";
import { rejection, type RequestResult } from "./realtime/replies.js";

// Approved completed-result retention (CONVENTIONS.md).
const LIMIT = 256;
const LIFETIME_MS = 30_000;

/** One connection's pause controls. A repeated request gets its first answer again and acts only once. */
export class PauseReplies {
  private newest = 0;
  private readonly completed = new Map<string, { meaning: string; atMs: number; result: RequestResult }>();

  answer(request: PauseRequest, now: number, apply: () => RequestResult): RequestResult {
    const { requestId } = request;
    const meaning = JSON.stringify(request);
    const counter = Number(requestId.slice(4));
    for (const [id, record] of this.completed) {
      if (now - record.atMs < LIFETIME_MS) break;
      this.completed.delete(id);
    }
    if (counter <= this.newest) {
      const record = this.completed.get(requestId);
      return record?.meaning === meaning ? record.result
        : rejection("STALE_REQUEST", "This pause request was already used or has expired.");
    }
    this.newest = counter;
    const result = apply();
    this.completed.set(requestId, { meaning, atMs: now, result });
    if (this.completed.size > LIMIT) this.completed.delete(this.completed.keys().next().value!);
    return result;
  }
}

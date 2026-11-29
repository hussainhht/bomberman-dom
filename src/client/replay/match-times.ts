import type { Recording } from "Rel3c";

/** Build a playback timeline from already validated roots in recorded order. */
export function readMatchTimes(recording: Recording): readonly number[] | null {
  const times: number[] = [];
  for (const { root } of recording.records) {
    const payload = root.kind === "dispatch" ? root.packet.args[0] : undefined;
    if (typeof payload !== "object" || payload === null || !("matchTimeMs" in payload)
      || typeof payload.matchTimeMs !== "number" || !Number.isFinite(payload.matchTimeMs)) return null;
    times.push(payload.matchTimeMs);
  }
  return Object.freeze(times);
}

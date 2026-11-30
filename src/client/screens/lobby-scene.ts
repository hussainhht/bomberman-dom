import type { Room } from "../../shared/types.js";

export function departurePresentation(room: Pick<Room, "phase" | "deadlineMs">, serverNowMs: number | null) {
  if (room.phase !== "countdown" || room.deadlineMs === null || serverNowMs === null)
    return { stage: "gathering" as const, boarding: 0, vehicle: 0 };
  const elapsed = serverNowMs - (room.deadlineMs - 3000);
  return {
    stage: elapsed < 0 ? "gathering" as const : elapsed < 2000 ? "boarding" as const : "departing" as const,
    boarding: Math.max(0, Math.min(1, elapsed / 2000)),
    vehicle: Math.max(0, Math.min(1, (elapsed - 2000) / 1000)),
  };
}

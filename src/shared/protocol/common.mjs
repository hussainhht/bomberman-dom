// Approved common formats only. A successful preflight is NOT event validation.
export const PROTOCOL_VERSION = 1;

const uuidV4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}(?![\s\S])/;
const counterPrefixes = new Set(["req", "chat", "bomb", "flame", "pickup"]);

export function isPlayerId(value) {
  return typeof value === "string" && uuidV4.test(value);
}

export function isRoomId(value) {
  return (
    typeof value === "string" &&
    value.startsWith("room_") &&
    isPlayerId(value.slice(5))
  );
}

export function isMatchId(value) {
  return (
    typeof value === "string" &&
    value.startsWith("match_") &&
    isPlayerId(value.slice(6))
  );
}

export function isCounterId(value, prefix) {
  if (!counterPrefixes.has(prefix) || typeof value !== "string") return false;
  if (!value.startsWith(`${prefix}_`)) return false;
  const suffix = value.slice(prefix.length + 1);
  if (!/^[1-9][0-9]*(?![\s\S])/.test(suffix)) return false;
  // The safe-integer bound was approved for request/chat suffixes specifically.
  // Entity allocation limits remain separate; here only their syntax is checked.
  return (
    !["req", "chat"].includes(prefix) || Number.isSafeInteger(Number(suffix))
  );
}

export function isMilliseconds(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function isSequence(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function object(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// JSON.parse can produce Infinity from an overflowing JSON numeric literal.
function finiteNumbers(value) {
  const pending = [value];
  while (pending.length) {
    const current = pending.pop();
    if (typeof current === "number" && !Number.isFinite(current)) return false;
    if (current !== null && typeof current === "object") {
      for (const child of Object.values(current)) pending.push(child);
    }
  }
  return true;
}

// Result codes are local helper outcomes, not approved WebSocket error events.
export function parseCommonMessage(text) {
  if (typeof text !== "string") return { ok: false, kind: "invalid_message" };
  let message;
  try {
    message = JSON.parse(text);
  } catch {
    return { ok: false, kind: "invalid_message" };
  }
  if (
    !object(message) ||
    !finiteNumbers(message) ||
    !Number.isInteger(message.protocolVersion)
  ) {
    return { ok: false, kind: "invalid_message" };
  }
  if (message.protocolVersion !== PROTOCOL_VERSION) {
    return { ok: false, kind: "unsupported_version" };
  }
  // Only the colon convention is settled; the event registry is still Open.
  if (
    typeof message.type !== "string" ||
    !/^[^:]+:[^:]+$/.test(message.type) ||
    !object(message.payload)
  ) {
    return { ok: false, kind: "invalid_message" };
  }
  return { ok: true, message };
}

import { PROTOCOL_VERSION, type CommonMessage } from "../../shared/protocol/common.js";
import type { CommandDestination, Direction } from "./controller.js";

export interface RequestIdAllocator {
  next(): string;
  reset(): void;
  current(): number;
}

export function createRequestIdAllocator(): RequestIdAllocator {
  let counter = 0;
  return {
    next(): string {
      if (counter >= Number.MAX_SAFE_INTEGER) {
        throw new RangeError("Request ID counter reached MAX_SAFE_INTEGER");
      }
      counter++;
      return `req_${counter}`;
    },
    reset(): void {
      counter = 0;
    },
    current(): number {
      return counter;
    },
  };
}

export type ControlContext =
  | { kind: "room"; roomId: string }
  | { kind: "match"; matchId: string };

export interface ConnectionSender {
  send(message: CommonMessage): { ok: true } | { ok: false; kind: string };
  getStatus(): "idle" | "connecting" | "open" | "closed" | "disposed";
}

export interface IntentionDestinationOptions {
  context: ControlContext;
  connection: ConnectionSender;
  requestAllocator: RequestIdAllocator;
  onLocalError?: (kind: string) => void;
  /** Bad Blood: called with the request ID, so its private answer can be recognised. */
  onAbility?: ((requestId: string) => void) | undefined;
}

export function createIntentionCommandDestination(options: IntentionDestinationOptions): CommandDestination {
  const { context, connection, requestAllocator, onLocalError, onAbility } = options;
  const isMatch = context.kind === "match";
  const contextId = isMatch ? context.matchId : context.roomId;

  return {
    contextId,
    combat: isMatch,
    usable: () => connection.getStatus() === "open",
    commands: {
      move(direction: Direction, inputSeq: number): void {
        const requestId = requestAllocator.next();
        const message: CommonMessage = {
          protocolVersion: PROTOCOL_VERSION,
          type: "player:move",
          requestId,
          ...(isMatch ? { matchId: context.matchId } : { roomId: context.roomId }),
          payload: {
            direction,
            inputSeq,
          },
        };

        const result = connection.send(message);
        // Note: A successful local send ({ ok: true }) only confirms delivery to the socket,
        // NOT authoritative server acceptance. Movement confirms via snapshot watermarks.
        if (!result.ok) {
          onLocalError?.(result.kind);
        }
      },

      bomb(): void {
        if (!isMatch) {
          onLocalError?.("bomb_not_permitted_in_lobby");
          return;
        }

        const requestId = requestAllocator.next();
        const message: CommonMessage = {
          protocolVersion: PROTOCOL_VERSION,
          type: "player:bomb",
          requestId,
          matchId: context.matchId,
          payload: {},
        };

        const result = connection.send(message);
        // Bomb confirmation arrives via private request:result accepted with bombId,
        // NOT from this local send result or local prediction.
        if (!result.ok) {
          onLocalError?.(result.kind);
        }
      },

      ...(isMatch && onAbility ? { ability(): void {
        const requestId = requestAllocator.next();
        const result = connection.send({
          protocolVersion: PROTOCOL_VERSION, type: "player:ability", requestId, matchId: context.matchId, payload: {},
        });
        if (result.ok) onAbility(requestId);
        else onLocalError?.(result.kind);
      } } : {}),
    },
  };
}

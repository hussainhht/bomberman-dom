import { createInputController, type Direction, type RefreshScheduler } from "../input/controller.js";

// Connects Bader's input controller to the connection's sendMovement. The controller
// knows only "move(direction)"; sockets, request IDs and numbering stay behind the
// supplied callback. Bombs are out of scope here, so `combat` is false and a Space
// press is neither acted on nor consumed.
export function createMovementInput({
  sendMovement,
  scheduler,
}: {
  sendMovement: (direction: Direction) => unknown;
  // The browser passes its timeout scheduler; tests and Node callers supply their own.
  scheduler: RefreshScheduler;
}) {
  let live = true;
  const controller = createInputController({
    destination: {
      combat: false,
      // Usable until disposal, so the final stop can still be delivered then.
      usable: () => live,
      commands: {
        move(direction) {
          sendMovement(direction);
        },
        bomb() {},
      },
    },
    scheduler,
  });
  return {
    controller,
    // Idempotent: stops held movement (sending `none` once), cancels the refresh
    // timer and retires the controller, which ignores all later input.
    dispose(): void {
      if (!live) return;
      try {
        controller.dispose();
      } finally {
        live = false;
      }
    },
  };
}

// The one gameplay input owner of this session. Other scopes (for example the chat
// box) clear it without knowing the controller: held keys are dropped, refreshes stop
// and a stop intention is delivered through the normal movement path.
export type GameplayInputOwner = { reset(): void };
let owner: GameplayInputOwner | undefined;

export function registerGameplayInput(next: GameplayInputOwner): () => void {
  owner = next;
  return () => {
    if (owner === next) owner = undefined;
  };
}

export function clearGameplayInput(): void {
  owner?.reset();
}

import { createInputController, type IntentionCommands, type RefreshScheduler } from "../input/controller.js";
import { keyboardScope, timeoutScheduler } from "../input/rel3c.js";
import type { FixtureContext, MockLabel } from "./state.js";

export interface MockInputOptions {
  commandsFor?: (destination: MockLabel) => IntentionCommands;
  scheduler?: RefreshScheduler;
}

export function createInputFixture(context: FixtureContext, options: MockInputOptions) {
  let live = true;
  let label: MockLabel = "A";
  let usable = true;
  let combat = true;
  function makeDestination(destination: MockLabel) {
    const injected = options.commandsFor?.(destination);
    return {
      contextId: `mock-${destination}`,
      usable: () => usable,
      combat,
      commands: {
        move(direction: Parameters<IntentionCommands["move"]>[0], inputSeq: Parameters<IntentionCommands["move"]>[1]) {
          if (live) context.actions.observeMock({ destination, kind: "move", direction, inputSeq });
          injected?.move(direction, inputSeq);
        },
        bomb() {
          if (live) context.actions.observeMock({ destination, kind: "bomb" });
          injected?.bomb();
        },
      },
    };
  }
  const controller = createInputController({
    destination: makeDestination(label),
    scheduler: options.scheduler ?? timeoutScheduler,
    onStatus: status => { if (live) context.actions.inputStatus(status); },
  });
  context.onDispose(() => {
    // Rel3c has disposed its state graph before user hooks run. A final external
    // stop may still reach the usable old mock, but cannot dispatch UI actions.
    live = false;
    controller.dispose();
  });
  return {
    scope: keyboardScope(controller),
    commands: {
      toggleEnabled: () => controller.setEnabled(!context.state.input.enabled),
      toggleCombat: () => {
        combat = !combat;
        controller.replaceDestination(makeDestination(label));
      },
      toggleUsable: () => {
        usable = !usable;
        controller.reset();
      },
      replaceDestination: () => {
        const next = label === "A" ? "B" : "A";
        controller.replaceDestination(makeDestination(next));
        label = next;
        context.actions.mockDestination(label);
      },
      textFocus: () => controller.setFocused(false),
    },
  };
}

export type InputFixture = ReturnType<typeof createInputFixture>;

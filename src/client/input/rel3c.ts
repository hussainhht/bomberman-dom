import type { FrameworkEvent, KeyboardHandler, NativeEvents } from "Rel3c";
import type { createInputController, RefreshScheduler } from "./controller.js";

type Controller = ReturnType<typeof createInputController>;

export function editable(target: EventTarget | null): boolean {
  return target instanceof Element && (
    target.closest("input, textarea, select") !== null
    || ("isContentEditable" in target && target.isContentEditable === true)
  );
}

function scopeHasFocus(event: FrameworkEvent): boolean {
  const scope = event.currentTarget;
  if (!(scope instanceof Element)) return false;
  const doc = scope.ownerDocument;
  return !doc.hidden && doc.hasFocus() && scope.contains(doc.activeElement);
}

// Rel3c lanes do not accept a deadline. This one-shot timeout scheduler is local
// input delivery work, cancelled by the controller's view-owned disposal hook.
export const timeoutScheduler: RefreshScheduler = {
  after(delay, callback) {
    const timer = window.setTimeout(callback, delay);
    return () => window.clearTimeout(timer);
  },
};

// TESTING ONLY: one keyboard drives two seats. Remove before development.
export function splitKeyboardScope(local: Controller, partner: Controller): { onKey: KeyboardHandler; on: NativeEvents } {
  const seats = [local, partner];
  return {
    onKey(input, event) {
      const editing = editable(event.target);
      if (input.type !== "reset") {
        const focused = scopeHasFocus(event) && !editing;
        for (const controller of seats) controller.setFocused(focused);
      }
      const localHandled = local.handle(input, editing);
      if (localHandled && input.type === "keydown") {
        event.preventDefault();
      } else if (partner.handle(input, editing) || localHandled) {
        event.preventDefault();
      }
    },
    on: {
      focusin: event => {
        const focused = scopeHasFocus(event) && !editable(event.target);
        for (const controller of seats) controller.setFocused(focused);
      },
      focusout: event => {
        const scope = event.currentTarget;
        const next = event.nativeEvent.relatedTarget;
        if (!(scope instanceof Element) || !(next instanceof Node) || !scope.contains(next) || editable(next)) {
          for (const controller of seats) controller.setFocused(false);
        }
      },
      compositionstart: () => {
        for (const controller of seats) controller.setComposing(true);
      },
      compositionend: () => {
        for (const controller of seats) controller.setComposing(false);
      },
    },
  };
}

export function keyboardScope(controller: Controller): { onKey: KeyboardHandler; on: NativeEvents } {
  return {
    onKey(input, event) {
      if (input.type !== "reset") {
        // Also covers a window-focus return when the arena stayed activeElement.
        controller.setFocused(scopeHasFocus(event) && !editable(event.target));
      }
      if (controller.handle(input, editable(event.target))) event.preventDefault();
    },
    on: {
      focusin: event => controller.setFocused(scopeHasFocus(event) && !editable(event.target)),
      focusout: event => {
        const scope = event.currentTarget;
        const next = event.nativeEvent.relatedTarget;
        if (!(scope instanceof Element) || !(next instanceof Node) || !scope.contains(next) || editable(next)) {
          controller.setFocused(false);
        }
      },
      compositionstart: () => controller.setComposing(true),
      compositionend: () => controller.setComposing(false),
    },
  };
}

import type { FrameworkEvent, KeyboardHandler, NativeEvents } from "Rel3c";
import type { createInputController, RefreshScheduler } from "./controller.js";

type Controller = ReturnType<typeof createInputController>;

function editable(target: EventTarget | null): boolean {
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

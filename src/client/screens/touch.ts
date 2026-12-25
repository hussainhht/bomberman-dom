import { button, div, span, type Binding, type Child, type FrameworkEvent, type NativeEvents } from "Rel3c";
import type { Direction, InputController } from "../input/controller.js";
import "./touch.css";
import { padDirection } from "../input/touch.js";
export { touchEnabled } from "../input/touch.js";

export interface TouchCommands {
  pad: Pick<InputController, "setFocused" | "pointerDown" | "pointerMove" | "pointerUp">;
  focusChatTarget(target: "game"): void;
}

export function touchControls(
  commands: TouchCommands,
  direction: Binding<Direction>,
  combat: boolean,
  abilityButton: ((events: NativeEvents) => Child) | null = null,
  bombCount?: Binding<string>,
) {
  const { pad } = commands;
  let lastPadDirection: Direction = "none";
  const release = (event: FrameworkEvent<PointerEvent>) => {
    lastPadDirection = "none";
    pad.pointerUp(event.nativeEvent.pointerId);
  };
  const readDirection = (event: FrameworkEvent<PointerEvent>, useHysteresis = false) => {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const { clientX, clientY } = event.nativeEvent;
    const next = padDirection(
      2 * (clientX - rect.left) / rect.width - 1,
      2 * (clientY - rect.top) / rect.height - 1,
      useHysteresis ? lastPadDirection : "none",
    );
    lastPadDirection = next;
    return next;
  };
  const events = (press: "bomb" | "ability" | null): NativeEvents => ({
    pointerdown: event => {
      const { pointerId, button } = event.nativeEvent;
      if (button !== 0 || !(event.currentTarget instanceof HTMLElement)) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(pointerId);
      commands.focusChatTarget("game");
      pad.setFocused(true);
      pad.pointerDown(pointerId, press ?? readDirection(event, false));
    },
    pointermove: press ? null : event => {
      const { pointerId } = event.nativeEvent;
      if (event.currentTarget instanceof HTMLElement && event.currentTarget.hasPointerCapture(pointerId)) {
        pad.pointerMove(pointerId, readDirection(event, true));
      }
    },
    pointerup: release,
    pointercancel: release,
    lostpointercapture: release,
    contextmenu: event => event.preventDefault(),
  });
  return div({ class: "touch-controls", role: "group", "aria-label": "Touch controls" },
    div({ class: "touch-pad", "data-direction": direction, role: "group", "aria-label": "Move", on: events(null) },
      (["up", "left", "right", "down"] as const).map(side =>
        button({ type: "button", class: `touch-arrow touch-${side}`, tabindex: -1, "aria-label": `Move ${side}` })),
    ),
    combat ? div({ class: "touch-actions" },
      abilityButton?.(events("ability")) ?? null,
      button({ type: "button", class: "touch-bomb", tabindex: -1, "aria-label": "Place bomb", on: events("bomb") },
        bombCount ? span({ class: "touch-bomb-count", "aria-hidden": "true" }, bombCount) : null),
    ) : null,
  );
}

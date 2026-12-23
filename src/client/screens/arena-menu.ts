import { assetRoot, localPlay } from "../local/mode.js";
import { touchEnabled } from "../input/touch.js";
import { button, div, element, input, p, span, type Definitions, type ViewContext } from "Rel3c";
import { BOMB_FUSE_MS, MATCH_LIMIT_MS, STARTING_LIVES } from "../../game/match.js";
import {
  bindingActions, bindingCount, bindingLabels, directionHint, displayKey, displayLabels,
  type BindingSlot, type DisplaySetting, type PlayerSettings,
} from "../input/settings.js";
import { isGameplayPaused, type ArenaMenuPage, type ArenaMenuState, type PauseMenuState } from "./arena-menu-state.js";
import "./arena-menu.css";

interface ArenaMenuProps {
  screen: string;
  connectionStatus: string;
  chatOpen: boolean;
  settings: PlayerSettings;
  arenaMenu: ArenaMenuState;
  pauseMenu: PauseMenuState;
  keyboardPartner?: { status: string; canVotePause?: boolean };
}

export interface ArenaMenuCommands {
  showMenu(page: ArenaMenuPage): void;
  backMenu(): void;
  captureBinding(slot: BindingSlot): void;
  resetBindings(): void;
  updateDisplay(key: DisplaySetting, value: boolean): void;
  requestPause(): void;
  votePause(accept: boolean): void;
  votePartnerPause(accept: boolean): void;
  resumeMatch(): void;
  openChat(): void;
  leave(): void;
}

const displaySettings = Object.keys(displayLabels) as DisplaySetting[];
const powerUps = [
  { image: "bomb_capacity.png", name: "Bomb capacity", description: "Place more bombs at a time." },
  { image: "flame_range.png", name: "Flame range", description: "Extend the reach of your explosions." },
  { image: "speed.png", name: "Speed", description: "Move faster through the arena." },
];

function active(state: ArenaMenuProps): boolean {
  return state.screen === "arena" && state.connectionStatus === "open";
}

function menuVisible(state: ArenaMenuProps): boolean {
  return active(state) && (state.arenaMenu.page !== null || isGameplayPaused(state.pauseMenu));
}

function menuHeading(state: ArenaMenuProps): string {
  switch (state.arenaMenu.page) {
    case "settings": return "Settings";
    case "instructions": return "How to Play";
    case "leave": return "Leave this match?";
    default: return isGameplayPaused(state.pauseMenu) ? "Match Paused" : "Match Menu";
  }
}

function pauseTime({ phase, seconds }: PauseMenuState): string {
  return phase === "countdown" ? `Resuming in ${seconds}s` : `Automatic resume in ${seconds}s`;
}

function action(label: string, onClick: () => void, appearance = "") {
  return button({ type: "button", class: `arena-menu-button ${appearance}`, onClick }, label);
}

function votePanel<S extends ArenaMenuProps, D extends Definitions<S>>(scope: ViewContext<S, D>, commands: ArenaMenuCommands, docked: boolean) {
  return element("section", { class: `arena-pause-vote${docked ? " arena-pause-vote-docked" : ""}`, "aria-labelledby": "arena-pause-vote-title" },
    element("h3", { id: "arena-pause-vote-title" }, "Pause request"),
    p({ role: "status" }, span({ class: "arena-menu-name", dir: "auto" }, scope.derive(state => state.pauseMenu.requesterName)), " requested a temporary pause."),
    div({ class: "arena-pause-vote-details" },
      span(scope.derive(({ pauseMenu }) => `${pauseMenu.accepted} / ${pauseMenu.eligible} players accepted`)),
      span({ class: "arena-pause-seconds", role: "timer", "aria-label": "Time left to vote" },
        scope.derive(state => `${state.pauseMenu.seconds}s left`)),
    ),
    scope.when(scope.derive(state => state.pauseMenu.canVote), () =>
      div({ class: "arena-menu-actions arena-menu-actions-split" },
        action("Accept", () => commands.votePause(true), "arena-menu-primary"),
        action("Decline", () => commands.votePause(false)),
      ),
    ),
    scope.when(scope.derive(state => state.keyboardPartner?.canVotePause === true), () =>
      div({ class: "arena-pause-partner", role: "group", "aria-label": "Second local player" },
        p("Second local player"),
        div({ class: "arena-menu-actions arena-menu-actions-split" },
          action("Accept for second player", () => commands.votePartnerPause(true)),
          action("Decline for second player", () => commands.votePartnerPause(false)),
        ),
      ),
    ),
  );
}

type SettingsProps = Pick<ArenaMenuProps, "settings" | "arenaMenu">;
export type SettingsCommands = Pick<ArenaMenuCommands, "captureBinding" | "resetBindings" | "updateDisplay" | "backMenu" | "showMenu">;

export function settingsPanel<S extends SettingsProps, D extends Definitions<S>>(
  scope: ViewContext<S, D>, commands: SettingsCommands, location: "lobby" | "arena" = "arena",
) {
  const lobby = location === "lobby";
  const options: DisplaySetting[] = lobby ? ["sound", ...displaySettings.filter(key => key !== "sound")] : displaySettings;
  const sections = [
    element("section", { class: "arena-menu-section", "aria-labelledby": "arena-control-heading" },
      element("h3", { id: "arena-control-heading" }, "Controls"),
      div({ class: "arena-settings-bindings" },
        bindingActions.map(actionId => div({ class: "arena-settings-binding" },
          span(bindingLabels[actionId]),
          ...Array.from({ length: bindingCount(actionId) }, (_, index) => {
            const slot: BindingSlot = { action: actionId, index: index === 0 ? 0 : 1 };
            const selected = (state: SettingsProps) => state.arenaMenu.capture?.action === actionId && state.arenaMenu.capture.index === index;
            return button({
              type: "button", class: "arena-menu-button arena-menu-key",
              "aria-label": scope.derive(state => `${bindingLabels[actionId]}, ${index === 0 ? "Primary" : "Secondary"}: ${displayKey(state.settings.bindings[actionId][index]!)}`),
              "aria-pressed": scope.derive(selected), onClick: () => commands.captureBinding(slot),
            }, scope.derive(state => selected(state) ? "Press a key" : displayKey(state.settings.bindings[actionId][index]!)));
          }),
        )),
      ),
      p({ class: "arena-settings-feedback", role: "status" }, scope.derive(({ arenaMenu }) => arenaMenu.error
        ?? (arenaMenu.capture ? `Press a key for ${bindingLabels[arenaMenu.capture.action]}. Escape cancels.` : "Select a binding to change it."))),
      action("Reset to Defaults", commands.resetBindings),
    ),
    element("section", { class: "arena-menu-section", "aria-labelledby": "arena-display-heading" },
      element("h3", { id: "arena-display-heading" }, lobby ? "Sound and display" : "Display and interface"),
      div({ class: "arena-settings-toggles" }, options.map(key =>
        element("label", { class: "arena-settings-toggle" },
          span(displayLabels[key]),
          input({ type: "checkbox", checked: scope.derive(state => state.settings.display[key]),
            on: { change: event => {
              if (event.target instanceof HTMLInputElement) commands.updateDisplay(key, event.target.checked);
            } },
          }),
        ),
      )),
    ),
  ];
  return lobby ? sections.reverse() : sections;
}

export function instructionsPanel<S extends Pick<ArenaMenuProps, "settings" | "keyboardPartner">, D extends Definitions<S>>(scope: ViewContext<S, D>) {
  const currentKey = (actionId: "bomb" | "chat") => scope.derive(state => displayKey(state.settings.bindings[actionId][0]!));
  const directions = ["up", "down", "left", "right"] as const;
  return [
    p({ class: "arena-menu-lead" }, "Be the last surviving player."),
    div({ class: "arena-menu-instruction-list" },
      element("h3", "Movement"),
      touchEnabled ? p("Hold an arrow to move. Slide to turn and lift your thumb to stop.") :
      p({ class: "arena-menu-movement" }, directions.map(direction =>
        span(bindingLabels[direction], " ", span({ class: "arena-menu-key-inline" }, scope.derive(state =>
          directionHint(state.settings, direction, state.keyboardPartner?.status === "in_match") || "—"))),
      )),
      element("h3", "Bombs and cover"),
      p(touchEnabled ? "Tap the yellow bomb button" : ["Press ", span({ class: "arena-menu-key-inline" }, currentKey("bomb"))],
        ` to place a bomb. Get out of its blast path before the ${BOMB_FUSE_MS / 1_000}-second fuse expires. Explosions break destructible blocks and stop at permanent walls.`),
      element("h3", "Survival and time"),
      p(`Start with ${STARTING_LIVES} lives. Flames can cost a life. Lose them all and you spectate. The round ends when only one player survives, everyone is eliminated, or ${MATCH_LIMIT_MS / 60_000} minutes of play elapse.`),
      element("h3", "Crew chat"),
      touchEnabled ? p("Tap Chat to write to your crew. Tap Send to post your message or Close to return to play.") :
        p("Press ", span({ class: "arena-menu-key-inline" }, currentKey("chat")), " to open chat. Enter sends your message and Escape closes chat."),
      ...(localPlay ? [] : [element("h3", "Pause voting"),
      p("Active players can request a pause. Play continues until every eligible player accepts. Any active player can start the resume countdown.")]),
    ),
    element("h3", "Power-ups"),
    element("ul", { class: "arena-menu-power-ups" }, powerUps.map(pickup =>
      element("li",
        element("img", { src: `${assetRoot}powerups/${pickup.image}`, alt: "", width: 32, height: 32 }),
        div(element("strong", pickup.name), p(pickup.description)),
      ),
    )),
  ];
}

function mainPanel<S extends ArenaMenuProps, D extends Definitions<S>>(scope: ViewContext<S, D>, commands: ArenaMenuCommands) {
  return div({ class: "arena-menu-actions" },
    scope.when(scope.derive(state => isGameplayPaused(state.pauseMenu)), paused => [
      button({ type: "button", class: "arena-menu-button arena-menu-primary",
        "aria-disabled": paused.derive(state => !state.pauseMenu.canResume),
        onClick: () => { if (paused.state.pauseMenu.canResume) commands.resumeMatch(); },
      }, "Resume Match"),
      action("Open Chat", commands.openChat),
    ], running => [
      action("Resume Game", () => commands.showMenu(null), "arena-menu-primary"),
      button({ type: "button", class: "arena-menu-button",
        "aria-disabled": running.derive(state => !state.pauseMenu.canRequest),
        onClick: () => { if (running.state.pauseMenu.canRequest) commands.requestPause(); },
      }, localPlay ? "Pause Match" : "Request Pause"),
    ]),
    action("Settings", () => commands.showMenu("settings")),
    action("How to Play", () => commands.showMenu("instructions")),
    action("Leave Match", () => commands.showMenu("leave"), "arena-menu-danger-outline"),
  );
}

export function createArenaMenu<S extends ArenaMenuProps, D extends Definitions<S>>(
  context: ViewContext<S, D>, commands: ArenaMenuCommands,
) {
  const page = (state: ArenaMenuProps) => state.arenaMenu.page ?? "main";
  return [
    context.when(context.derive(state => active(state) && !menuVisible(state) && state.pauseMenu.phase === "voting"),
      vote => votePanel(vote, commands, true)),
    context.when(context.derive(state => active(state) && !menuVisible(state) && Boolean(state.pauseMenu.notice)), notice =>
      p({ class: "arena-pause-toast", role: "status" }, notice.derive(state => state.pauseMenu.notice ?? ""))),
    div({ class: context.derive(state => `arena-menu-layer${menuVisible(state) ? " is-open" : ""}`) },
      context.when(context.derive(menuVisible), menu =>
        element("section", {
          id: "arena-menu-panel", class: menu.derive(state => `arena-menu-panel arena-menu-${page(state)}`),
          role: "dialog", "aria-labelledby": "arena-menu-heading",
          "aria-modal": menu.derive(state => state.chatOpen ? null : "true"),
        },
          element("h2", { id: "arena-menu-heading", tabindex: -1 }, menu.derive(menuHeading)),
          menu.when(menu.derive(state => isGameplayPaused(state.pauseMenu)), paused => [
            p({ class: "arena-menu-lead", role: "status" }, paused.derive(state => page(state) === "main" ? "Pause requested by " : "Match paused. Requested by "),
              span({ class: "arena-menu-name", dir: "auto" }, paused.derive(state => state.pauseMenu.requesterName)), "."),
            p({ class: "arena-menu-clock", role: "timer", "aria-live": "off" }, paused.derive(state => pauseTime(state.pauseMenu))),
          ], () => p({ class: "arena-menu-lead" }, "The match continues while this menu is open.")),
          menu.when(menu.derive(state => state.pauseMenu.phase === "voting"), vote => votePanel(vote, commands, false)),
          p({ class: "arena-menu-notice", role: "status" }, menu.derive(state => state.pauseMenu.notice ?? "")),
          menu.when(menu.derive(state => page(state) === "main"), main => mainPanel(main, commands)),
          menu.when(menu.derive(state => page(state) === "settings"), settings => [
            div({ class: "arena-settings-sections" }, settingsPanel(settings, commands)),
            button({ type: "button", class: "arena-menu-button", onClick: commands.backMenu },
              settings.derive(state => state.arenaMenu.capture ? "Cancel Rebind" : "Back")),
          ]),
          menu.when(menu.derive(state => page(state) === "instructions"), instructions => [
            ...instructionsPanel(instructions), action("Back", commands.backMenu),
          ]),
          menu.when(menu.derive(state => page(state) === "leave"), () => [
            p({ class: "arena-menu-lead" }, "You will forfeit the current match and will be unable to rejoin it."),
            div({ class: "arena-menu-actions arena-menu-actions-split" },
              action("Cancel", commands.backMenu),
              action("Leave Match", commands.leave, "arena-menu-danger"),
            ),
          ]),
        ),
      ),
    ),
  ];
}

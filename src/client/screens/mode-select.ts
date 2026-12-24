import { button, div, element, span, type FrameworkEvent, type ViewContext } from "Rel3c";
import {
  DEFAULT_GAME_MODE,
  GAME_MODES,
  GAME_MODE_LABELS,
  GAME_MODE_TAGLINES,
  type GameMode,
} from "../../shared/game-mode.js";
import { assetRoot } from "../local/mode.js";
import "./mode-select.css";

export interface ModeSelectState {
  gameMode: GameMode | null;
  isHost: boolean;
  phase: string;
  connectionStatus: string;
  modePickerOpen: boolean;
  players: readonly { readonly id: string; readonly nickname: string; readonly isHost: boolean }[];
}

export interface ModeSelectCommands {
  chooseGameMode(mode: GameMode): boolean;
  openModePicker(): void;
  closeModePicker(): void;
}

export const modePickerVisible = (s: ModeSelectState): boolean =>
  s.isHost && s.phase === "waiting" && (s.gameMode === null || s.modePickerOpen);

const modeArt = (file: string) => `${assetRoot}modes/${file}`;
const modeEmblem = (mode: GameMode) => modeArt(`emblem-${mode}.svg`);

function createClassicArtwork() {
  return div({ class: "mode-card-art mode-card-art-classic", "aria-hidden": "true" },
    element("img", { class: "mode-layer mode-layer-bg", src: modeArt("classic-bg.svg"), alt: "", draggable: false }),
    element("img", { class: "mode-layer mode-layer-mid", src: modeArt("classic-crates.svg"), alt: "", draggable: false }),
    element("img", { class: "mode-layer mode-layer-hero", src: modeArt("classic-hero.svg"), alt: "", draggable: false }),
    element("img", { class: "mode-layer mode-layer-fx mode-layer-sparks", src: modeArt("classic-sparks.svg"), alt: "", draggable: false }),
    div({ class: "mode-card-scrim" }),
  );
}

function createBadBloodArtwork() {
  return div({ class: "mode-card-art mode-card-art-bad_blood", "aria-hidden": "true" },
    element("img", { class: "mode-layer mode-layer-bg", src: modeArt("bad-blood-bg.svg"), alt: "", draggable: false }),
    element("img", { class: "mode-layer mode-layer-rings", src: modeArt("bad-blood-rings.svg"), alt: "", draggable: false }),
    div({ class: "mode-fighters" },
      span({ class: "mode-fighter mode-fighter-jesse" }),
      span({ class: "mode-fighter mode-fighter-skyler" }),
      span({ class: "mode-fighter mode-fighter-walter" }),
    ),
    element("img", { class: "mode-layer mode-layer-fx mode-layer-clash", src: modeArt("bad-blood-fx.svg"), alt: "", draggable: false }),
    div({ class: "mode-card-scrim" }),
  );
}

export function createModeSelect<S extends ModeSelectState>(
  context: ViewContext<S, any>,
  commands: ModeSelectCommands,
) {
  const { derive } = context;
  let chosenMode: GameMode | null = null;
  let openedOnce = modePickerVisible(context.state);

  const selectMode = (mode: GameMode) => {
    if (context.state.connectionStatus !== "open") return;
    if (context.state.gameMode === mode) {
      chosenMode = mode;
      commands.closeModePicker();
      return;
    }
    const previous = chosenMode;
    chosenMode = mode;
    if (!commands.chooseGameMode(mode)) {
      chosenMode = previous;
    }
  };

  const keepCurrent = () => {
    chosenMode = null;
    commands.closeModePicker();
  };

  const onKeyDown = (event: FrameworkEvent) => {
    if (!modePickerVisible(context.state)) return;
    const key = (event.nativeEvent as KeyboardEvent).key;
    if (key === "Escape" && context.state.gameMode !== null) {
      event.preventDefault();
      keepCurrent();
      return;
    }
    if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "ArrowUp" && key !== "ArrowDown") return;
    const container = event.currentTarget as HTMLElement;
    const cards = Array.from(container.querySelectorAll<HTMLButtonElement>(".mode-card"));
    if (cards.length < 2) return;
    const active = document.activeElement;
    const index = cards.findIndex(card => card === active);
    const forward = key === "ArrowRight" || key === "ArrowDown";
    const nextIndex = index === -1
      ? (forward ? 0 : cards.length - 1)
      : (index + (forward ? 1 : -1) + cards.length) % cards.length;
    event.preventDefault();
    cards[nextIndex]?.focus();
  };

  return div({
    class: derive(s => {
      const open = modePickerVisible(s);
      if (open) openedOnce = true;
      const exiting = !open && openedOnce;
      const picked = exiting && chosenMode !== null ? ` is-picking-${chosenMode}` : "";
      return `mode-select-layer${open ? " is-open" : ""}${exiting ? " is-exiting" : ""}${picked}`;
    }),
    role: "dialog",
    "aria-modal": "true",
    "aria-labelledby": "mode-select-heading",
    inert: derive(s => (modePickerVisible(s) ? null : true)),
    on: { keydown: onKeyDown },
  },
    div({ class: "mode-select-stage" },
      element("header", { class: "mode-select-header" },
        element("h2", { id: "mode-select-heading", class: "mode-select-heading", tabindex: -1 }, "Choose the rules"),
        context.when(derive(s => s.gameMode !== null), () =>
          button({
            type: "button",
            class: "mode-select-keep",
            onClick: keepCurrent,
          }, derive(s => `Keep ${GAME_MODE_LABELS[s.gameMode ?? DEFAULT_GAME_MODE]}`)),
        ),
      ),
      div({ class: "mode-select-cards", role: "group", "aria-label": "Game modes" },
        GAME_MODES.map(mode => button({
          type: "button",
          id: `mode-card-${mode}`,
          class: derive(s => {
            const open = modePickerVisible(s);
            const current = s.gameMode === mode;
            const chosen = !open && chosenMode === mode;
            const dismissed = !open && chosenMode !== null && chosenMode !== mode;
            return `mode-card mode-card-${mode}${current ? " is-current" : ""}${chosen ? " is-chosen" : ""}${dismissed ? " is-dismissed" : ""}`;
          }),
          "aria-pressed": derive(s => s.gameMode === mode),
          disabled: derive(s => s.connectionStatus !== "open"),
          onClick: () => selectMode(mode),
        },
          mode === "classic" ? createClassicArtwork() : createBadBloodArtwork(),
          div({ class: "mode-card-caption" },
            span({ class: "mode-card-title" }, GAME_MODE_LABELS[mode]),
            span({ class: "mode-card-tagline" }, GAME_MODE_TAGLINES[mode]),
          ),
        )),
      ),
    ),
  );
}

export function createModePlate<S extends ModeSelectState>(
  context: ViewContext<S, any>,
  commands: Pick<ModeSelectCommands, "openModePicker">,
) {
  const { derive } = context;
  const hostName = (s: Pick<ModeSelectState, "players">) =>
    s.players.find(player => player.isHost)?.nickname ?? "Host";

  const canChange = derive(s => s.isHost && s.phase === "waiting");

  return div({
    class: derive(s => {
      const modeClass = s.gameMode ? ` is-mode-${s.gameMode}` : " is-pending";
      const interactive = s.isHost && s.phase === "waiting" ? " is-editable" : "";
      return `mode-plate${modeClass}${interactive}`;
    }),
  },
    context.when(canChange, () =>
      button({
        type: "button",
        class: "mode-plate-trigger",
        disabled: derive(s => s.connectionStatus !== "open"),
        "aria-label": derive(s => s.gameMode
          ? `Game rules: ${GAME_MODE_LABELS[s.gameMode]}. Change rules`
          : "Choose game rules"),
        onClick: () => commands.openModePicker(),
      },
        div({ class: "mode-plate-emblem-wrap", "aria-hidden": "true" },
          context.when(derive(s => s.gameMode !== null), () =>
            element("img", {
              class: "mode-plate-emblem",
              src: derive(s => modeEmblem(s.gameMode ?? DEFAULT_GAME_MODE)),
              alt: "",
              width: 26,
              height: 26,
              draggable: false,
            }),
            () => div({ class: "mode-plate-fuse" },
              span({ class: "mode-plate-spark mode-plate-spark-1" }),
              span({ class: "mode-plate-spark mode-plate-spark-2" }),
              span({ class: "mode-plate-spark mode-plate-spark-3" }),
            ),
          ),
        ),
        div({ class: "mode-plate-text" },
          span({ class: "mode-plate-label" }, "RULES"),
          span({ class: "mode-plate-name" }, derive(s => s.gameMode ? GAME_MODE_LABELS[s.gameMode] : "Choose rules")),
        ),
        span({ class: "mode-plate-action", "aria-hidden": "true" }, "Change"),
      ),
      () => context.when(derive(s => s.gameMode === null), () =>
        div({ class: "mode-plate-static mode-plate-waiting", role: "status" },
          div({ class: "mode-plate-emblem-wrap", "aria-hidden": "true" },
            div({ class: "mode-plate-fuse" },
              span({ class: "mode-plate-spark mode-plate-spark-1" }),
              span({ class: "mode-plate-spark mode-plate-spark-2" }),
              span({ class: "mode-plate-spark mode-plate-spark-3" }),
            ),
          ),
          div({ class: "mode-plate-waiting-copy" },
            span({ class: "mode-plate-host", dir: "auto" }, derive(s => hostName(s))),
            span({ class: "mode-plate-waiting-tail" }, " is choosing the rules"),
          ),
        ),
        () => div({ class: "mode-plate-static" },
          div({ class: "mode-plate-emblem-wrap", "aria-hidden": "true" },
            element("img", {
              class: "mode-plate-emblem",
              src: derive(s => modeEmblem(s.gameMode ?? DEFAULT_GAME_MODE)),
              alt: "",
              width: 26,
              height: 26,
              draggable: false,
            }),
          ),
          div({ class: "mode-plate-text" },
            span({ class: "mode-plate-label" }, "RULES"),
            span({ class: "mode-plate-name" }, derive(s => GAME_MODE_LABELS[s.gameMode ?? DEFAULT_GAME_MODE])),
          ),
        ),
      ),
    ),
  );
}

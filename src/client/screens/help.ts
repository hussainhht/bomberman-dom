import { button, div, element, p, span, type FrameworkEvent, type ViewContext } from "Rel3c";
import {
  BOMB_CAPACITY_MAX, BOMB_FUSE_MS, FLAME_RANGE_MAX, MATCH_LIMIT_MS, POISON_DURATION_MS, POISON_SPEED_FACTOR,
  RAIN_COUNT, RAIN_INTERVAL_MS, RAIN_WARNING_MS, SPEED_LEVEL_MAX, STARTING_LIVES, speedFromLevel,
} from "../../game/match.js";
import { ABILITY_OPENING_DELAY_MS, abilityForCharacter } from "../../shared/abilities.js";
import { CHARACTER_APPEARANCES, CHARACTER_FULL_NAMES, CHARACTER_IDS } from "../../shared/constants.js";
import { GAME_MODES, GAME_MODE_LABELS, GAME_MODE_TAGLINES, type GameMode } from "../../shared/game-mode.js";
import { bindingLabels, directionHint, displayKey, type PlayerSettings } from "../input/settings.js";
import { touchEnabled } from "../input/touch.js";
import { assetRoot } from "../local/mode.js";
import { HELP_TOPICS, type HelpTopic } from "./help-topics.js";
import "./character-picker.css";
import "./help.css";

export { HELP_TOPICS, type HelpTopic };
export const HELP_TOPIC_LABELS: Record<HelpTopic, string> = {
  play: "How to Play",
  controls: "Controls",
  modes: "Game Modes",
  characters: "Characters",
  powerups: "Power-ups",
  winning: "Winning",
};

export interface HelpState {
  solo: boolean;
  settings: PlayerSettings;
  helpTopic: HelpTopic;
  keyboardPartner?: { status: string };
}

const seconds = (ms: number) => `${ms / 1_000} s`;
const percent = (share: number) => `${Math.round(share * 100)}%`;
const art = (path: string) => `${assetRoot}${path}`;

export const HELP_CHARACTERS = CHARACTER_IDS.map(characterId => {
  const ability = abilityForCharacter(characterId);
  return {
    characterId,
    fullName: CHARACTER_FULL_NAMES[characterId],
    appearance: CHARACTER_APPEARANCES[characterId],
    ability,
    facts: [
      ["Cooldown", seconds(ability.cooldownMs)],
      ...(ability.durationMs > 0 ? [["Lasts", seconds(ability.durationMs)]] : []),
      ...(ability.maxUses === null ? [] : [["Uses", `${ability.maxUses} per match`]]),
    ] as [string, string][],
  };
});

// The bomb pickup uses the same picture the arena draws.
export const HELP_POWER_UPS = [
  { image: "powerups/fulminated_mercury.png", name: "Bomb Capacity · Fulminated Mercury (+1)",
    text: "Bomb with a glowing mercury crystal and +1 badge. Lets you place one more bomb at once.",
    limit: `Up to ${BOMB_CAPACITY_MAX} bombs` },
  { image: "powerups/flame_range.png", name: "Flame Range · Chili P (+1)",
    text: "Fiery Chili P pepper with 4-way blast arrows and +1 badge. Extends your explosion reach by one tile.",
    limit: `Up to ${FLAME_RANGE_MAX} tiles` },
  { image: "powerups/speed.png", name: "Speed · Blue Sky (>>)",
    text: `Pure blue crystal with speed chevrons. Move ${percent(speedFromLevel(1) / speedFromLevel(0) - 1)} faster per pickup.`,
    limit: `Stacks ${SPEED_LEVEL_MAX} times` },
  { image: "powerups/poison.png", name: "Poison · Toxic Batch (Trap)",
    text: `Bubbling green lab flask with a skull warning. Slows you by ${percent(1 - POISON_SPEED_FACTOR)} and shrinks new blasts.`,
    limit: `Wears off after ${seconds(POISON_DURATION_MS)}` },
];

type Sprite = { image: string; at: number; kind?: string };
const tile = "arena/super_meth_lab/";

export const HELP_STEPS: { title: string; text: string; scene: (Sprite | { player: string; at: number; kind?: string })[] }[] = [
  { title: "Drop a bomb", text: `It blows in a cross after ${seconds(BOMB_FUSE_MS)}.`,
    scene: [{ player: "jesse", at: 0 }, { image: "effects/bomb.png", at: 1 }] },
  { title: "Get out of the way", text: `Turn a corner. A flame costs one of your ${STARTING_LIVES} lives.`,
    scene: [{ image: "effects/flame-a.png", at: 0 }, { image: "effects/flame-a.png", at: 1 },
      { image: `${tile}wall.png`, at: 2 }, { player: "jesse", at: 3 }] },
  { title: "Break crates", text: "Some hide power-ups. Solid walls stop flames.",
    scene: [{ image: "effects/flame-a.png", at: 0 }, { image: `${tile}block.png`, at: 1 },
      { image: "powerups/flame_range.png", at: 2, kind: "is-pickup" }] },
  { title: "Be the last one standing", text: `A match lasts ${MATCH_LIMIT_MS / 60_000} minutes at most.`,
    scene: [{ player: "hank", at: 0, kind: "is-out" }, { player: "jesse", at: 1 }, { player: "tuco", at: 2, kind: "is-out" }] },
];

const MODE_TEXT: Record<GameMode, string> = {
  classic: "Bombs, crates and power-ups. Characters are looks only, so everyone plays the same.",
  bad_blood: `The same rules, plus one signature ability for each character. Abilities unlock ${seconds(ABILITY_OPENING_DELAY_MS)} into the match.`,
};

const WINNING: [string, string][] = [
  ["Winner", "The last player standing. Only one player takes first place."],
  ["No one left", "When time runs out or everyone falls, the best ranked player wins."],
  ["Ranking", "Whoever survives longer places higher. If that is equal, lives left decide, then eliminations, crates and power-ups."],
  ["Eliminations", "You get one when your bomb's flame takes a player's last life."],
  ["Damage", "You stand in one tile at a time. Only a flame in your tile hurts you."],
  ["Refreshing", "Refresh the page or lose the connection, and you return to your place."],
  ["Leaving", "Leave, and a bot takes over your character. The match goes on for the others."],
];

const portrait = (appearance: string) =>
  span({ class: "help-portrait-box", "aria-hidden": "true" },
    span({ class: `character-portrait identity ${appearance} help-portrait` }));

function key(label: any) {
  return span({ class: "arena-menu-key-inline help-key" }, label);
}

function playPanel() {
  return [
    element("ol", { class: "help-steps" }, HELP_STEPS.map((step, index) =>
      element("li", { class: "help-step" },
        div({ class: "help-scene", "aria-hidden": "true" }, step.scene.map(sprite => {
          const place = { "--at": String(sprite.at) };
          return "player" in sprite
            ? span({ class: `help-actor help-player ${sprite.player} ${sprite.kind ?? ""}`, style: place },
              span({ class: "player-body player-sprite idle" }))
            : element("img", { class: `help-actor ${sprite.kind ?? ""}`, style: place, src: art(sprite.image), alt: "" });
        })),
        element("h3", span({ class: "help-step-number" }, String(index + 1)), step.title),
        p(step.text),
      ))),
    div({ class: "help-note" },
      element("img", { src: art("effects/target.png"), alt: "", width: 34, height: 34 }),
      p(element("strong", "Bomb rain. "),
        `Every ${seconds(RAIN_INTERVAL_MS)}, ${RAIN_COUNT} tiles are marked. They explode ${seconds(RAIN_WARNING_MS)} later.`),
    ),
  ];
}

function controlsPanel<S extends HelpState>(scope: ViewContext<S, any>) {
  const { derive } = scope;
  const row = (label: string, value: any, note?: string) => element("li", { class: "help-control" },
    span({ class: "help-term" }, label, note ? span({ class: "help-only" }, note) : null),
    span(value));
  const bound = (action: "bomb" | "ability" | "chat") => key(derive(s => displayKey(s.settings.bindings[action][0]!)));
  if (touchEnabled) {
    return [element("ul", { class: "help-controls" },
      row("Move", "Hold an arrow. Slide between two arrows to go diagonally, lift to stop."),
      row(bindingLabels.bomb, "Tap the yellow bomb button."),
      row(bindingLabels.ability, "Tap the ability button.", "Bad Blood only"),
      row(bindingLabels.chat, "Tap Chat, then Send or Close."),
      row("Menu", "Tap Menu."),
      row("Map vote", "Tap a map card."),
    ), pauseNote(scope.state.solo)];
  }
  const directions = ["up", "down", "left", "right"] as const;
  return [element("ul", { class: "help-controls" },
    directions.map(direction => row(bindingLabels[direction], key(derive(s =>
      directionHint(s.settings, direction, s.keyboardPartner?.status === "in_match") || "None")))),
    row(bindingLabels.bomb, bound("bomb")),
    row(bindingLabels.ability, bound("ability"), "Bad Blood only"),
    row(bindingLabels.chat, [bound("chat"), " Enter sends, ", key("Esc"), " closes."]),
    row("Menu", key("Esc")),
    row("Map vote", [key("1"), " ", key("2"), " ", key("3")]),
  ),
  p({ class: "help-foot" }, "Hold two arrows to go diagonally. Change keys in Settings."),
  pauseNote(scope.state.solo)];
}

const pauseNote = (solo: boolean) => solo ? null
  : p({ class: "help-foot" }, "To pause, request it from the menu. The match stops only when every player accepts.");

function modesPanel() {
  return [
    div({ class: "help-modes" }, GAME_MODES.map(mode =>
      element("article", { class: "help-mode", "data-mode": mode },
        element("h3", GAME_MODE_LABELS[mode]),
        p({ class: "help-tagline" }, GAME_MODE_TAGLINES[mode]),
        p(MODE_TEXT[mode]),
      ))),
    p({ class: "help-foot" }, "The host chooses the mode. It locks when the countdown starts. The countdown starts after a minute, or sooner when everyone is ready."),
    p({ class: "help-foot" }, "Alone? Choose Play vs Bots on the start screen. With friends, the host can add up to three bots in the lobby. A bot gives up its seat when another person joins. Easy bots wander, notice bombs late and use no abilities. Hard bots hunt you."),
  ];
}

function charactersPanel<S extends HelpState>(scope: ViewContext<S, any>) {
  return [
    p({ class: "help-lead" }, "Abilities work in Bad Blood only. In Classic, every character plays the same."),
    element("ul", { class: "help-characters" }, HELP_CHARACTERS.map(entry =>
      element("li", { class: "help-character" },
        div({ class: "help-character-head" },
          portrait(entry.appearance),
          div(
            element("h3", entry.fullName),
            p({ class: "help-ability" },
              element("img", { src: art(entry.ability.icon), alt: "", width: 22, height: 22 }),
              entry.ability.name),
          ),
        ),
        p(entry.ability.summary),
        p({ class: "help-counter" }, element("strong", "Counter: "), entry.ability.counter),
        element("ul", { class: "help-facts" },
          element("li", span("Key"), key(touchEnabled ? "Button" : scope.derive(s => displayKey(s.settings.bindings.ability[0]!)))),
          entry.facts.map(([label, value]) => element("li", span(label), element("strong", value))),
        ),
      ))),
  ];
}

function powerUpsPanel() {
  return [
    element("ul", { class: "help-powerups" }, HELP_POWER_UPS.map(pickup =>
      element("li",
        element("img", { src: art(pickup.image), alt: "", width: 32, height: 40 }),
        div(element("h3", pickup.name), p(pickup.text), p({ class: "help-limit" }, pickup.limit)),
      ))),
    p({ class: "help-foot" }, "A power-up left on the floor burns up if a flame reaches it."),
  ];
}

function winningPanel() {
  return element("ul", { class: "help-winning" },
    WINNING.map(([term, text]) => element("li", element("strong", term), span(text))));
}

export function createHelp<S extends HelpState>(
  context: ViewContext<S, any>,
  commands: { setHelpTopic(topic: HelpTopic): void },
) {
  const { derive } = context;
  const panels: Record<HelpTopic, (scope: ViewContext<S, any>) => any> = {
    play: playPanel,
    controls: controlsPanel,
    modes: modesPanel,
    characters: charactersPanel,
    powerups: powerUpsPanel,
    winning: winningPanel,
  };

  const onKeyDown = (event: FrameworkEvent) => {
    const pressed = (event.nativeEvent as KeyboardEvent).key;
    const index = HELP_TOPICS.indexOf(context.state.helpTopic as HelpTopic);
    const count = HELP_TOPICS.length;
    const next = pressed === "ArrowRight" ? (index + 1) % count
      : pressed === "ArrowLeft" ? (index + count - 1) % count
      : pressed === "Home" ? 0
      : pressed === "End" ? count - 1
      : null;
    if (next === null) return;
    event.preventDefault();
    const topic = HELP_TOPICS[next]!;
    const list = event.currentTarget as HTMLElement;
    commands.setHelpTopic(topic);
    // Focus after the framework has committed the new tab state.
    queueMicrotask(() => {
      const tab = list.querySelector<HTMLElement>(`[data-topic="${topic}"]`);
      tab?.focus();
      tab?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  };

  return div({ class: "help" },
    div({ class: "help-tabs", role: "tablist", "aria-label": "Help topics", on: { keydown: onKeyDown } },
      HELP_TOPICS.map(topic => button({
        type: "button", role: "tab", class: "help-tab", id: `help-tab-${topic}`, "data-topic": topic,
        "aria-selected": derive(s => s.helpTopic === topic ? "true" : "false"),
        "aria-controls": derive(s => s.helpTopic === topic ? `help-panel-${topic}` : null),
        tabindex: derive(s => s.helpTopic === topic ? 0 : -1),
        on: { click: (event: FrameworkEvent) => {
          commands.setHelpTopic(topic);
          (event.currentTarget as Element).scrollIntoView({ block: "nearest", inline: "nearest" });
        } },
      }, HELP_TOPIC_LABELS[topic])),
    ),
    HELP_TOPICS.map(topic => context.when(derive(s => s.helpTopic === topic), scope =>
      div({ class: `help-panel help-panel-${topic}`, role: "tabpanel", id: `help-panel-${topic}`,
        "aria-labelledby": `help-tab-${topic}`, tabindex: 0 },
        panels[topic](scope),
      ))),
  );
}

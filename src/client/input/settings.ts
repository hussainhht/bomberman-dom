import type { GameplayIntention, GameplayKeyMap, KeyTransition } from "./controller.js";

const STORAGE_KEY = "bombing-bad:player-settings";
const STORAGE_VERSION = 1;

export const bindingLabels = {
  up: "Move Up",
  down: "Move Down",
  left: "Move Left",
  right: "Move Right",
  bomb: "Place Bomb",
  ability: "Use Ability",
  chat: "Open Chat",
} as const;

export type BindingAction = keyof typeof bindingLabels;
export type BindingSlot = { action: BindingAction; index: 0 | 1 };
type Bindings = Record<BindingAction, readonly string[]>;

const movementActions = ["up", "down", "left", "right"] as const;
const gameplayActions = [...movementActions, "bomb", "ability"] as const satisfies readonly GameplayIntention[];
export const bindingActions = [...gameplayActions, "chat"] as const satisfies readonly BindingAction[];

const defaults: Bindings = {
  up: ["KeyW", "ArrowUp"],
  down: ["KeyS", "ArrowDown"],
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  bomb: ["Space"],
  ability: ["KeyE"],
  chat: ["KeyT"],
};

export const displayLabels = {
  showHints: "Show Gameplay Hints",
  showFps: "Show FPS",
  reducedMotion: "Reduced Motion",
  chatHud: "Chat HUD Visibility",
  sound: "Sound Effects",
} as const;

export type DisplaySetting = keyof typeof displayLabels;
const displaySettings = Object.keys(displayLabels) as DisplaySetting[];

export interface PlayerSettings {
  bindings: Bindings;
  display: Record<DisplaySetting, boolean>;
}

export function defaultSettings(): PlayerSettings {
  return {
    bindings: { ...defaults },
    display: { showHints: true, showFps: false, reducedMotion: false, chatHud: true, sound: true },
  };
}

function validCode(code: unknown): code is string {
  return typeof code === "string" && /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Space)$/.test(code);
}

function chatCode(code: string): boolean {
  return code.startsWith("Key") || code.startsWith("Digit");
}

type BindingKey = Pick<KeyTransition, "code" | "key">;

function physicalCode({ code, key }: BindingKey): string {
  if (code && code !== "Unidentified") return code;
  if (/^[a-z]$/i.test(key)) return `Key${key.toUpperCase()}`;
  if (/^[0-9]$/.test(key)) return `Digit${key}`;
  return key === " " ? "Space" : key;
}

const arrows: Readonly<Record<string, string>> = {
  ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
};

export function displayKey(code: string): string {
  return arrows[code] ?? code.replace(/^(Key|Digit)/, "");
}

export function chatShortcut(settings: PlayerSettings): string {
  return displayKey(settings.bindings.chat[0]!);
}

export function matchesChatKey(input: BindingKey, settings: PlayerSettings): boolean {
  return physicalCode(input) === settings.bindings.chat[0];
}

export function bindingCount(action: BindingAction): number {
  return defaults[action].length;
}

function partnerCode(code: string): boolean {
  return Object.hasOwn(arrows, code);
}

export function gameplayKeyMap(settings: PlayerSettings, partnerActive = false): GameplayKeyMap {
  const physical: Record<string, GameplayIntention> = {};
  const fallback: Record<string, GameplayIntention> = {};
  for (const action of gameplayActions) {
    for (const code of settings.bindings[action]) {
      if (partnerActive && partnerCode(code)) continue;
      physical[code] = action;
      const key = code === "Space" ? " " : code.startsWith("Arrow") ? code : displayKey(code).toLowerCase();
      fallback[key] = action;
    }
  }
  return { physical, fallback };
}

export function movementHint(settings: PlayerSettings, partnerActive = false): string {
  const groups = [["up", "left", "down", "right"], movementActions] as const;
  return groups.map((directions, index) => {
    const labels = directions.map(action => settings.bindings[action][index]!)
      .filter(code => !partnerActive || !partnerCode(code)).map(displayKey);
    return labels.join(labels.every(label => label.length === 1) ? "" : " ");
  }).filter(Boolean).join(" / ");
}

export function directionHint(settings: PlayerSettings, direction: typeof movementActions[number], partnerActive = false): string {
  return settings.bindings[direction].filter(code => !partnerActive || !partnerCode(code)).map(displayKey).join(" / ");
}

export function tryRebind(settings: PlayerSettings, slot: BindingSlot, input: BindingKey, partnerActive = false):
  { settings: PlayerSettings } | { error: string } {
  const code = physicalCode(input);
  if (!validCode(code)) return { error: "Choose a letter, number, arrow key, or Space." };
  if (slot.action === "chat" && !chatCode(code)) return { error: "Choose a letter or number for Open Chat." };
  if (partnerActive && partnerCode(code)) return { error: "That arrow key controls the second local player." };
  if (slot.index >= bindingCount(slot.action)) return { error: "This action has one binding." };
  if (code === settings.bindings[slot.action][slot.index]) return { settings };
  const conflict = bindingActions.find(action => settings.bindings[action].includes(code));
  if (conflict) return { error: `${displayKey(code)} is already assigned to ${bindingLabels[conflict]}.` };
  const keys = settings.bindings[slot.action].map((current, index) => index === slot.index ? code : current);
  return { settings: { ...settings, bindings: { ...settings.bindings, [slot.action]: keys } } };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSettings(value: unknown): PlayerSettings | null {
  if (!record(value) || value.version !== STORAGE_VERSION || !record(value.settings)) return null;
  const { bindings, display } = value.settings;
  if (!record(bindings) || !record(display)) return null;
  const result = defaultSettings();
  const assigned = new Set<string>();
  for (const action of bindingActions) {
    const keys: unknown = bindings[action];
    // Added after the first saved version. Placed below, around the saved keys.
    if (action === "ability" && keys === undefined) continue;
    if (!Array.isArray(keys) || keys.length !== bindingCount(action) || !keys.every(validCode)) return null;
    for (const key of keys) {
      if (assigned.has(key) || (action === "chat" && !chatCode(key))) return null;
      assigned.add(key);
    }
    result.bindings[action] = keys;
  }
  if (bindings.ability === undefined) {
    result.bindings.ability = [["KeyE", "KeyQ", "KeyF", "KeyR", "KeyX", "KeyC", "KeyV", "KeyG", "KeyZ", "KeyB", "KeyY"].find(code => !assigned.has(code))!];
  }
  for (const setting of displaySettings) {
    const enabled = display[setting];
    // Added after the first saved version; keep those players' other choices.
    if (setting === "sound" && enabled === undefined) continue;
    if (typeof enabled !== "boolean") return null;
    result.display[setting] = enabled;
  }
  return result;
}

export function loadPlayerSettings(storage?: Pick<Storage, "getItem">): PlayerSettings {
  try {
    const saved = (storage ?? window.localStorage).getItem(STORAGE_KEY);
    if (saved !== null) return parseSettings(JSON.parse(saved)) ?? defaultSettings();
  } catch {
    // Storage can be inaccessible or contain invalid JSON.
  }
  return defaultSettings();
}

export function savePlayerSettings(settings: PlayerSettings, storage?: Pick<Storage, "setItem">): void {
  try {
    (storage ?? window.localStorage).setItem(STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, settings }));
  } catch {
    // Preferences remain active for this page if storage is unavailable.
  }
}

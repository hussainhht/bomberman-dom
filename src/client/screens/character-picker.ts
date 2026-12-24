import { button, div, span, type DeepReadonly, type ViewContext } from "Rel3c";
import {
  CHARACTER_APPEARANCES,
  CHARACTER_FULL_NAMES,
  CHARACTER_IDS,
  CHARACTER_LABELS,
  type CharacterId,
} from "../../shared/constants.js";
import type { RoomPlayerSummary } from "../session/lifecycle.js";
import "./character-picker.css";

export interface EntryCharacterPickerProps {
  preferredCharacterId: CharacterId;
}

export interface LobbyCharacterPickerProps {
  playerId: string | null;
  players: RoomPlayerSummary[];
  connectionStatus: string;
}

export function createEntryCharacterPicker<S extends EntryCharacterPickerProps>(
  context: ViewContext<S, any>,
  onSelect: (characterId: CharacterId) => void,
) {
  const { derive } = context;
  return div({ class: "character-picker character-picker-entry", role: "group", "aria-label": "Choose your character" },
    CHARACTER_IDS.map(characterId => {
      const appearance = CHARACTER_APPEARANCES[characterId];
      const fullName = CHARACTER_FULL_NAMES[characterId];
      return button({
        type: "button",
        class: derive(s => `character-option${s.preferredCharacterId === characterId ? " is-selected" : ""}`),
        "aria-pressed": derive(s => s.preferredCharacterId === characterId),
        "aria-label": fullName,
        title: fullName,
        onClick: () => onSelect(characterId),
      },
        span({ class: `character-portrait identity ${appearance}`, "aria-hidden": "true" }),
        span({ class: "character-name" }, CHARACTER_LABELS[characterId]),
      );
    }),
  );
}

export function createLobbyCharacterPicker<S extends LobbyCharacterPickerProps>(
  context: ViewContext<S, any>,
  onSelect: (characterId: CharacterId) => void,
  solo: boolean,
) {
  const { derive } = context;
  const ownerOf = (state: DeepReadonly<S>, characterId: CharacterId) =>
    state.players.find(player => player.characterId === characterId);
  // Bots hand their character over to anyone who wants it.
  const rivalOf = (state: DeepReadonly<S>, characterId: CharacterId) => {
    const owner = ownerOf(state, characterId);
    return owner && !solo && !owner.isBot && owner.id !== state.playerId ? owner : undefined;
  };

  return div({ class: "character-picker character-picker-lobby", role: "group", "aria-label": "Switch character" },
    span({ class: "character-picker-label" }, "Character"),
    div({ class: "character-picker-row" },
      CHARACTER_IDS.map(characterId => {
        const appearance = CHARACTER_APPEARANCES[characterId];
        const fullName = CHARACTER_FULL_NAMES[characterId];
        return button({
          type: "button",
          class: derive(s => {
            const owner = ownerOf(s, characterId);
            const selected = owner !== undefined && owner.id === s.playerId;
            return `character-option${selected ? " is-selected" : ""}${rivalOf(s, characterId) ? " is-taken" : ""}`;
          }),
          "aria-pressed": derive(s => ownerOf(s, characterId)?.id === s.playerId),
          disabled: derive(s => s.connectionStatus !== "open" || rivalOf(s, characterId) !== undefined),
          "aria-label": derive(s => {
            if (ownerOf(s, characterId)?.id === s.playerId) return `${fullName}, selected`;
            const rival = rivalOf(s, characterId);
            return rival ? `${fullName}, taken by ${rival.nickname}` : `Switch to ${fullName}`;
          }),
          title: derive(s => {
            const rival = rivalOf(s, characterId);
            return rival ? `${fullName} — Taken by ${rival.nickname}` : fullName;
          }),
          onClick: () => onSelect(characterId),
        },
          span({ class: `character-portrait identity ${appearance}`, "aria-hidden": "true" }),
          span({ class: "character-name" }, CHARACTER_LABELS[characterId]),
          span({ class: "character-badge" }, derive(s => {
            if (ownerOf(s, characterId)?.id === s.playerId) return "You";
            return rivalOf(s, characterId) ? "Taken" : "";
          })),
        );
      }),
    ),
  );
}

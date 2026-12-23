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
  localPlay: boolean,
) {
  const { derive } = context;
  const ownerOf = (state: DeepReadonly<S>, characterId: CharacterId) =>
    state.players.find(player => player.characterId === characterId);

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
            const taken = !localPlay && owner !== undefined && owner.id !== s.playerId;
            return `character-option${selected ? " is-selected" : ""}${taken ? " is-taken" : ""}`;
          }),
          "aria-pressed": derive(s => ownerOf(s, characterId)?.id === s.playerId),
          disabled: derive(s => {
            if (s.connectionStatus !== "open") return true;
            if (localPlay) return false;
            const owner = ownerOf(s, characterId);
            return owner !== undefined && owner.id !== s.playerId;
          }),
          "aria-label": derive(s => {
            const owner = ownerOf(s, characterId);
            if (owner?.id === s.playerId) return `${fullName}, selected`;
            if (!localPlay && owner) return `${fullName}, taken by ${owner.nickname}`;
            return `Switch to ${fullName}`;
          }),
          title: derive(s => {
            const owner = ownerOf(s, characterId);
            if (!localPlay && owner && owner.id !== s.playerId) return `${fullName} — Taken by ${owner.nickname}`;
            return fullName;
          }),
          onClick: () => onSelect(characterId),
        },
          span({ class: `character-portrait identity ${appearance}`, "aria-hidden": "true" }),
          span({ class: "character-name" }, CHARACTER_LABELS[characterId]),
          span({ class: "character-badge" }, derive(s => {
            const owner = ownerOf(s, characterId);
            if (owner?.id === s.playerId) return "You";
            if (!localPlay && owner) return "Taken";
            return "";
          })),
        );
      }),
    ),
  );
}

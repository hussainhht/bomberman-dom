import { CHARACTER_LABELS, MAX_PLAYERS, type CharacterId } from "./constants.js";
import { nicknameKey } from "./nickname.js";

/** A room always keeps one seat for a person. */
export const BOT_COUNTS = [0, 1, 2, 3] as const;
export type BotCount = (typeof BOT_COUNTS)[number];
export const isBotCount = (value: unknown): value is BotCount => BOT_COUNTS.some(count => count === value);

/** Hard plays to win. Easy wanders, notices bombs late and never hunts anyone. */
export const BOT_DIFFICULTIES = ["easy", "hard"] as const;
export type BotDifficulty = (typeof BOT_DIFFICULTIES)[number];
export const DEFAULT_BOT_DIFFICULTY: BotDifficulty = "hard";
export const isBotDifficulty = (value: unknown): value is BotDifficulty => BOT_DIFFICULTIES.some(level => level === value);

export const BOT_CHARACTER_ORDER: readonly CharacterId[] = [
  "saul_goodman",
  "jesse_s1",
  "tuco",
  "skyler_white",
  "gus_fring",
  "hank",
  "mike",
  "walter_white",
];

export interface Seat { id: string; nickname: string; characterId: string }

/**
 * Bots only take seats people leave empty, and give way on names and characters.
 * A bot that can stay as it is keeps its identity, so lobbies do not reshuffle.
 */
export function seatBots(people: readonly Seat[], current: readonly Seat[], wanted: number, newId: () => string): Seat[] {
  const count = Math.max(0, Math.min(wanted, MAX_PLAYERS - people.length));
  const characters = new Set(people.map(person => person.characterId));
  const names = new Set(people.map(person => nicknameKey(person.nickname)));
  const held = new Set(current.map(bot => bot.characterId));
  return Array.from({ length: count }, (_, index) => {
    const before = current[index];
    const characterId = before && !characters.has(before.characterId)
      ? before.characterId as CharacterId
      // Eight characters always cover four seats and three earlier bots.
      : BOT_CHARACTER_ORDER.find(id => !characters.has(id) && !held.has(id))!;
    characters.add(characterId);
    const base = `${CHARACTER_LABELS[characterId]} CPU`;
    let nickname = base;
    for (let suffix = 2; names.has(nicknameKey(nickname)); suffix++) nickname = `${base} ${suffix}`;
    return { id: before?.id ?? newId(), nickname, characterId };
  });
}

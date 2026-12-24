export const HELP_TOPICS = ["play", "controls", "modes", "characters", "powerups", "winning"] as const;
export type HelpTopic = (typeof HELP_TOPICS)[number];

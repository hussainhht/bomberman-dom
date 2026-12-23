import type { MatchState } from "../../game/match.js";
import { MAP_LABELS, type MapId } from "../../shared/constants.js";
import type { LobbyPositions } from "../../shared/protocol/lobby-movement.js";

type Speaker = { id: string; nickname: string; characterId: string };
type Scene = { match: MatchState } | { lobby: LobbyPositions };

const names: Record<string, RegExp> = {
  walter_white: /\b(?:walter|walt|heisenberg)\b|والتر|ولتر|هايزنبرغ|هايزنبيرغ/u,
  jesse_s1: /\b(?:jesse|jessie)\b|جيسي|جسي/u,
  mike: /\bmike\b|مايك/u,
  hank: /\bhank\b|هانك/u,
  gus_fring: /\b(?:gus|fring)\b|غاس|غوس|قاس|جاس|فرينغ/u,
  saul_goodman: /\b(?:saul|goodman|jimmy|mcgill|better call saul)\b|سول|ساول|سوول|جيمي|محامي/u,
  tuco: /\b(?:tuco|salamanca)\b|توكو|سالامانكا/u,
  skyler_white: /\b(?:skyler|skylar)\b|سكايلر|سكيلر/u,
};

// Only the human's submissions reach this function. Replies never trigger each other.
export function crewReply(text: string, bots: Speaker[], turn: number, scene: Scene, mapId: MapId) {
  const words = text.toLowerCase().normalize("NFD").replace(/[\p{M}ـ]/gu, "");
  const arabic = /\p{Script=Arabic}/u.test(words);
  const speaker = bots.find(bot => names[bot.characterId]?.test(words)) ?? bots[turn % bots.length];
  if (!speaker) return;
  const match = "match" in scene ? scene.match : undefined;
  const player = match?.players[speaker.id];
  const point = "lobby" in scene ? scene.lobby.positions[speaker.id] : player;
  const say = (ar: string, en: string) => ({ speaker, text: arabic ? ar : en });
  const line = (lines: [string, string][]) => say(...lines[turn % lines.length]!);

  if (/السلام عليكم|سلام عليكم/u.test(words)) return say("وعليكم السلام، حيّاك!", "Hey there!");
  if (/وينك|وينكم|وين انت|\bwhere\b/u.test(words) && point) {
    if (player?.eliminated) return say("طلعت من الجولة، أتابعكم الحين.", "I'm out. Spectating now.");
    if (!match) return point.y < 5.5 ? say("عند الكاونتر.", "By the counter.") : say("قريب من الطاولات.", "Near the tables.");
    const x = point.x / match.map.columns, y = point.y / match.map.rows;
    const horizontal = x < 0.33 ? ["يسار", "left"] : x > 0.67 ? ["يمين", "right"] : ["الوسط", "middle"];
    const vertical = y < 0.33 ? ["فوق", "top"] : y > 0.67 ? ["تحت", "bottom"] : ["في النص", "center"];
    return say(`أنا ${vertical[0]}، جهة ${horizontal[0]}.`, `I'm in the ${vertical[1]} ${horizontal[1]}.`);
  }
  if (/قلوب|قلب|حيات|\b(lives|hearts|hp)\b/u.test(words)) {
    const lives = player?.lives ?? 3;
    return say("❤️".repeat(lives) || "خلصت قلوبي!", lives ? `${lives} ${lives === 1 ? "life" : "lives"} left!` : "I'm out!");
  }
  if (/خريط|ماب|\b(map|arena)\b/u.test(words)) return say(`الخريطة؟ ${MAP_LABELS[mapId]}`, MAP_LABELS[mapId]);
  if (/شلون|شخبار|كيف حال|\bhow are you\b/u.test(words)) return say("بخير، إنت شخبارك؟", "Doing good! You?");
  if (/هلا|مرحبا|سلام|هاي|\b(hello|hi|hey|yo)\b/u.test(words)) return line([
    ["هلا والله! شخبارك؟", "Yo! What's up?"], ["يا هلا، نورت!", "Hey, good to see you!"], ["حياك معانا.", "Welcome to the crew."],
  ]);
  if (/جاهز|يلا|ستارت|ابدا|\b(ready|start|go)\b/u.test(words)) return match
    ? say("يلا نشوف منو آخر واحد بيبقى!", "Let's see who lasts!")
    : say("جاهزين، توكل على الله!", "Ready when you are!");
  if (/هههه|\b(lol|haha+|lmao)\b|😂/u.test(words)) return say("ههههه ضحكتني 😂", "Haha, fair 😂");
  if (/كفو|عاش|مبروك|\b(gg|nice|wp)\b/u.test(words)) return say("كفو عليك، لعبك حلو!", "GG, well played!");
  if (/قنبل|بوم|\bbombs?\b/u.test(words)) return say("خل لك مخرج قبل ما تحطها!", "Leave yourself a way out!");
  if (/محامي|قضية|\b(?:lawyer|sue|better call)\b/u.test(words)) return say("تحتاج محامي؟ Better Call Saul! ⚖️", "Need a lawyer? Better Call Saul! ⚖️");
  if (/ثلج|كرسمس|كريسمس|شتاء|\b(snow|christmas|xmas|winter|jingle)\b/u.test(words)) return say("❄️ الثلج نزل على الساحة! كل عام وأنت بخير!", "❄️ Snow's coming down — Merry Christmas!");
  if (match?.outcome) return say("نلعب جولة ثانية؟", "One more round?");
  return match ? line([
    ["سمعتك، عيني عليك!", "Got you in my sights!"], ["دير بالك من الزوايا.", "Watch those corners."], ["خلنا نشوف خطتك.", "Let's see your strategy."],
  ]) : line([
    ["أنا بانتظارك عند المطعم.", "I'm hanging out at the restaurant."], ["شنو رايك نصوّت لمغسلة السيارات أو السكراب؟", "How about voting for the Car Wash or Junkyard?"], ["خذ راحتك، إحنا جاهزين.", "Take your time. We're ready."],
  ]);
}

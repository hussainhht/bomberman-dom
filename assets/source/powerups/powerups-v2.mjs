// Breaking Bad–styled, self-explanatory floor power-up artwork (96x120 viewBox -> 192x240 PNG, 6x over 32x40 CSS frame).
// Thick cel-shaded outlines match the smooth top-down style in STYLE_GUIDE.md and abilities/*.svg.
const INK = "#15181e";

const defsBase = (id, glowA, glowB) => `
  <radialGradient id="g-${id}" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="${glowA}" stop-opacity=".55"/>
    <stop offset="62%" stop-color="${glowB}" stop-opacity=".22"/>
    <stop offset="100%" stop-color="${glowB}" stop-opacity="0"/>
  </radialGradient>`;

/** Ground shadow + glowing lab steel badge plate so every pickup pops cleanly on all 7 arenas. */
function groundPlate(id, rimColor, rimLight) {
  return `
    <ellipse cx="48" cy="103" rx="40" ry="12.5" fill="#0b0e12" opacity=".62"/>
    <ellipse cx="48" cy="99" rx="35" ry="11" fill="#232c36" stroke="${INK}" stroke-width="3.6"/>
    <ellipse cx="48" cy="96.5" rx="31" ry="8.5" fill="#323f4d" stroke="${rimColor}" stroke-width="2.6"/>
    <ellipse cx="48" cy="95.5" rx="22" ry="5" fill="${rimLight}" opacity=".35"/>
    <ellipse cx="48" cy="54" rx="43" ry="43" fill="url(#g-${id})"/>`;
}

/** Chunky vector "+1" badge (no system font reliance) with thick dark outline for instant readability. */
function plusOneBadge(bg, border, text = "#15181e", x = 51, y = 70) {
  return `
    <g transform="translate(${x} ${y})">
      <rect x="0" y="0" width="40" height="27" rx="9" fill="${bg}" stroke="${INK}" stroke-width="4.2"/>
      <rect x="3" y="2.5" width="34" height="8" rx="4" fill="${border}" opacity=".55"/>
      <!-- "+" -->
      <path d="M12.5 8.5V18.5M7.5 13.5H17.5" stroke="${text}" stroke-width="4.2" stroke-linecap="round"/>
      <!-- "1" -->
      <path d="M24 10.5L28 8.2V19.2M24.2 19.2H31.8" stroke="${text}" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    </g>`;
}

/** Shared smooth Breaking Bad bomb body used by both bomb-capacity skins. */
function bombBody() {
  return `
    <!-- Curved fuse -->
    <path d="M51 27C55 15 65 11 73 15" fill="none" stroke="${INK}" stroke-width="8.5" stroke-linecap="round"/>
    <path d="M51 27C55 15 65 11 73 15" fill="none" stroke="#d9c08d" stroke-width="4" stroke-linecap="round"/>
    <!-- Bright fuse spark -->
    <path d="M75 6L78 13L86 12L80 18L84 25L76 21L70 26L72 18L66 14L73 13Z" fill="#ff8c24" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
    <circle cx="75.5" cy="16" r="4.2" fill="#fff7cc"/>
    <!-- Brass collar -->
    <path d="M39 24L59 29L55.5 39L35.5 34Z" fill="#d9a43d" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M40.5 27.5L51 30.2L49.5 34.4L39 31.8Z" fill="#ffea99"/>
    <!-- Steel bomb orb -->
    <circle cx="44" cy="58" r="27.5" fill="#3e4b59" stroke="${INK}" stroke-width="4.6"/>
    <path d="M64.5 40A25 25 0 0 1 25 76A27.5 27.5 0 0 0 70 48A25 25 0 0 0 64.5 40Z" fill="#232c36"/>
    <!-- Hazard yellow stripe -->
    <path d="M18 61.5C30 68.5 58 68.5 70 61.5L68.3 70.5C56 76.5 32 76.5 19.7 70.5Z" fill="#ffc933" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round"/>
    <!-- Specular shine -->
    <path d="M26 50C27.5 41 34 35.5 42 34.5" stroke="#b8cad8" stroke-width="5.6" stroke-linecap="round" fill="none"/>
    <circle cx="26.5" cy="57" r="2.6" fill="#d5e2ec"/>`;
}

/** Faceted crystal chunk tucked beside the bomb (silver-white Fulminated Mercury or Blue Sky meth). */
function sideCrystal(light, mid, dark, shine) {
  return `
    <g transform="translate(4 44)">
      <path d="M12 4L24 14L26 32L14 40L3 30L5 13Z" fill="${mid}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M12 4L24 14L14 23L5 13Z" fill="${light}"/>
      <path d="M24 14L26 32L14 40L14 23Z" fill="${dark}"/>
      <path d="M10 11L15 16" stroke="${shine}" stroke-width="3" stroke-linecap="round"/>
      <!-- Sparkle glint -->
      <path d="M7 2L8.8 6.5L13.5 8L8.8 9.6L7 14L5.2 9.6L.5 8L5.2 6.5Z" fill="#ffffff" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>
    </g>`;
}

export const POWERUP_ART = {
  /** Default bomb capacity drop: Bomb + Fulminated Mercury crystal + bold "+1" badge. */
  fulminated_mercury: `
    <defs>${defsBase("fm", "#ffd84d", "#f59e0b")}</defs>
    ${groundPlate("fm", "#ffc933", "#fff4b8")}
    ${bombBody()}
    ${sideCrystal("#ffffff", "#dcecf7", "#8eb0c9", "#ffffff")}
    ${plusOneBadge("#ffc933", "#fff4b8", INK)}`,

  /** Alternate bomb capacity skin ("skin-meth"): Bomb + Blue Sky crystal + bold "+1" badge. */
  bomb_capacity: `
    <defs>${defsBase("bc", "#ffd84d", "#00f0ff")}</defs>
    ${groundPlate("bc", "#ffc933", "#fff4b8")}
    ${bombBody()}
    ${sideCrystal("#c4fcff", "#29d3ff", "#0277bd", "#ffffff")}
    ${plusOneBadge("#ffc933", "#fff4b8", INK)}`,

  /** Flame range (+1): 4-way expanding blast rays + Breaking Bad Chili-P pepper & flames + "+1" badge. */
  flame_range: `
    <defs>
      ${defsBase("fr", "#ff7a29", "#e63946")}
      <linearGradient id="fr-flame" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0%" stop-color="#ff4e1c"/>
        <stop offset="55%" stop-color="#ff991f"/>
        <stop offset="100%" stop-color="#fff28a"/>
      </linearGradient>
    </defs>
    ${groundPlate("fr", "#ff6a2c", "#ffd6a5")}
    <!-- 4-way blast expansion arrows behind the chili flame -->
    <g fill="#ffb732" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round">
      <path d="M48 6L59 20H52V31H44V20H37Z"/>
      <path d="M48 92L59 78H52V68H44V78H37Z"/>
      <path d="M5 49L19 38V45H30V53H19V60Z"/>
      <path d="M91 49L77 38V45H66V53H77V60Z"/>
    </g>
    <!-- Cel-shaded flame halo -->
    <path d="M48 16C57 26 70 35 70 54C70 69 60 79 48 79C36 79 26 69 26 54C26 39 36 30 39 22C42 27 45 22 48 16Z"
      fill="url(#fr-flame)" stroke="${INK}" stroke-width="4.2" stroke-linejoin="round"/>
    <path d="M48 31C54 39 60 45 60 56C60 65 55 71 48 71C41 71 36 65 36 56C36 47 43 40 48 31Z" fill="#fff3a1"/>
    <!-- Breaking Bad "Chili P" glossy red chili pepper -->
    <g transform="translate(26 24)">
      <!-- Green stem & calyx -->
      <path d="M29 6C34 2 40 3 42 7" fill="none" stroke="${INK}" stroke-width="6.4" stroke-linecap="round"/>
      <path d="M29 6C34 2 40 3 42 7" fill="none" stroke="#2ecc71" stroke-width="3" stroke-linecap="round"/>
      <path d="M22 10C26 6 33 7 35 13L29 19L20 15Z" fill="#27ae60" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/>
      <!-- Curved chili body -->
      <path d="M23 12C33 13 38 22 33 35C28 47 16 53 5 51C12 45 16 37 17 28C18 20 18 14 23 12Z"
        fill="#e63946" stroke="${INK}" stroke-width="4.2" stroke-linejoin="round"/>
      <path d="M26 17C29 22 28 31 23 38" fill="none" stroke="#ff9aa2" stroke-width="3.4" stroke-linecap="round"/>
      <!-- Chili-P sparkling crystal dust -->
      <circle cx="24" cy="27" r="2.2" fill="#fff7cc"/>
      <circle cx="19" cy="36" r="2" fill="#99f6ff"/>
      <circle cx="13" cy="44" r="1.8" fill="#fff7cc"/>
    </g>
    ${plusOneBadge("#ff6a2c", "#ffd6a5", "#ffffff")}`,

  /** Speed (+15%): Iconic Blue Sky meth crystal cluster + bright double-chevron speed boost streaks. */
  speed: `
    <defs>
      ${defsBase("sp", "#00f0ff", "#0284c7")}
      <linearGradient id="sp-bolt" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fff8c9"/>
        <stop offset="100%" stop-color="#ffc933"/>
      </linearGradient>
    </defs>
    ${groundPlate("sp", "#18bdf2", "#c4fcff")}
    <!-- Motion speed streaks behind the crystal -->
    <g stroke-linecap="round">
      <line x1="8" y1="36" x2="27" y2="36" stroke="${INK}" stroke-width="7.5"/>
      <line x1="8" y1="36" x2="27" y2="36" stroke="#7ef6ff" stroke-width="3.5"/>
      <line x1="4" y1="52" x2="24" y2="52" stroke="${INK}" stroke-width="7.5"/>
      <line x1="4" y1="52" x2="24" y2="52" stroke="#00f0ff" stroke-width="3.5"/>
      <line x1="11" y1="68" x2="28" y2="68" stroke="${INK}" stroke-width="7.5"/>
      <line x1="11" y1="68" x2="28" y2="68" stroke="#7ef6ff" stroke-width="3.5"/>
    </g>
    <!-- Main faceted Blue Sky crystal shard -->
    <g transform="translate(22 12)">
      <!-- Left small shard -->
      <path d="M12 28L22 22L26 56L14 64L5 52Z" fill="#0ea5e9" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M12 28L22 22L18 44L8 46Z" fill="#7ef6ff"/>
      <!-- Center tall Blue Sky crystal -->
      <path d="M31 2L48 16L46 62L30 74L16 62L18 18Z" fill="#18bdf2" stroke="${INK}" stroke-width="4.4" stroke-linejoin="round"/>
      <path d="M31 2L48 16L32 34L18 18Z" fill="#c4fcff"/>
      <path d="M48 16L46 62L30 74L32 34Z" fill="#0284c7"/>
      <path d="M18 18L32 34L30 74L16 62Z" fill="#38d9ff"/>
      <path d="M24 17L30 10L39 17" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <!-- Right shard -->
      <path d="M46 28L58 34L54 62L42 66L41 42Z" fill="#0284c7" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M46 28L58 34L48 48L41 42Z" fill="#5ce6ff"/>
      <!-- Sparkles -->
      <path d="M14 9L16 14.5L21.5 16.5L16 18.5L14 24L12 18.5L6.5 16.5L12 14.5Z" fill="#ffffff"/>
      <circle cx="51" cy="14" r="2.8" fill="#ffffff"/>
    </g>
    <!-- Unmistakable Speed badge: bold golden lightning + double chevron -->
    <g transform="translate(47 68)">
      <rect x="0" y="0" width="44" height="29" rx="9" fill="#0b3b52" stroke="${INK}" stroke-width="4.2"/>
      <rect x="3" y="2.5" width="38" height="24" rx="6.5" fill="none" stroke="#38d9ff" stroke-width="2.2"/>
      <!-- Double speed chevrons >> -->
      <path d="M10 8.5L19 14.5L10 20.5M23 8.5L32 14.5L23 20.5" fill="none" stroke="url(#sp-bolt)" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>
    </g>`,

  /** Poison trap: Breaking Bad toxic green round-bottom chemistry flask + skull + red slow-warning arrow. */
  poison: `
    <defs>
      ${defsBase("po", "#9be36f", "#4d7c0f")}
      <linearGradient id="po-liq" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#c4ff57"/>
        <stop offset="55%" stop-color="#6cc24a"/>
        <stop offset="100%" stop-color="#2f6b24"/>
      </linearGradient>
    </defs>
    ${groundPlate("po", "#9be36f", "#d9ff99")}
    <!-- Rising toxic fume puffs -->
    <g stroke="${INK}" stroke-width="3" fill="#b4f24b">
      <circle cx="34" cy="13" r="4.5"/>
      <circle cx="57" cy="10" r="5.5"/>
      <circle cx="66" cy="20" r="3.5"/>
    </g>
    <!-- Chemistry round-bottom boiling flask -->
    <g transform="translate(10 14)">
      <!-- Rubber lab stopper -->
      <path d="M23 4H43L40 16H26Z" fill="#3a434d" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
      <rect x="26" y="7" width="13" height="3.5" rx="1.5" fill="#6b7785"/>
      <!-- Glass neck & lip -->
      <rect x="20" y="13" width="26" height="7" rx="3.5" fill="#b7d4cc" stroke="${INK}" stroke-width="3.8"/>
      <path d="M24 20H42V32C53 36 60 46 60 57C60 71 48 80 33 80C18 80 6 71 6 57C6 46 13 36 24 32Z"
        fill="#273634" stroke="${INK}" stroke-width="4.4" stroke-linejoin="round"/>
      <!-- Glowing toxic green batch inside -->
      <path d="M11 53C19 49 27 56 35 53C44 49 51 54 55 53C56 67 46 75 33 75C20 75 10 67 11 53Z"
        fill="url(#po-liq)"/>
      <circle cx="23" cy="65" r="3.2" fill="#e8ffad"/>
      <circle cx="44" cy="60" r="2.4" fill="#e8ffad"/>
      <!-- Glass highlight -->
      <path d="M15 47C15 41 19 36 25 34" fill="none" stroke="#d8f5ee" stroke-width="3.6" stroke-linecap="round" opacity=".8"/>
      <!-- Bold skull warning emblem -->
      <g transform="translate(20 43)">
        <path d="M13 0C6 0 2 4.5 2 10.5C2 14 4 16.5 6.5 18V22H19.5V18C22 16.5 24 14 24 10.5C24 4.5 20 0 13 0Z"
          fill="#f4fde8" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
        <circle cx="9" cy="10.5" r="2.7" fill="${INK}"/>
        <circle cx="17" cy="10.5" r="2.7" fill="${INK}"/>
        <path d="M10.5 18V21.5M15.5 18V21.5" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
      </g>
    </g>
    <!-- Red caution downward-arrow badge: clearly signals TRAP / SLOW -->
    <g transform="translate(57 69)">
      <rect x="0" y="0" width="34" height="29" rx="9" fill="#d9383a" stroke="${INK}" stroke-width="4.2"/>
      <path d="M17 7V21M10.5 15L17 21.5L23.5 15" fill="none" stroke="#fff4d3" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    </g>`,
};

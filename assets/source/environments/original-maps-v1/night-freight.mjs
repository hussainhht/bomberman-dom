// Midnight Freight: a desert rail yard under a cold moon.
import { INK, at, box, circle, ellipse, line, outline, path, rect, ringPath, rng, wrapped } from "./lib.mjs";

function drum(x, y, r, body, dark, light) {
  const h = r * 0.62;
  return path(`M${x - r} ${y} v${h} a${r} ${r * 0.72} 0 0 0 ${2 * r} 0 v${-h}z`, dark, outline(3))
    + ellipse(x, y, r, r * 0.86, body, outline(3))
    + ellipse(x, y, r * 0.74, r * 0.62, "none", `stroke="${dark}" stroke-width="2.4"`)
    + path(`M${x - r * 0.6} ${y - r * 0.34} A${r * 0.8} ${r * 0.68} 0 0 1 ${x} ${y - r * 0.68}`, "none", `stroke="${light}" stroke-width="3" stroke-linecap="round"`)
    + circle(x + r * 0.34, y + r * 0.16, r * 0.15, INK);
}

const walls = [
  // Signal relay cabinet with a red lamp.
  box({ top: "#64749c", face: "#3a4568", light: "#cfdcff" })
    + rect(15, 12, 70, 44, "#53628a", `rx="4" stroke="#2c3556" stroke-width="2.4"`)
    + circle(50, 34, 21, "#ff4d4d", `opacity=".22"`) + circle(50, 34, 14, "#262d49", outline(3))
    + circle(50, 34, 9, "#ff4b45") + circle(47, 31, 3, "#ffd3c9")
    + [22, 78].map(x => circle(x, 19, 2.4, "#aebbe0") + circle(x, 49, 2.4, "#aebbe0")).join("")
    + [77, 82, 87].map(y => rect(16, y, 38, 2.6, "#1d2440")).join("")
    + path("M62 76h24v14h-24z", "#f2c230") + path("M62 90l9-14h7l-9 14z M78 90l8-12v12z", INK),
  // Tank vessel on a cradle.
  rect(9, 60, 82, 34, "#28304f", `rx="6" ${outline(3.4)}`)
    + rect(4, 8, 92, 72, "#8d99ba", `rx="30" ${outline(3.4)}`)
    + path("M6 46h88v6a28 28 0 0 1-28 26H34A28 28 0 0 1 6 52z", "#5b678e")
    + path("M16 30 Q22 15 40 14 H66", "none", `stroke="#f0f5ff" stroke-width="5" stroke-linecap="round" opacity=".8"`)
    + rect(25, 9.5, 7, 69, "#3b456b") + rect(68, 9.5, 7, 69, "#3b456b")
    + circle(50, 36, 14, "#a9b5d4", outline(3)) + circle(50, 36, 7, "#4b567c") + line(43, 36, 57, 36, "#dfe7ff", 2.6)
    + path("M50 57l9 9-9 9-9-9z", "#f2c230", outline(2.4)),
  // Concrete footing with a crossing sign.
  box({ top: "#737c98", face: "#454d6b", light: "#dfe6fb" })
    + circle(50, 37, 27, "#5b6482", `stroke="#363e5a" stroke-width="2.6"`)
    + `<g transform="translate(50 37)">` + [42, -42].map(a => `<g transform="rotate(${a})">${rect(-28, -6, 56, 12, "#f4f1e4", `rx="2" ${outline(2.8)}`)}${rect(-23, -2, 12, 4, "#d5423f")}${rect(11, -2, 12, 4, "#d5423f")}</g>`).join("") + "</g>"
    + circle(50, 37, 3.4, INK)
    + [18, 34, 50, 66].map(x => path(`M${x} 90l8-15h8l-8 15z`, "#f2c230")).join(""),
];

const blocks = [
  // Four strapped chemical drums.
  rect(6, 78, 88, 16, "#6f4d2f", `rx="3" ${outline(3)}`) + drum(29, 27, 21, "#3fa6ee", "#1f66ad", "#c4ecff") + drum(71, 27, 21, "#3fa6ee", "#1f66ad", "#c4ecff")
    + drum(29, 61, 21, "#4fb5f5", "#2470ba", "#d5f2ff") + drum(71, 61, 21, "#4fb5f5", "#2470ba", "#d5f2ff")
    + path("M50 34l10 10-10 10-10-10z", "#ffd23f", outline(2.6)) + rect(48.6, 39, 2.8, 6, INK) + circle(50, 48.4, 1.6, INK),
  // Pine crate with steel corners.
  box({ top: "#d9a45f", face: "#a26d35", light: "#ffe7bb", front: 25, r: 5 })
    + [20, 36, 52].map(y => line(9, y, 91, y, "#9c6930", 2.4)).join("")
    + path("M10 10L90 64", "none", `stroke="#b97f41" stroke-width="10"`) + path("M10 10L90 64", "none", `stroke="#e7bb7a" stroke-width="5"`)
    + [[7, 6], [77, 6], [7, 53], [77, 53]].map(([x, y]) => rect(x, y, 16, 15, "#7b87aa", `rx="2" ${outline(2.2)}`) + circle(x + 8, y + 7.5, 2, "#dfe7ff")).join("")
    + [30, 50, 70].map(x => line(x, 76, x, 92, "#74481f", 2.4)).join(""),
  // Cargo under a tied tarp.
  path("M10 22 Q12 6 30 8 Q50 2 71 8 Q90 7 91 24 L95 84 Q80 97 50 93 Q19 97 5 84Z", "#e8833a", outline(3.4))
    + path("M8 68 Q30 76 50 70 Q72 77 93 68 L95 84 Q80 97 50 93 Q19 97 5 84Z", "#b0561f")
    + path("M22 18 Q32 34 27 62 M52 12 Q46 34 54 66 M79 20 Q70 36 76 64", "none", `stroke="#c1642a" stroke-width="3.4" stroke-linecap="round"`)
    + path("M17 24 Q20 14 34 14", "none", `stroke="#ffd0a0" stroke-width="4" stroke-linecap="round"`)
    + path("M7 44 Q50 54 93 44 M36 7 Q30 50 34 93 M66 7 Q72 50 66 93", "none", `stroke="${INK}" stroke-width="5.4"`)
    + path("M7 44 Q50 54 93 44 M36 7 Q30 50 34 93 M66 7 Q72 50 66 93", "none", `stroke="#f3e3bd" stroke-width="2.6"`),
];

/** 2 x 2 cells. The track runs along the open rows, gravel fills the rows between. */
function floor() {
  const random = rng(41);
  let out = rect(0, 0, 200, 200, "#3a4266") + rect(0, 6, 200, 88, "#343b5d");
  for (let i = 0; i < 230; i++) {
    const x = random() * 200, y = random() * 200, r = 1.2 + random() * 2.6, tone = ["#454e76", "#30375a", "#4c5680", "#2f3556"][i % 4];
    const squash = 0.7 + random() * 0.3;
    out += wrapped(200, x, y, 5, (a, b) => ellipse(a.toFixed(1), b.toFixed(1), r.toFixed(1), (r * squash).toFixed(1), tone));
  }
  for (let x = 12.5; x < 200; x += 25) {
    out += rect(x - 6, 19, 12, 64, "#4a3f52", `rx="2"`) + rect(x - 6, 19, 12, 3, "#655670", `rx="1.5"`) + circle(x, 33, 1.7, "#2a2338") + circle(x, 69, 1.7, "#2a2338");
  }
  for (const y of [33, 69]) out += rect(0, y - 2.2, 200, 7, "#22283f") + rect(0, y - 3, 200, 4.4, "#7c89b4") + rect(0, y - 3, 200, 1.4, "#a5b2dc");
  // Dry weeds in the gravel rows.
  for (const [x, y] of [[36, 142], [150, 171]]) out += [-34, -8, 20].map(a => line(x, y, x + Math.sin(a / 57) * 10, y - 9, "#5d6a63", 1.8)).join("");
  return out;
}

function ballast(cols, rows, seed) {
  const random = rng(seed), w = cols * 100, h = rows * 100;
  let out = "";
  for (let i = 0; i < (cols + rows) * 34; i++) {
    const side = Math.floor(random() * 4), t = random(), d = random() * 96 + 2;
    const [x, y] = side === 0 ? [t * w, d] : side === 1 ? [t * w, h - d] : side === 2 ? [d, t * h] : [w - d, t * h];
    out += ellipse(x.toFixed(1), y.toFixed(1), (1.4 + random() * 2.6).toFixed(1), (1.2 + random() * 1.8).toFixed(1), ["#2b3151", "#1a1e35", "#353c60"][i % 3]);
  }
  return out;
}

function tunnel(flipX, flipY) {
  const rock = "M0 0H100V18 Q104 34 98 50 Q104 74 92 92 Q74 104 50 98 Q28 104 0 100Z";
  return `<g transform="translate(${flipX ? 100 : 0} ${flipY ? 100 : 0}) scale(${flipX ? -1 : 1} ${flipY ? -1 : 1})">`
    + path(rock, "#4b4664", outline(4))
    + path("M8 8H84 Q70 22 78 40 Q60 44 62 64 Q44 62 42 80 Q22 74 8 84Z", "#645d80")
    + path("M10 10H60 Q44 24 48 36 Q28 38 28 56 Q16 54 10 62Z", "#7c749a")
    + path("M100 22 Q76 24 76 50 Q76 76 100 78Z", "#0b0d18", outline(3))
    + path("M22 100 Q24 78 50 78 Q76 78 78 100Z", "#0b0d18", outline(3))
    + path("M100 16 Q68 20 69 50 Q68 80 100 84", "none", `stroke="#99a2c4" stroke-width="5" stroke-dasharray="9 3"`)
    + path("M16 100 Q20 71 50 71 Q80 71 84 100", "none", `stroke="#99a2c4" stroke-width="5" stroke-dasharray="9 3"`) + "</g>";
}

function frame(cols, rows) {
  const w = cols * 100, h = rows * 100;
  let out = path(ringPath(cols, rows), "#22273f", `fill-rule="evenodd"`) + ballast(cols, rows, 7);
  for (let x = 112; x < w - 100; x += 25) for (const y of [0, h - 100]) out += rect(x - 6.5, y + 14, 13, 66, "#53435a", `rx="2" stroke="${INK}" stroke-width="1.6"`) + rect(x - 5, y + 15.5, 10, 3, "#75617c");
  for (let y = 112; y < h - 100; y += 25) for (const x of [0, w - 100]) out += rect(x + 17, y - 6.5, 66, 13, "#53435a", `rx="2" stroke="${INK}" stroke-width="1.6"`) + rect(x + 18.5, y - 5, 63, 3, "#75617c");
  for (const y of [0, h - 100]) for (const o of [29, 65]) out += rect(90, y + o - 2, w - 180, 9, "#12152a") + rect(90, y + o - 3, w - 180, 6, "#93a0c9") + rect(90, y + o - 3, w - 180, 2, "#dbe5ff");
  for (const x of [0, w - 100]) for (const o of [32, 68]) out += rect(x + o - 3, 90, 8, h - 180, "#12152a") + rect(x + o - 3, 90, 6, h - 180, "#93a0c9") + rect(x + o - 3, 90, 2, h - 180, "#dbe5ff");
  // Retaining kerb around the yard.
  out += path(`M94 94H${w - 94}V${h - 94}H94Z M100 100V${h - 100}H${w - 100}V100Z`, "#808bb0", `fill-rule="evenodd" stroke="${INK}" stroke-width="2"`)
    + path(`M100 100H${w - 100}V108H100Z`, "#0b0d18", `opacity=".5"`);
  out += tunnel(false, false) + at(w - 100, 0, tunnel(true, false)) + at(0, h - 100, tunnel(false, true)) + at(w - 100, h - 100, tunnel(true, true));
  // Lamp posts along the sides, warm against the blue.
  for (let y = 250; y < h - 150; y += 200) for (const x of [9, w - 9]) out += circle(x, y, 26, "#ffb84d", `opacity=".13"`) + circle(x, y, 14, "#ffc766", `opacity=".25"`) + circle(x, y, 6.5, "#fff0bf", outline(2.4));
  return out + rect(2, 2, w - 4, h - 4, "none", `rx="8" stroke="${INK}" stroke-width="4"`);
}

/** Two cells of plain track, used only where no frame fits. */
function border() {
  let out = rect(0, 0, 200, 200, "#252b47");
  const random = rng(5);
  for (let i = 0; i < 160; i++) {
    const x = random() * 200, y = random() * 200;
    out += wrapped(200, x, y, 4, (a, b) => ellipse(a.toFixed(1), b.toFixed(1), 2.6, 1.9, ["#2f3659", "#1c2139", "#3a4269"][i % 3]));
  }
  return out;
}

/** Locomotive and four tank wagons heading right: 700 x 100. */
function train() {
  const wagon = (x, tone, shade, stripe) => rect(x - 9, 45, 18, 7, "#0d101d") + rect(x, 13, 118, 72, "#11152a", `rx="8" opacity=".55"`)
    + rect(x + 2, 14, 116, 64, tone, `rx="26" ${outline(3.4)}`) + path(`M${x + 4} 50h112v3a24 24 0 0 1-24 23.300h-64A24 24 0 0 1 ${x + 4} 53z`, shade)
    + path(`M${x + 17} 34 Q${x + 22} 21 ${x + 36} 20 H${x + 88}`, "none", `stroke="#fff" stroke-width="4.4" stroke-linecap="round" opacity=".6"`)
    + rect(x + 50, 15.600, 20, 60.800, stripe) + circle(x + 60, 40, 12, tone, outline(3)) + circle(x + 60, 40, 5.500, shade)
    + [26, 94].map(o => rect(x + o - 2.5, 15.600, 5, 60.800, INK, `opacity=".4"`)).join("");
  return wagon(6, "#d7deee", "#8d98b8", "#3fa6ee") + wagon(136, "#c7cfe3", "#808bab", "#3fa6ee") + wagon(266, "#d7deee", "#8d98b8", "#f2c230") + wagon(396, "#c7cfe3", "#808bab", "#3fa6ee")
    + rect(517, 45, 18, 7, "#0d101d") + path("M530 14 H650 Q692 16 694 46 Q692 78 650 80 H530 Q524 80 524 74 V20 Q524 14 530 14Z", "#d5473f", outline(3.4))
    + path("M526 58 H691 Q684 78 650 78 H530 Q526 78 526 74Z", "#8f2a2c") + rect(540, 24, 44, 40, "#2a2f4a", `rx="4" ${outline(2.6)}`)
    + [30, 38, 46, 54].map(y => line(546, y, 578, y, "#64719a", 2.6)).join("") + rect(594, 14.500, 12, 64, "#f2c230")
    + path("M622 24 H646 Q664 28 666 46 Q664 62 646 65 H622Z", "#9fd4ff", outline(2.8)) + path("M628 29 H644 Q654 32 657 39", "none", `stroke="#fff" stroke-width="3.4" stroke-linecap="round"`)
    + circle(684, 32, 5, "#fff5c4", outline(2)) + circle(684, 61, 5, "#fff5c4", outline(2));
}

export default { id: "night_freight", walls, blocks, floor, floorCells: 2, border, frame,
  extras: { train: { width: 700, height: 100, body: train(), scale: 1.6 } },
  previewMood: `<radialGradient id="mood" cx=".72" cy=".1" r="1"><stop offset="0" stop-color="#a9c4ff" stop-opacity=".28"/><stop offset=".6" stop-color="#101635" stop-opacity=".12"/><stop offset="1" stop-color="#070a1c" stop-opacity=".6"/></radialGradient>`,
  previewTop: at(-95, 0, train()) };

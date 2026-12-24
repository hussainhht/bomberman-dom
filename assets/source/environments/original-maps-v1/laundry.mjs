// The Laundry: a spotless wash house with somebody else's overalls on the rail.
import { INK, at, box, circle, ellipse, line, outline, path, rect, ringPath } from "./lib.mjs";

const walls = [
  // Front-loading washer.
  box({ top: "#94506a", face: "#6b3049", light: "#ffd6e4", front: 58 })
    + rect(14, 11, 72, 18, "#7b3d56", `rx="3" stroke="#512338" stroke-width="2.2"`) + rect(20, 15, 26, 10, "#1e2a30", `rx="2"`) + rect(23, 18, 13, 4, "#6df0c2") + circle(62, 20, 5.500, "#f3e6da", outline(2)) + circle(77, 20, 4, "#ffc845", outline(1.8))
    + circle(50, 65, 25, "#e7e4e6", outline(3.2)) + circle(50, 65, 18.500, "#2c4d6b", outline(2.6))
    + path("M32.500 67 Q41 58 50 66 T67.500 64 A18 18 0 0 1 32.500 67Z", "#7fd0ec") + path("M37 73 Q46 64 60 74 Q50 83 37 73Z", "#f4d03f") + path("M37 57 Q42 50 51 50", "none", `stroke="#fff" stroke-width="3.4" stroke-linecap="round" opacity=".85"`),
  // Boiler with a pressure gauge.
  box({ top: "#8a8f98", face: "#565b66", light: "#fff" })
    + circle(50, 35, 28, "#b36a3e", outline(3.2)) + circle(50, 35, 21, "#d98a55") + path("M33 30 Q37 18 50 17", "none", `stroke="#ffd9b8" stroke-width="4" stroke-linecap="round"`)
    + circle(50, 35, 12, "#fbf7ee", outline(2.8)) + line(50, 35, 57, 29, "#d23f3f", 3) + circle(50, 35, 2.4, INK)
    + [[17, 14], [83, 14], [17, 56], [83, 56]].map(([x, y]) => circle(x, y, 3.4, "#d5d9e0", outline(1.8))).join("")
    + rect(14, 76, 72, 6, "#b36a3e", `rx="3" ${outline(2)}`) + circle(32, 79, 5.500, "#d23f3f", outline(2)) + circle(68, 79, 5.500, "#d23f3f", outline(2)),
  // Steam press.
  box({ top: "#5f6f7d", face: "#3d4a56", light: "#e9f7ff" })
    + rect(11, 18, 78, 34, "#f0e4cf", `rx="13" ${outline(3)}`) + path("M17 38 Q50 47 83 38 V43 Q74 51 50 51 Q26 51 17 43Z", "#cdbc9c")
    + path("M20 26 H60 Q72 27 76 34 Q60 38 20 37Z", "#c9d3dc", outline(2.8)) + path("M24 29 H56", "none", `stroke="#fff" stroke-width="2.8" stroke-linecap="round"`)
    + rect(42, 9, 16, 12, "#d23f3f", `rx="4" ${outline(2.6)}`) + [24, 36, 48].map(x => circle(x, 82, 3.4, "#ffc845", outline(1.6))).join("") + rect(60, 77, 24, 10, "#1e2a30", `rx="2"`) + rect(63, 80, 10, 4, "#6df0c2"),
];

const wheel = x => circle(x, 91, 5.500, "#2b2e36", outline(2.2)) + circle(x, 91, 1.800, "#cfd5dd");
const blocks = [
  // Canvas cart heaped with yellow overalls.
  wheel(20) + wheel(80) + path("M7 34 H93 L87 88 Q50 93 13 88Z", "#5f8fc4", outline(3.4)) + path("M10 56 H90 L87 88 Q50 93 13 88Z", "#4171a5") + [30, 50, 70].map(x => line(x, 62, x, 86, "#34608f", 2.2)).join("")
    + path("M8 40 Q5 20 24 18 Q32 5 49 10 Q66 3 76 17 Q96 20 92 40 Q72 52 50 50 Q26 52 8 40Z", "#ffd53d", outline(3.4))
    + path("M24 20 Q34 28 30 44 M50 12 Q46 28 56 46 M74 20 Q66 30 74 43", "none", `stroke="#c9960f" stroke-width="3" stroke-linecap="round"`) + path("M17 30 Q20 22 29 21 M56 15 Q62 13 68 16", "none", `stroke="#fff6c4" stroke-width="3.6" stroke-linecap="round"`)
    + rect(5, 47, 90, 8, "#e6ebf0", `rx="4" ${outline(2.6)}`),
  // Folded linen, tied with twine.
  [["#e96f62", "#b34840", 72], ["#fff8ea", "#cfc2aa", 57], ["#62c4a4", "#3d8f76", 42]].map(([top, side, y]) => rect(7, y - 18, 86, 38, side, `rx="9" ${outline(3)}`) + rect(7, y - 18, 86, 30, top, `rx="9"`)).join("")
    + rect(8, 6, 84, 44, "#fffdf5", `rx="9" ${outline(3)}`) + path("M14 26 Q50 32 86 26", "none", `stroke="#ddd1ba" stroke-width="3"`) + path("M16 13 H46", "none", `stroke="#fff" stroke-width="4" stroke-linecap="round"`)
    + rect(47, 6, 6, 86, "#a5713a", outline(1.6)) + rect(8, 24, 84, 6, "#a5713a", outline(1.6)) + path("M50 27 Q34 12 32 24 Q36 32 50 27 Q66 12 68 24 Q64 32 50 27Z", "#c98d4e", outline(2.2)),
  // Wicker basket with a gas mask among the sheets.
  path("M8 34 H92 L86 90 Q50 97 14 90Z", "#c58a45", outline(3.4))
    + [48, 62, 76].map((y, r) => [0, 1, 2, 3, 4, 5].map(c => rect(13 + c * 12.800 + (r % 2 ? 3 : 0), y, 9, 8, r % 2 ? "#e2ad66" : "#a06a2d", `rx="2"`)).join("")).join("")
    + ellipse(50, 32, 44, 24, "#e2ad66", outline(3.4)) + ellipse(50, 32, 36, 18, "#5a3a1a")
    + path("M15 33 Q18 16 38 18 Q50 10 62 18 Q82 17 85 33 Q70 48 50 47 Q28 48 15 33Z", "#fffaf0", outline(2.8)) + path("M28 24 Q36 30 34 42 M66 22 Q62 32 68 42", "none", `stroke="#d9ccb4" stroke-width="2.6" stroke-linecap="round"`)
    + path("M36 21 Q50 13 64 21 Q66 34 58 42 H42 Q34 34 36 21Z", "#59616e", outline(2.8)) + path("M40 23 Q50 18 60 23 V29 Q50 32 40 29Z", "#b9e6f2", outline(2))
    + circle(38, 39, 7.500, "#e85f93", outline(2.6)) + circle(62, 39, 7.500, "#e85f93", outline(2.6)) + circle(38, 39, 3, "#ffc0d8") + circle(62, 39, 3, "#ffc0d8"),
];

/** 2 x 2 cells of cream tile with coral diamonds at every second joint. */
function floor() {
  let out = "";
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    out += rect(x * 50, y * 50, 50, 50, (x + y) % 2 ? "#cbbfb0" : "#dbd1c3") + path(`M${x * 50 + 5} ${y * 50 + 44}V${y * 50 + 5}H${x * 50 + 44}`, "none", `stroke="#f0e8dc" stroke-width="1.800" opacity=".7"`);
  }
  for (const v of [0, 50, 100, 150, 200]) out += rect(v - 1, 0, 2, 200, "#b0a392") + rect(0, v - 1, 200, 2, "#b0a392");
  for (const x of [0, 100, 200]) for (const y of [0, 100, 200]) out += path(`M${x} ${y - 9}L${x + 9} ${y}L${x} ${y + 9}L${x - 9} ${y}Z`, "#c47f70", `stroke="#a3685b" stroke-width="1.6"`);
  return out;
}

function tiles(w, h) {
  let out = rect(0, 0, w, h, "#c75c4f");
  for (let y = 0; y < h; y += 25) for (let x = (y / 25) % 2 ? -25 : 0; x < w; x += 50) {
    const left = Math.max(0, x + 1.4), right = Math.min(w, x + 48.6);
    if (right > left) out += rect(left, y + 1.4, right - left, 22.200, (x + y) % 100 ? "#dd7264" : "#d66b5d", `rx="2"`) + rect(left + 2, y + 3, Math.max(0, right - left - 4), 2, "#f39b8c", `rx="1"`);
  }
  return out;
}

const hub = `${circle(50, 50, 38, "#3b444f", outline(3.6))}${circle(50, 50, 30, "#6b7887")}${[0, 45, 90, 135].map(a => `<g transform="rotate(${a} 50 50)">${rect(16, 45, 68, 10, "#3b444f", `rx="4"`)}</g>`).join("")}${circle(50, 50, 13, "#ffc845", outline(3))}${circle(46, 46, 4, "#fff2c0")}`;

function frame(cols, rows) {
  const w = cols * 100, h = rows * 100;
  let out = tiles(w, 100) + at(0, h - 100, tiles(w, 100)) + at(0, 100, tiles(100, h - 200)) + at(w - 100, 100, tiles(100, h - 200));
  // The garment rail. The clothes themselves move, so they are a separate image.
  for (const y of [0, h - 100]) out += rect(50, y + 15, w - 100, 13, "#39424d", outline(2.6)) + rect(50, y + 16.500, w - 100, 3.4, "#aeb9c5") + Array.from({ length: cols - 2 }, (_, c) => circle(c * 100 + 150, y + 21.500, 4, "#ffc845", outline(1.6))).join("");
  // Steam pipes with valves on both sides.
  for (const x of [0, w - 100]) {
    for (const [o, tone, shine] of [[28, "#b9733f", "#f0b27a"], [58, "#8d97a3", "#e3e9ef"]]) out += rect(x + o, 90, 16, h - 180, tone, outline(2.8)) + rect(x + o + 3, 92, 3.4, h - 184, shine);
    for (let y = 250; y < h - 150; y += 200) out += rect(x + 24, y - 7, 24, 14, "#8e5327", `rx="3" ${outline(2.4)}`) + circle(x + 66, y, 15, "#d23f3f", outline(3)) + circle(x + 66, y, 9, "#c75c4f") + line(x + 54, y, x + 78, y, "#8f2424", 3) + line(x + 66, y - 12, x + 66, y + 12, "#8f2424", 3) + circle(x + 66, y, 3.4, "#ffd9d2");
  }
  for (const x of [0, w - 100]) for (const y of [0, h - 100]) out += rect(x + 4, y + 4, 92, 92, "#f3e8d6", `rx="10" ${outline(3.4)}`) + at(x, y, hub);
  out += path(`M94 94H${w - 94}V${h - 94}H94Z M100 100V${h - 100}H${w - 100}V100Z`, "#fff4e2", `fill-rule="evenodd" stroke="${INK}" stroke-width="2"`) + path(`M100 100H${w - 100}V108H100Z`, "#3a251e", `opacity=".38"`);
  return out + rect(2, 2, w - 4, h - 4, "none", `rx="8" stroke="${INK}" stroke-width="4"`);
}

function garment(kind) {
  const hook = path("M0 -22 V-29 Q0 -34 5 -33", "none", `stroke="${INK}" stroke-width="3" stroke-linecap="round"`) + path("M-16 -14 L0 -22 L16 -14", "none", `stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"`);
  if (kind === "suit") return hook
    + path("M-9 -18 H9 L27 -9 L33 17 L23 20 L18 4 V20 L17 45 H4 L0 26 L-4 45 H-17 L-18 20 V4 L-23 20 L-33 17 L-27 -9Z", "#ffd53d", outline(2.8))
    + path("M9 -18 L27 -9 L33 17 L23 20 L18 4 V20 L17 45 H9 Q14 12 9 -18Z", "#e0ab1c") + line(0, -16, 0, 22, "#a97b08", 2.2) + path("M-9 -18 Q0 -8 9 -18 Q0 -24 -9 -18Z", "#fff0a6", outline(2)) + rect(-14, -4, 9, 8, "#e0ab1c", `rx="1.500"`);
  const [tone, shade] = kind === "shirt" ? ["#7fc7dd", "#4f97ae"] : ["#fffaf0", "#d8ccb6"];
  return hook + path("M-10 -17 L-25 -8 L-29 10 L-18 13 L-17 34 H17 L18 13 L29 10 L25 -8 L10 -17 Q0 -9 -10 -17Z", tone, outline(2.8)) + path("M10 -17 L25 -8 L29 10 L18 13 L17 34 H7 Q12 8 10 -17Z", shade) + line(0, -8, 0, 32, shade, 2);
}

/** Six clothes hangers, 100 units apart. The strip repeats every 600 units. */
const garments = () => ["suit", "shirt", "suit", "coat", "suit", "coat"].map((kind, i) => at(50 + i * 100, 52, garment(kind))).join("");

export default { id: "laundry", walls, blocks, floor, floorCells: 2, border: () => tiles(200, 200), frame,
  extras: { garments: { width: 600, height: 100, body: garments(), scale: 2 } },
  previewMood: `<radialGradient id="mood" cx=".3" cy=".2" r="1.1"><stop offset="0" stop-color="#fff6dc" stop-opacity=".3"/><stop offset=".6" stop-color="#5a2a30" stop-opacity=".05"/><stop offset="1" stop-color="#2c1018" stop-opacity=".5"/></radialGradient>`,
  previewTop: at(20, 0, garments()) };

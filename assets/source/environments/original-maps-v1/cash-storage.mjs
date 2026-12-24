// The Money Stash: a rented storage unit where the floor itself is money.
import { INK, at, box, circle, ellipse, line, note, outline, path, rect, ringPath, rng } from "./lib.mjs";

const PAPER = "#b9e2ae", EDGE = "#5c9a63", GREEN = "#3f7d4d";

function bundle(x, y, w, h, tone = PAPER, side = EDGE) {
  return rect(x, y, w, h + 6, side, `rx="2" ${outline(2.4)}`) + [2, 4].map(o => line(x + 3, y + h + o, x + w - 3, y + h + o, "#d9f0cd", 0.9)).join("")
    + rect(x, y, w, h, tone, `rx="2" ${outline(2)}`) + at(x + w / 2, y + h / 2, note(w - 5, h - 4, tone, GREEN))
    + rect(x + w / 2 - 4.5, y, 9, h + 5, "#fff4d2", `stroke="#b99b55" stroke-width="1.2"`);
}

const walls = [
  // Safe with a wheel on top.
  box({ top: "#4b4a58", face: "#2d2c38", light: "#f7dfa1" })
    + rect(13, 11, 74, 47, "#5d5c6c", `rx="5" stroke="#d9a93c" stroke-width="3"`)
    + circle(50, 34.500, 20, "#393846", outline(3)) + [0, 45, 90, 135].map(a => `<g transform="rotate(${a} 50 34.500)">${line(33, 34.500, 67, 34.500, "#f0c24d", 4.4)}${circle(33, 34.500, 3.2, "#ffe49a")}${circle(67, 34.500, 3.2, "#ffe49a")}</g>`).join("")
    + circle(50, 34.500, 8, "#d9a93c", outline(2.6)) + circle(48, 32.500, 2.6, "#fff3c4")
    + rect(17, 76, 15, 11, "#d9a93c", `rx="2" ${outline(2)}`) + rect(68, 76, 15, 11, "#d9a93c", `rx="2" ${outline(2)}`) + rect(39, 78, 22, 5, "#17161f", `rx="2"`),
  // Deposit boxes with one glowing keypad.
  box({ top: "#7b6a4c", face: "#4b3f2d", light: "#ffe7b0", front: 40 })
    + rect(13, 10, 74, 34, "#8d7a57", `rx="4" stroke="#55472f" stroke-width="2.4"`)
    + rect(34, 16, 32, 22, "#22242c", `rx="3" ${outline(2.4)}`) + rect(38, 20, 24, 6, "#58f2ff")
    + [40, 48, 56].map(x => rect(x, 29.500, 5, 5, "#a8b2bb", `rx="1"`)).join("")
    + [0, 1].flatMap(r => [0, 1, 2, 3].map(c => rect(11 + c * 20, 60 + r * 16, 17, 13, "#b0935b", `rx="1.500" ${outline(2)}`) + circle(19.500 + c * 20, 66.500 + r * 16, 2, INK))).join(""),
  // Concrete column with a watching camera.
  box({ top: "#8c8a84", face: "#5a5853", light: "#ffffff" })
    + rect(17, 13, 66, 43, "#75736d", `rx="5" stroke="#4d4b46" stroke-width="2.4"`)
    + `<g transform="rotate(-24 50 35)">${rect(27, 24, 40, 22, "#ece9df", `rx="5" ${outline(3)}`)}${rect(27, 38, 40, 8, "#b8b4a8", `rx="3"`)}${rect(64, 26, 10, 18, "#23242c", `rx="3" ${outline(2.6)}`)}${circle(34, 31, 2.8, "#ff4b45")}</g>`
    + [16, 34, 52, 70].map(x => path(`M${x} 90l7-14h8l-7 14z`, "#f28a2e")).join(""),
];

const blocks = [
  // Cash pallet under stretch wrap.
  rect(6, 76, 88, 18, "#a87443", `rx="2" ${outline(3)}`) + [24, 50, 76].map(x => rect(x - 5, 84, 10, 9, "#5d3c20")).join("")
    + rect(9, 8, 82, 72, EDGE, `rx="4" ${outline(3.2)}`)
    + [0, 1, 2].map(r => [0, 1].map(c => bundle(12 + c * 39, 11 + r * 21, 37, 14.500)).join("")).join("")
    + path("M10 8h22L10 40z M56 8h16L10 78v-20z", "#ffffff", `opacity=".34"`) + path("M91 30v26L64 80H44z", "#ffffff", `opacity=".2"`),
  // An overfilled canvas duffel.
  path("M18 14 Q50 2 82 14 Q97 24 96 52 Q96 84 80 92 Q50 98 20 92 Q4 84 4 52 Q3 24 18 14Z", "#c89a52", outline(3.4))
    + path("M5 60 Q50 74 95 60 Q95 84 80 92 Q50 98 20 92 Q5 84 5 60Z", "#91682f")
    + path("M16 26 Q50 12 84 26 Q89 46 82 56 Q50 66 18 56 Q11 46 16 26Z", "#3a2a18", outline(2.8))
    + at(33, 35, bundle(-14, -9, 28, 14), "rotate(-14)") + at(65, 34, bundle(-14, -9, 28, 14), "rotate(12)") + at(49, 45, bundle(-15, -9, 30, 15), "rotate(-3)")
    + path("M26 12 Q24 50 28 93 M74 12 Q76 50 72 93", "none", `stroke="${INK}" stroke-width="9"`) + path("M26 13 Q24 50 28 92 M74 13 Q76 50 72 92", "none", `stroke="#f0d08a" stroke-width="5"`),
  // Open barrel, packed to the rim.
  path("M7 40 V72 Q8 95 50 95 Q92 95 93 72 V40Z", "#d9a01e", outline(3.4)) + path("M8 62 Q12 82 50 82 Q88 82 92 62", "none", `stroke="#8f6410" stroke-width="4"`)
    + ellipse(50, 41, 43, 35, "#ffc93c", outline(3.4)) + ellipse(50, 41, 34, 27, "#4c3710", outline(2.6))
    + at(38, 34, bundle(-14, -8, 28, 13), "rotate(-32)") + at(63, 35, bundle(-14, -8, 28, 13), "rotate(28)") + at(50, 48, bundle(-15, -8, 30, 14), "rotate(5)")
    + path("M13 32 Q22 11 46 8.500", "none", `stroke="#fff0b8" stroke-width="4" stroke-linecap="round"`),
];

/** 2 x 2 cells paved with banded cash, kept dark and even so players stand out. */
function floor() {
  const random = rng(17);
  let out = rect(0, 0, 200, 200, "#25453a");
  for (let row = 0; row < 8; row++) for (let col = -1; col < 4; col++) {
    const x = col * 50 + (row % 2 ? 25 : 0), y = row * 25;
    if (x >= 200 || x <= -50) continue;
    const tone = ["#386451", "#345e4c", "#3c6955", "#366250"][(col + 4 + row * 3) % 4];
    const draw = left => rect(left + 1, y + 1, 48, 23, tone, `rx="2"`) + rect(left + 1, y + 1, 48, 2, "#4d7d67", `rx="1"`)
      + rect(left + 6, y + 6, 38, 13, "none", `stroke="#2f5646" stroke-width="1.2" rx="1"`) + rect(left + 20, y + 1, 10, 23, "#4f765e") + rect(left + 20, y + 1, 1.2, 23, "#46705a") + rect(left + 28.800, y + 1, 1.2, 23, "#46705a")
      + circle(left + 12, y + 12.500, 2, "#2f5646") + circle(left + 38, y + 12.500, 2, "#2f5646");
    out += draw(x); if (x + 50 > 200) out += draw(x - 200);
  }
  for (let i = 0; i < 14; i++) out += line((20 + random() * 150).toFixed(1), (15 + random() * 170).toFixed(1), (24 + random() * 150).toFixed(1), (15 + random() * 170).toFixed(1), "#6f9a83", 0.6, `opacity=".12"`);
  return out;
}

function door(number) {
  let out = rect(3, 24, 94, 76, "#7c3410") + rect(8, 28, 84, 68, "#f07f2c", outline(2.6));
  for (let y = 34; y < 94; y += 8) out += rect(9, y, 82, 2.6, "#b9561a") + rect(9, y + 2.6, 82, 1.6, "#ffac66");
  return out + rect(9, 88, 82, 7, "#5b5f69", outline(1.6)) + rect(42, 84, 16, 6, "#2a2c34", `rx="2" ${outline(1.6)}`)
    + rect(24, 42, 52, 25, "#fdf3dc", `rx="3" ${outline(2.4)}`)
    + `<text x="50" y="61.500" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" font-size="19" fill="${INK}">${number}</text>`;
}

/** Flat corrugated roof, drawn for each non-door cell of the ring. */
function roof(vertical) {
  let out = rect(0, 0, 100, 100, "#6a4a3c");
  for (let i = 0; i < 100; i += 12.5) out += vertical ? rect(0, i, 100, 4, "#54382d") + rect(0, i + 4, 100, 2, "#8a6350") : rect(i, 0, 4, 100, "#54382d") + rect(i + 4, 0, 2, 100, "#8a6350");
  return out;
}

function frame(cols, rows) {
  const w = cols * 100, h = rows * 100;
  let out = "";
  for (let c = 0; c < cols; c++) out += at(c * 100, 0, roof(false)) + at(c * 100, h - 100, roof(false));
  for (let r = 1; r < rows - 1; r++) out += at(0, r * 100, roof(true)) + at(w - 100, r * 100, roof(true));
  // North side shows the unit doors, every other side shows the roof.
  out += rect(100, 20, w - 200, 80, "#7c3410");
  for (let c = 1; c < cols - 1; c++) out += at(c * 100, 0, door(100 + c));
  out += rect(0, 0, w, 22, "#5b3d31") + rect(0, 18, w, 6, "#c98a5c") + rect(0, 23, w, 2.4, INK);
  // Skylights and vents on the roof.
  for (let c = 2; c < cols - 1; c += 3) out += rect(c * 100 + 10, h - 74, 80, 42, "#ffe9a8", `rx="4" ${outline(3)}`) + rect(c * 100 + 10, h - 74, 80, 10, "#fff8dd", `rx="4"`) + line(c * 100 + 50, h - 74, c * 100 + 50, h - 32, INK, 2.4);
  for (let r = 3; r < rows - 2; r += 3) for (const x of [0, w - 100]) out += circle(x + 50, r * 100 + 50, 27, "#8d9099", outline(3.4)) + circle(x + 50, r * 100 + 50, 20, "#3c3f49") + [0, 60, 120].map(a => `<g transform="rotate(${a} ${x + 50} ${r * 100 + 50})">${rect(x + 32, r * 100 + 46.500, 36, 7, "#b9bdc6", `rx="3"`)}</g>`).join("") + circle(x + 50, r * 100 + 50, 5, "#e7b23c", outline(2));
  // Corner posts with warm lamps.
  for (const x of [0, w - 100]) for (const y of [0, h - 100]) out += rect(x + 5, y + 5, 90, 90, "#46444f", `rx="9" ${outline(3.4)}`) + rect(x + 13, y + 13, 74, 74, "#5c5a67", `rx="6"`) + circle(x + 50, y + 50, 31, "#ffcf5c", `opacity=".28"`) + circle(x + 50, y + 50, 20, "#ffdf8a", outline(3.2)) + circle(x + 44, y + 44, 6, "#fffbe6");
  out += path(`M94 94H${w - 94}V${h - 94}H94Z M100 100V${h - 100}H${w - 100}V100Z`, "#e2b13f", `fill-rule="evenodd" stroke="${INK}" stroke-width="2"`) + path(`M100 100H${w - 100}V109H100Z`, "#08130e", `opacity=".5"`);
  return out + rect(2, 2, w - 4, h - 4, "none", `rx="8" stroke="${INK}" stroke-width="4"`);
}

const border = () => at(0, 0, roof(false)) + at(100, 0, roof(false)) + at(0, 100, roof(false)) + at(100, 100, roof(false));

/** Four loose notes in a row, one per 60 x 40 frame. */
const notes = () => [-18, 14, 33, -40].map((a, i) => `<g transform="translate(${30 + i * 60} 20) rotate(${a})">${rect(-19, -8, 40, 20, "#0b1a13", `opacity=".4" rx="2"`)}${note(40, 20, "#c4ecb6", GREEN)}${rect(-20, -10, 40, 20, "none", `rx="1.500" stroke="${INK}" stroke-width="1.6"`)}</g>`).join("");

export default { id: "cash_storage", walls, blocks, floor, floorCells: 2, border, frame,
  extras: { notes: { width: 240, height: 40, body: notes(), scale: 3 } },
  previewMood: `<radialGradient id="mood" cx=".5" cy=".45" r=".8"><stop offset="0" stop-color="#ffe58f" stop-opacity=".26"/><stop offset=".55" stop-color="#0c241a" stop-opacity=".08"/><stop offset="1" stop-color="#04100b" stop-opacity=".62"/></radialGradient>`,
  previewTop: "" };

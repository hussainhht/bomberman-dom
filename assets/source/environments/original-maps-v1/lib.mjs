// Shared drawing helpers for the three original maps. One grid cell is 100 units.
export const INK = "#15171d";

export function rng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rect = (x, y, w, h, fill, more = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`;
export const circle = (x, y, r, fill, more = "") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
export const ellipse = (x, y, rx, ry, fill, more = "") => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`;
export const path = (d, fill, more = "") => `<path d="${d}" fill="${fill}" ${more}/>`;
export const line = (x1, y1, x2, y2, stroke, width, more = "") =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" ${more}/>`;
export const at = (x, y, body, more = "") => `<g transform="translate(${x} ${y}) ${more}">${body}</g>`;
export const outline = (width = 3) => `stroke="${INK}" stroke-width="${width}" stroke-linejoin="round"`;

/** A solid cell object: top surface, short front face, light from the top left. */
export function box({ x = 5, y = 4, w = 90, h = 92, front = 26, top, face, light = "#ffffff", r = 7 }) {
  const split = y + h - front;
  return rect(x, y, w, h, face, `rx="${r}" ${outline(3.4)}`)
    + path(`M${x + 1.7} ${split} h${w - 3.4} v5 h${-(w - 3.4)}z`, INK, `opacity=".35"`)
    + rect(x + 1.7, y + 1.7, w - 3.4, h - front - 1.7, top, `rx="${r - 2}"`)
    + path(`M${x + 5} ${split - 6} V${y + 9} Q${x + 5} ${y + 5} ${x + 9} ${y + 5} H${x + w - 10}`, "none",
      `stroke="${light}" stroke-opacity=".42" stroke-width="2.6" stroke-linecap="round"`)
    + rect(x + 1.7, y + h - 7, w - 3.4, 5.3, INK, `opacity=".28" rx="3"`);
}

/** Repeats a mark on every side of a seamless tile, so nothing is cut at the seam. */
export function wrapped(size, x, y, reach, draw) {
  let out = "";
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
    if (x + dx > -reach && x + dx < size + reach && y + dy > -reach && y + dy < size + reach) out += draw(x + dx, y + dy);
  }
  return out;
}

/** An invented banknote: a flask in the middle, no real currency. */
export function note(w, h, paper, ink) {
  return rect(-w / 2, -h / 2, w, h, paper, `rx="${h * 0.08}"`)
    + rect(-w / 2 + h * 0.12, -h / 2 + h * 0.12, w - h * 0.24, h * 0.76, "none", `stroke="${ink}" stroke-width="${h * 0.06}" rx="${h * 0.06}"`)
    + ellipse(0, 0, h * 0.27, h * 0.3, "none", `stroke="${ink}" stroke-width="${h * 0.06}"`)
    + path(`M${-h * 0.05} ${-h * 0.17} h${h * 0.1} v${h * 0.12} l${h * 0.1} ${h * 0.2} h${-h * 0.3} l${h * 0.1} ${-h * 0.2}z`, ink)
    + circle(-w * 0.34, 0, h * 0.08, ink) + circle(w * 0.34, 0, h * 0.08, ink);
}

export const svg = (width, height, body, view = `0 0 ${width} ${height}`) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${view}">${body}</svg>`;

/** Ring helpers. `body` for a frame must cover the outer cells and leave the inside clear. */
export const ringPath = (cols, rows, inset = 100) => {
  const w = cols * 100, h = rows * 100;
  return `M0 0H${w}V${h}H0Z M${inset} ${inset}V${h - inset}H${w - inset}V${inset}Z`;
};

// Renders the three original maps from their drawing code to the PNGs the game uses.
// Usage: BROWSER_AUTOMATION_MODULE=<playwright module> [CHROME_EXECUTABLE=<path>] node scripts/art/export-original-maps.mjs [map …]
import { mkdir } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { at, rect, svg } from "../../assets/source/environments/original-maps-v1/lib.mjs";
import nightFreight from "../../assets/source/environments/original-maps-v1/night-freight.mjs";
import cashStorage from "../../assets/source/environments/original-maps-v1/cash-storage.mjs";
import laundry from "../../assets/source/environments/original-maps-v1/laundry.mjs";

const PIECE_PX = 256, TEXTURE_PX = 512, FRAME_CELL_PX = 88;
const only = process.argv.slice(2);
const maps = [nightFreight, cashStorage, laundry].filter(map => only.length === 0 || only.includes(map.id));
const modulePath = process.env.BROWSER_AUTOMATION_MODULE ?? "playwright";
const { chromium } = await import(isAbsolute(modulePath) ? pathToFileURL(modulePath).href : modulePath);
const browser = await chromium.launch(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {});

/** The vote card: the top edge of a real board, with cover and an open lane. */
function preview(map) {
  const cells = ["#######", "1..a.b.", "..2.c.3", ".b..a.."];
  let out = [-1, 1, 3, 5].map(x => [1, 3].map(y => at(x * 100, y * 100, map.floor())).join("")).join("");
  out += at(-300, 0, map.frame(15, 15));
  cells.forEach((line, row) => [...line].forEach((cell, column) => {
    const piece = /[123]/.test(cell) ? map.walls[cell - 1] : /[abc]/.test(cell) ? map.blocks["abc".indexOf(cell)] : "";
    if (piece) out += at(column * 100, row * 100, piece);
  }));
  return `<defs>${map.previewMood}</defs>${out}${map.previewTop}${rect(0, 0, 700, 400, "url(#mood)")}`;
}

try {
  for (const map of maps) {
    const folder = fileURLToPath(new URL(`../../public/assets/arena/${map.id}/`, import.meta.url));
    await mkdir(folder, { recursive: true });
    const jobs = [];
    const piece = (name, body) => jobs.push({ name, width: PIECE_PX, height: PIECE_PX, markup: svg(PIECE_PX, PIECE_PX, body, "0 0 100 100"), clear: true });
    map.walls.forEach((body, i) => piece(i ? `wall-${i + 1}` : "wall", body));
    map.blocks.forEach((body, i) => piece(i ? `block-${i + 1}` : "block", body));
    const texture = map.floorCells * 100;
    jobs.push({ name: "floor", width: TEXTURE_PX, height: TEXTURE_PX, markup: svg(TEXTURE_PX, TEXTURE_PX, map.floor(), `0 0 ${texture} ${texture}`) });
    jobs.push({ name: "border", width: PIECE_PX, height: PIECE_PX, markup: svg(PIECE_PX, PIECE_PX, map.border(), "0 0 200 200") });
    for (const [cols, rows, name] of [[11, 11, "border-frame-11"], [13, 13, "border-frame-13"], [15, 15, "border-frame-15"], [13, 11, "border-frame"]]) {
      const width = cols * FRAME_CELL_PX, height = rows * FRAME_CELL_PX;
      jobs.push({ name, width, height, markup: svg(width, height, map.frame(cols, rows), `0 0 ${cols * 100} ${rows * 100}`), clear: true });
    }
    for (const [name, extra] of Object.entries(map.extras)) {
      const width = Math.round(extra.width * extra.scale), height = Math.round(extra.height * extra.scale);
      jobs.push({ name, width, height, markup: svg(width, height, extra.body, `0 0 ${extra.width} ${extra.height}`), clear: true });
    }
    jobs.push({ name: "preview", width: 840, height: 480, markup: svg(840, 480, preview(map), "0 0 700 400") });
    await Promise.all(jobs.map(async job => {
      const page = await browser.newPage({ viewport: { width: job.width, height: job.height } });
      await page.setContent(`<style>html,body{margin:0;background:none}svg{display:block}</style>${job.markup}`);
      await page.screenshot({ path: `${folder}${job.name}.png`, omitBackground: job.clear === true });
      await page.close();
    }));
    console.log(`${map.id}: ${jobs.length} images`);
  }
} finally {
  await browser.close();
}

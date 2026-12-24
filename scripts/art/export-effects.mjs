// Renders the vector bomb, flame and warning sources to the PNGs the arena uses.
// The arena repaints these cells whenever a player moves. Browsers redraw an SVG
// background from its paths each time, while a PNG is a plain texture copy.
// Usage: BROWSER_AUTOMATION_MODULE=<playwright module> [CHROME_EXECUTABLE=<path>] node scripts/art/export-effects.mjs [name …]
// Names limit the export, so unchanged PNGs keep their bytes.
import { mkdir, readFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";

const DISPLAY_PX = { bomb: 48, "flame-a": 44, "flame-b": 44, target: 48, evidence: 44, searched: 26, "remote-light": 48 };
// Ability effects are strips of square frames, stepped through in effects.css.
const STRIP_FRAMES = { activate: 6, smoke: 8, defuse: 7, frost: 9, delivery: 10 };
const STRIP_PX = 72;
const only = process.argv.slice(2);
const jobs = [
  ...Object.entries(DISPLAY_PX).map(([name, size]) => ({ name, width: size, height: size })),
  ...Object.entries(STRIP_FRAMES).map(([name, frames]) => ({ name, width: frames * STRIP_PX, height: STRIP_PX })),
].filter(job => only.length === 0 || only.includes(job.name));
const DENSITY = 4;
const root = new URL("../../", import.meta.url);
const modulePath = process.env.BROWSER_AUTOMATION_MODULE ?? "playwright";
const { chromium } = await import(isAbsolute(modulePath) ? pathToFileURL(modulePath).href : modulePath);
const browser = await chromium.launch(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {});
try {
  await mkdir(new URL("public/assets/effects/", root), { recursive: true });
  for (const { name, width, height } of jobs) {
    const svg = await readFile(new URL(`assets/source/effects/${name}.svg`, root));
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: DENSITY });
    await page.setContent(`<style>html,body{margin:0;background:none}img{display:block;width:${width}px;height:${height}px}</style><img src="data:image/svg+xml;base64,${svg.toString("base64")}">`);
    await page.locator("img").evaluate(image => image.decode());
    const path = decodeURIComponent(new URL(`public/assets/effects/${name}.png`, root).pathname).replace(/^\/(?=[A-Za-z]:)/, "");
    await page.screenshot({ path, omitBackground: true });
    await page.close();
    console.log(`${name}.png ${width * DENSITY}x${height * DENSITY}`);
  }
} finally {
  await browser.close();
}

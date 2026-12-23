// Renders the vector bomb, flame and warning sources to the PNGs the arena uses.
// The arena repaints these cells whenever a player moves. Browsers redraw an SVG
// background from its paths each time, while a PNG is a plain texture copy.
// Usage: BROWSER_AUTOMATION_MODULE=<playwright module> [CHROME_EXECUTABLE=<path>] node scripts/art/export-effects.mjs
import { mkdir, readFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";

const DISPLAY_PX = { bomb: 48, "flame-a": 44, "flame-b": 44, target: 48 };
const DENSITY = 4;
const root = new URL("../../", import.meta.url);
const modulePath = process.env.BROWSER_AUTOMATION_MODULE ?? "playwright";
const { chromium } = await import(isAbsolute(modulePath) ? pathToFileURL(modulePath).href : modulePath);
const browser = await chromium.launch(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {});
try {
  await mkdir(new URL("public/assets/effects/", root), { recursive: true });
  for (const [name, size] of Object.entries(DISPLAY_PX)) {
    const svg = await readFile(new URL(`assets/source/effects/${name}.svg`, root));
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: DENSITY });
    await page.setContent(`<style>html,body{margin:0;background:none}img{display:block;width:${size}px;height:${size}px}</style><img src="data:image/svg+xml;base64,${svg.toString("base64")}">`);
    await page.locator("img").evaluate(image => image.decode());
    const path = decodeURIComponent(new URL(`public/assets/effects/${name}.png`, root).pathname).replace(/^\/(?=[A-Za-z]:)/, "");
    await page.screenshot({ path, omitBackground: true });
    await page.close();
    console.log(`${name}.png ${size * DENSITY}x${size * DENSITY}`);
  }
} finally {
  await browser.close();
}

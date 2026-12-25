// Renders the smooth Breaking Bad floor power-up icons from vector code to PNGs.
// Usage: BROWSER_AUTOMATION_MODULE=<playwright module> [CHROME_EXECUTABLE=<path>] node scripts/art/export-powerups.mjs
import { mkdir } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { POWERUP_ART } from "../../assets/source/powerups/powerups-v2.mjs";

const WIDTH = 192;
const HEIGHT = 240;
const modulePath = process.env.BROWSER_AUTOMATION_MODULE ?? "playwright";
const { chromium } = await import(isAbsolute(modulePath) ? pathToFileURL(modulePath).href : modulePath);
const browser = await chromium.launch(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {});

try {
  const folder = fileURLToPath(new URL("../../public/assets/powerups/", import.meta.url));
  await mkdir(folder, { recursive: true });
  await Promise.all(Object.entries(POWERUP_ART).map(async ([name, body]) => {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
    const markup = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 96 120">${body}</svg>`;
    await page.setContent(`<style>html,body{margin:0;background:none}svg{display:block}</style>${markup}`);
    await page.screenshot({ path: `${folder}${name}.png`, omitBackground: true });
    await page.close();
  }));
  console.log(`powerups: ${Object.keys(POWERUP_ART).length} images (${WIDTH}x${HEIGHT})`);
} finally {
  await browser.close();
}

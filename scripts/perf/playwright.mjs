// Adapter for the existing acceptance scripts when the available Chromium binary
// lives outside the independently installed Playwright package's default cache.
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
const modulePath = process.env.PERF_AUTOMATION_MODULE ?? 'playwright';
const automation = await import(isAbsolute(modulePath) ? pathToFileURL(modulePath).href : modulePath);
export const chromium = { launch: options => automation.chromium.launch({ ...options, executablePath: process.env.PERF_BROWSER_EXECUTABLE }) };
export const firefox = { launch: options => automation.firefox.launch({ ...options, executablePath: process.env.PERF_FIREFOX_EXECUTABLE }) };

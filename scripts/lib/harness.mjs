// Shared check harness: builds the game, serves the build, opens it in headless Chrome, and drives it.
// Lives outside scripts/checks/ so the runner never mistakes it for a check.
//
// Browser: playwright-core (pinned in package.json) finds chrome-headless-shell in Playwright's own
// per-OS cache, the same way on every machine. Install it with `npm run check:browser` (ask Sinclair first).
// Override with CHROME=/path/to/headless-shell.

import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import { readFileSync } from 'node:fs';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SEED = Number(process.env.SEED ?? 1) >>> 0;
// How long a page may take to boot before the check fails (ms). Slow machines and software drawing need more.
export const BOOT_MS = Number(process.env.BOOT_MS ?? 20000);

export class CheckFailure extends Error {}

// A player-facing string by id, from src/i18n/en.json, so checks can find buttons by what they say.
let STRINGS = null;
export function text(id) {
  STRINGS ??= JSON.parse(readFileSync(resolve(ROOT, 'src/i18n/en.json'), 'utf8'));
  if (!STRINGS[id]) throw new CheckFailure(`no string "${id}" in en.json`);
  return STRINGS[id].text;
}

// Wait for the page to draw a frame or two, so the HUD and screens catch up with the sim.
export async function settle(page) {
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

// Make navigator.clipboard.writeText record what it was given (headless Chrome has no clipboard to read).
export async function catchClipboard(page) {
  await page.evaluate(() => {
    globalThis.__copied = [];
    Object.defineProperty(globalThis.navigator, 'clipboard', {
      configurable: true,
      value: { writeText: (s) => { globalThis.__copied.push(s); return Promise.resolve(); } },
    });
  });
  return () => page.evaluate(() => globalThis.__copied.slice());
}

export function expect(cond, message) {
  if (!cond) throw new CheckFailure(message);
}

async function loadPlaywright() {
  try {
    return await import('playwright-core');
  } catch {
    throw new CheckFailure('playwright-core is not installed: run `npm install`.');
  }
}

// Build, serve and launch once; returns { url, browser, close }.
export async function startGame() {
  const { chromium } = await loadPlaywright();
  const vite = await import('vite');

  await vite.build({ root: ROOT, logLevel: 'warn' });
  const server = await vite.preview({ root: ROOT, logLevel: 'warn', preview: { port: 4173, strictPort: false, open: false } });
  const url = server.resolvedUrls.local[0];

  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROME || undefined,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
  } catch (err) {
    await server.close();
    const first = String(err.message).split('\n')[0];
    throw new CheckFailure(`check browser not found (${first}). Run \`npm run check:browser\` or set CHROME.`);
  }

  return {
    url,
    browser,
    async close() {
      await browser.close();
      await server.close();
    },
  };
}

// Open a fresh page of the built game with the check hook on, real time held, and the given seed.
// opts: { seed, scene: 'empty' | 'default', mode: 'sandbox' | 'run' }. An empty scene has nothing on the
// court, so a check adds exactly what it needs.
export async function openGame(game, opts = {}) {
  // hash: page hash words, e.g. 'giant' (WO15: the shelved giant is only built at boot, so a check that wants
  // him opens the page with #giant, as a player would).
  const { seed = SEED, scene = 'empty', mode = 'sandbox', hash = '' } = typeof opts === 'number' ? { seed: opts } : opts;
  const page = await game.browser.newPage({ viewport: { width: 960, height: 600 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Console errors (a shader that fails to compile shows here, not as a page error).
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  const t0 = Date.now();
  try {
    await page.goto(`${game.url}?check&seed=${seed}&scene=${scene}&mode=${mode}${hash ? '#' + hash : ''}`, { timeout: BOOT_MS });
    await page.waitForFunction(() => globalThis.__psy, null, { timeout: Math.max(1, BOOT_MS - (Date.now() - t0)) });
  } catch {
    // Close it: a page left open keeps running in real time and slows every check after it.
    await page.close().catch(() => {});
    throw new CheckFailure(`game never booted in ${BOOT_MS} ms (set BOOT_MS to wait longer)${errors.length ? ': ' + errors[0] : ''}`);
  }
  await page.evaluate(() => globalThis.__psy.hold());
  return { page, seed, errors, consoleErrors, bootMs: Date.now() - t0 };
}

// Run one check function as its own process: `SEED=n node scripts/checks/<name>.mjs`.
export async function runIfMain(metaUrl, check) {
  if (metaUrl !== pathToFileURL(process.argv[1]).href) return;
  const name = fileURLToPath(metaUrl).split(/[\\/]/).pop().replace(/\.mjs$/, '');
  let game;
  try {
    game = await startGame();
    const note = await check(game);
    console.log(`pass ${name} (SEED=${SEED})${note ? ': ' + note : ''}`);
  } catch (err) {
    console.log(`FAIL ${name} (SEED=${SEED}): ${err instanceof CheckFailure ? err.message : err.stack}`);
    process.exitCode = 1;
  } finally {
    await game?.close();
  }
}

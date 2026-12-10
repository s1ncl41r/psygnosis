// Runs the checks: `npm run check` runs every file in scripts/checks/; `npm run check -- move` runs only
// the checks whose names contain any given word. Builds and serves the game once for the whole run.
// Every check takes its seed from SEED (default 1) and prints it when it fails.

import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, SEED, CheckFailure, startGame } from './lib/harness.mjs';

const dir = join(ROOT, 'scripts', 'checks');
const wanted = process.argv.slice(2);
const all = readdirSync(dir).filter((f) => f.endsWith('.mjs')).map((f) => f.replace(/\.mjs$/, '')).sort();
const names = wanted.length ? all.filter((n) => wanted.some((w) => n.includes(w))) : all;

if (!names.length) {
  console.log(`no checks match: ${wanted.join(' ')} (have: ${all.join(', ')})`);
  process.exit(1);
}

const started = Date.now();
let game;
let failed = 0;
try {
  game = await startGame();
  for (const name of names) {
    const mod = await import(pathToFileURL(join(dir, name + '.mjs')).href);
    try {
      const note = await mod.default(game);
      console.log(`pass ${name}${note ? ': ' + note : ''}`);
    } catch (err) {
      failed++;
      const why = err instanceof CheckFailure ? err.message : err.stack;
      console.log(`FAIL ${name} (SEED=${SEED}): ${why}`);
      console.log(`  replay: SEED=${SEED} node scripts/checks/${name}.mjs`);
    }
  }
} catch (err) {
  failed = failed || 1;
  console.log(`checks could not run: ${err instanceof CheckFailure ? err.message : err.stack}`);
} finally {
  await game?.close();
}

const secs = ((Date.now() - started) / 1000).toFixed(1);
console.log(`${names.length - failed}/${names.length} passed in ${secs}s (SEED=${SEED})`);
process.exit(failed ? 1 : 0);

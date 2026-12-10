// The same seed and the same scripted input for 600 steps, run twice, give identical snapshots.
// Runs the full default sandbox (defenders, props, loot, physics) so everything seeded is exercised.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';

const STEPS = 600;

async function runOnce(game) {
  const { page, errors } = await openGame(game, { scene: 'default' });
  try {
    const out = await page.evaluate((steps) => {
      const psy = globalThis.__psy;
      const dirs = [[1, 0], [0.7, 0.7], [0, 1], [-1, 0.2], [0, -1]];
      for (let i = 0; i < steps; i++) {
        psy.feed({ stick: dirs[Math.floor(i / 70) % dirs.length], jump: i % 90 < 25, tackle: i % 131 === 60 }, 1);
        psy.advance(1);
      }
      const s = psy.state();
      return { json: JSON.stringify(s), events: psy.events().length };
    }, STEPS);
    expect(errors.length === 0, `page error: ${errors[0]}`);
    return out;
  } finally {
    await page.close();
  }
}

export default async function determinism(game) {
  const a = await runOnce(game);
  const b = await runOnce(game);
  if (a.json !== b.json) {
    const A = JSON.parse(a.json);
    const B = JSON.parse(b.json);
    const diff = Object.keys(A).filter((k) => JSON.stringify(A[k]) !== JSON.stringify(B[k]));
    expect(false, `snapshots differ after ${STEPS} steps in: ${diff.join(', ')}`);
  }
  expect(a.events === b.events, `event counts differ: ${a.events} vs ${b.events}`);
  return `${STEPS} steps twice: identical (${a.events} events, snapshot ${a.json.length} chars)`;
}

runIfMain(import.meta.url, determinism);

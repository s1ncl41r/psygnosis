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

// The run (WO8): a full round of scripted play on the default court, the home with purchases, and STEPS of the
// next round. (Health is set high first, so the run can't end before the home.)
async function runLoopOnce(game) {
  const { page, errors } = await openGame(game, { scene: 'default', mode: 'run' });
  try {
    const out = await page.evaluate((steps) => {
      const psy = globalThis.__psy;
      const dirs = [[1, 0], [0.7, 0.7], [0, 1], [-1, 0.2], [0, -1], [-0.6, -0.8]];
      const play = (n, from) => {
        for (let i = from; i < from + n; i++) {
          psy.feed({ stick: dirs[Math.floor(i / 70) % dirs.length], jump: i % 90 < 25, tackle: i % 131 === 60 }, 1);
          psy.advance(1);
        }
      };
      psy.command({ type: 'set', hp: 99, maxHp: 99 });
      let i = 0;
      while (psy.state().run.phase === 'play' && i < 5000) { play(1, i); i++; }
      const roundSteps = i;
      psy.feed({});
      while (psy.state().run.phase !== 'home' && i < 6000) { psy.advance(1); i++; }
      psy.command({ type: 'set', loot: 40, style: 40 });
      for (const item of ['wall', 'trampoline', 'doubleJump', 'patchUp']) psy.command({ type: 'buy', item });
      psy.advance(1);
      psy.command({ type: 'nextRound' });
      play(steps, 0);
      const s = psy.state();
      return { json: JSON.stringify(s), events: psy.events().length, roundSteps, round: s.run.round, bought: s.stats.bought.length };
    }, STEPS);
    expect(errors.length === 0, `page error: ${errors[0]}`);
    return out;
  } finally {
    await page.close();
  }
}

function compare(a, b, what) {
  if (a.json !== b.json) {
    const A = JSON.parse(a.json);
    const B = JSON.parse(b.json);
    const diff = Object.keys(A).filter((k) => JSON.stringify(A[k]) !== JSON.stringify(B[k]));
    expect(false, `${what}: snapshots differ in: ${diff.join(', ')}`);
  }
  expect(a.events === b.events, `${what}: event counts differ: ${a.events} vs ${b.events}`);
}

export default async function determinism(game) {
  const a = await runOnce(game);
  const b = await runOnce(game);
  compare(a, b, `sandbox, ${STEPS} steps`);
  const la = await runLoopOnce(game);
  const lb = await runLoopOnce(game);
  compare(la, lb, 'run loop');
  expect(la.round === 2 && la.bought === 4, `the loop run reached round ${la.round} with ${la.bought} items bought, want round 2 and 4`);
  return `sandbox ${STEPS} steps twice: identical (${a.events} events); run loop (a ${la.roundSteps}-step round, the home, 4 purchases, ` +
    `${STEPS} steps of round 2) twice: identical (${la.events} events)`;
}

runIfMain(import.meta.url, determinism);

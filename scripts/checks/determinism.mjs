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

// The run (WO8, WO9): a full round of scripted play on the default court; the home with purchases from its draft
// and a reroll; STEPS of round 2; a second home visit with a reroll; round 3 ended at once; the third visit, which
// draws round 4's twist (seeded); and STEPS of round 4 with the twist in force. (Health is set high first, so the
// run can't end early; the rounds after the first are ended by setting their time left.)
async function runLoopOnce(game) {
  const { page, errors } = await openGame(game, { scene: 'default', mode: 'run', hash: 'timed' });
  try {
    const out = await page.evaluate((steps) => {
      const psy = globalThis.__psy;
      const dirs = [[1, 0], [0.7, 0.7], [0, 1], [-1, 0.2], [0, -1], [-0.6, -0.8]];
      const play = (n, from) => {
        for (let i = from; i < from + n; i++) {
          psy.feed({ stick: dirs[Math.floor(i / 70) % dirs.length], jump: i % 90 < 25, tackle: i % 131 === 60 }, 1);
          psy.advance(1);
        }
        psy.feed({});
      };
      const toHome = () => {
        let k = 0;
        while (psy.state().run.phase !== 'home' && k < 2000) { psy.advance(1); k++; }
      };
      const endRound = () => {
        psy.command({ type: 'set', timeLeft: 0.5 / psy.stepsPerSecond });
        toHome();
      };
      // Buy the first pick on offer (whatever the draft drew).
      const buyFirst = () => {
        psy.command({ type: 'buy', item: psy.state().run.offer[0] });
        psy.advance(1);
      };
      const reroll = () => {
        psy.command({ type: 'reroll' });
        psy.advance(1);
      };
      psy.command({ type: 'set', hp: 99, maxHp: 99 });
      let i = 0;
      while (psy.state().run.phase === 'play' && i < 5000) { play(1, i); i++; }
      const roundSteps = i;
      toHome();
      // Visit 1: Patch up, a pick, a reroll, a pick from the new set.
      psy.command({ type: 'set', hp: 50, loot: 60, style: 60 });
      psy.command({ type: 'buy', item: 'patchUp' });
      psy.advance(1);
      const offers = [psy.state().run.offer];
      buyFirst();
      reroll();
      offers.push(psy.state().run.offer);
      buyFirst();
      psy.command({ type: 'nextRound' });
      play(steps, 0);
      // Visit 2: a reroll and a pick.
      endRound();
      offers.push(psy.state().run.offer);
      reroll();
      offers.push(psy.state().run.offer);
      buyFirst();
      psy.command({ type: 'nextRound' });
      psy.advance(1);
      // Round 3 ends at once; visit 3 warns of round 4's twist.
      endRound();
      const twist = psy.state().run.nextTwist;
      psy.command({ type: 'nextRound' });
      play(steps, 0);
      const s = psy.state();
      return {
        json: JSON.stringify(s), events: psy.events().length, roundSteps, round: s.run.round, bought: s.stats.bought.length,
        rerolls: s.stats.rerolls, twists: s.run.twists, twist, offers,
      };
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
  expect(JSON.stringify(la.offers) === JSON.stringify(lb.offers), `run loop: offers differ: ${JSON.stringify(la.offers)} vs ${JSON.stringify(lb.offers)}`);
  expect(la.round === 4 && la.bought === 4 && la.rerolls === 2, `the loop run reached round ${la.round} with ${la.bought} bought and ${la.rerolls} rerolls, want round 4, 4 and 2`);
  expect(la.twist !== null && la.twists.length === 1 && la.twists[0] === la.twist, `round 4's twist: warned ${la.twist}, in force ${la.twists.join(',')}`);
  return `sandbox ${STEPS} steps twice: identical (${a.events} events); run loop (a ${la.roundSteps}-step round, 3 home visits with 4 purchases ` +
    `and 2 rerolls, the twist ${la.twist}, ${STEPS} steps each of rounds 2 and 4) twice: identical (${la.events} events)`;
}

runIfMain(import.meta.url, determinism);

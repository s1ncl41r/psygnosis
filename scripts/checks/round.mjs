// The run's rounds (WO8): a round ends at rules.round.time (with a warning tick each of the last seconds);
// blocks carried at the buzzer are lost, each popping off, and counted; the home opens; Start begins the next
// round, which starts with one more defender, a fresh court and the player back at the start; health carries over.
import { expect, openGame, runIfMain, settle } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

export default async function round(game) {
  // A: an empty court, so nothing but the timer ends the round.
  // (WO16) The timed loop is shelved: it runs on #timed.
  const a = await openGame(game, { mode: 'run', hash: 'timed' });
  let A;
  try {
    A = await a.page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { pickUpRow, evs } = eval(DRIVE);
      const R = psy.tuning().rules.round;
      const hz = psy.stepsPerSecond;
      const first = psy.state();
      const carried = pickUpRow(3).chain.length;
      psy.clearEvents();
      // Run the clock out, one step at a time, watching for the buzzer.
      let s = psy.state();
      let buzzAt = null;
      while (s.tick < R.time * hz + 10 && buzzAt === null) {
        s = psy.advance(1);
        const b = evs('buzzer')[0];
        if (b) buzzAt = b.tick;
      }
      const ticks = evs('tick').map((e) => e.left);
      const atBuzzer = { carried: s.chain.length, phase: s.run.phase };
      // The buzzer phase: blocks pop off one at a time, then the home opens.
      const popTicks = [];
      for (let i = 0; i < 600 && s.run.phase !== 'home'; i++) {
        s = psy.advance(1);
        for (const e of evs('lost')) if (!popTicks.includes(e.tick)) popTicks.push(e.tick);
      }
      const home = { s, ui: psy.home(), lost: evs('lost').length, roundEnd: evs('roundEnd')[0] ?? null };
      // Hurt, then start the next round with the pad's Start button.
      psy.command({ type: 'set', hp: 3 });
      psy.advance(1);
      psy.clearEvents();
      psy.feed({ pause: true }, 1);
      const next = psy.advance(2);
      return {
        R, hz, first: { round: first.run.round, timeLeft: first.run.timeLeft, phase: first.run.phase },
        carried, buzzAt, ticks, atBuzzer, popTicks,
        home: { phase: home.s.run.phase, chain: home.s.chain.length, blocks: home.s.blocks.length, lostStat: home.s.stats.lostAtBuzzer, roundLost: home.s.run.roundLog.lost, ui: home.ui, lost: home.lost, roundEnd: home.roundEnd },
        next: { round: next.run.round, phase: next.run.phase, timeLeft: next.run.timeLeft, hp: next.hp, x: next.player.x, y: next.player.y, started: evs('roundStart').length, ui: psy.home() },
        start: psy.tuning().rules.playerStart,
      };
    }, DRIVE);
    await settle(a.page);
    expect(a.errors.length === 0, `page error: ${a.errors[0]}`);
  } finally {
    await a.page.close();
  }

  // B: the default court, to count defenders and loot round to round.
  const b = await openGame(game, { mode: 'run', scene: 'default', hash: 'timed' });
  let B;
  try {
    B = await b.page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { toHome } = eval(DRIVE);
      const rules = psy.tuning().rules;
      const r1 = psy.advance(1);
      toHome();
      psy.command({ type: 'nextRound' });
      const r2 = psy.advance(1);
      toHome();
      psy.command({ type: 'nextRound' });
      const r3 = psy.advance(1);
      const count = (s) => ({ round: s.run.round, defenders: s.defenders.length, blocks: s.blocks.filter((q) => q.state === 'ground').length });
      return { rounds: [count(r1), count(r2), count(r3)], R: rules.round, lootCount: rules.lootCount };
    }, DRIVE);
    expect(b.errors.length === 0, `page error: ${b.errors[0]}`);
  } finally {
    await b.page.close();
  }

  const { R, hz } = A;
  const want = R.time * hz;
  expect(A.first.round === 1 && A.first.phase === 'play' && A.first.timeLeft === R.time, `the run did not start in round 1 with ${R.time} s: ${JSON.stringify(A.first)}`);
  expect(A.carried === 3, `carrying ${A.carried} blocks before the buzzer, want 3`);
  expect(A.buzzAt !== null, 'no buzzer');
  // The buzzer sounds during step number time x Hz (the step whose tick is one less).
  expect(A.buzzAt + 1 === want, `the buzzer came on step ${A.buzzAt + 1}, want ${want} (${R.time} s)`);
  const wantTicks = Array.from({ length: R.warnAt }, (_, i) => R.warnAt - i);
  expect(JSON.stringify(A.ticks) === JSON.stringify(wantTicks), `warning ticks ${A.ticks.join(',')}, want ${wantTicks.join(',')}`);
  expect(A.atBuzzer.phase === 'buzzer' && A.atBuzzer.carried === 3, `at the buzzer: ${JSON.stringify(A.atBuzzer)}`);
  expect(A.home.lost === 3 && A.popTicks.length === 3, `${A.home.lost} lost events over ${A.popTicks.length} steps, want 3, one at a time`);
  expect(A.home.chain === 0 && A.home.blocks === 0, `after the buzzer ${A.home.chain} still carried, ${A.home.blocks} blocks left`);
  expect(A.home.lostStat === 3 && A.home.roundLost === 3 && A.home.roundEnd?.lost === 3, `lost blocks counted as ${A.home.lostStat} (stats), ${A.home.roundLost} (round), ${A.home.roundEnd?.lost} (roundEnd)`);
  expect(A.home.phase === 'home' && A.home.ui.open, `the home did not open (phase ${A.home.phase}, panel ${A.home.ui.open})`);
  expect(A.next.started === 1 && A.next.round === 2 && A.next.phase === 'play' && A.next.timeLeft < R.time && A.next.timeLeft > R.time - 0.1, `Start did not begin round 2: ${JSON.stringify(A.next)}`);
  expect(!A.next.ui.open, 'the home stayed open in round 2');
  expect(A.next.hp === 3, `health ${A.next.hp} in round 2, want the 3 it had at home`);
  expect(Math.hypot(A.next.x - A.start[0], A.next.y - A.start[1]) < 0.05, `the player started round 2 at (${A.next.x.toFixed(2)}, ${A.next.y.toFixed(2)})`);

  const startOf = (n) => Math.min(B.R.maxStartDefenders, B.R.defenders + (n - 1) * B.R.defendersPerRound);
  for (const r of B.rounds) {
    expect(r.defenders === startOf(r.round), `round ${r.round} started with ${r.defenders} defenders, want ${startOf(r.round)}`);
    expect(r.blocks === B.lootCount, `round ${r.round} started with ${r.blocks} blocks, want ${B.lootCount}`);
  }
  return `buzzer on step ${A.buzzAt + 1} of ${want}; ticks ${A.ticks[0]}..${A.ticks[A.ticks.length - 1]}; 3 carried blocks popped one at a time and counted; ` +
    `Start began round 2 at the start, health 3 kept; defenders by round ${B.rounds.map((r) => r.defenders).join(', ')}`;
}

runIfMain(import.meta.url, round);

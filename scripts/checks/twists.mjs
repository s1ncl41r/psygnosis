// Twists (WO9): rounds get harder in kind.
// - From rules.twists.firstRound, and every rules.twists.every rounds after, one new twist is drawn and added
//   for the rest of the run (they stack); the home warns of it before the round starts, and the HUD lists the
//   twists in force under the timer. Once the pool is used up no more come.
// - Each of the four does what it says:
//   greedy grabbers move 25% faster and steal two blocks at a time; the moving hole drifts round a circle of
//   radius 3 once every 20 s, and a bank goes where it is (not at the centre); the short clock takes 15 s off
//   the round; with the bumper herd every other new defender is a bumper.
import { expect, openGame, runIfMain, settle } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

export default async function twists(game) {
  // (WO16) Twists are drawn at the timed loop's home here (shortClock included): #timed.
  const { page, errors } = await openGame(game, { mode: 'run', hash: 'timed' });
  try {
    // Arrival: play through rounds by ending each at once; at each home, note the warning.
    const arrive = [];
    for (let round = 1; round <= 14; round++) {
      const at = await page.evaluate((DRIVE) => {
        const psy = globalThis.__psy;
        const { toHome } = eval(DRIVE);
        psy.command({ type: 'set', hp: 99, maxHp: 99 });
        const s = toHome();
        return { round: s.run.round, next: s.run.nextTwist, twists: s.run.twists };
      }, DRIVE);
      await settle(page);
      const shown = await page.evaluate(() => {
        const box = document.querySelector('#home [data-a=twist]');
        return { warning: !box.hidden, text: box.textContent };
      });
      const after = await page.evaluate(() => {
        const psy = globalThis.__psy;
        psy.command({ type: 'nextRound' });
        const s = psy.advance(1);
        return { round: s.run.round, twists: s.run.twists };
      });
      await settle(page);
      const hud = await page.evaluate(() => [...document.querySelectorAll('#hudTwists span')].map((e) => e.textContent));
      arrive.push({ ...at, shown, after, hud });
    }

    // Each twist's effect, on a fresh run each.
    const effect = (body) => page.evaluate(([DRIVE, body]) => {
      const psy = globalThis.__psy;
      psy.restart('run');
      psy.command({ type: 'set', hp: 99, maxHp: 99, timeLeft: 999 });
      psy.advance(1);
      const helpers = eval(DRIVE);
      return new Function('psy', 'helpers', body)(psy, helpers);
    }, [DRIVE, body]);

    // Greedy grabbers: top chase speed with and without; then a steal from a stack of 4.
    const GRAB = `
      const { pickUpRow, evs } = helpers;
      const out = {};
      const chase = () => {
        psy.command({ type: 'clearDefenders' });
        psy.command({ type: 'teleport', x: -8, y: 6 });
        psy.advance(5);
        psy.command({ type: 'addDefender', kind: 'grabber', at: [8, -4] });
        // Up to its top speed (it is still far from the player), then speed from 20 steps' travel.
        psy.advance(90);
        const a = psy.state().defenders[0];
        psy.advance(20);
        const b = psy.state().defenders[0];
        return Math.hypot(b.x - a.x, b.y - a.y) / (20 / psy.stepsPerSecond);
      };
      pickUpRow(1);
      out.plain = chase();
      psy.command({ type: 'set', twists: ['greedyGrabbers'] });
      psy.advance(1);
      out.greedy = chase();
      psy.command({ type: 'clearDefenders' });
      psy.command({ type: 'teleport', x: -6, y: 6 });
      psy.advance(10);
      out.loaded = pickUpRow(3).chain.length;
      const p = psy.state().player;
      psy.clearEvents();
      psy.command({ type: 'addDefender', kind: 'grabber', at: [p.x + 5, p.y] });
      let s = psy.state();
      for (let i = 0; i < 600 && !evs('steal').length; i++) s = psy.advance(1);
      const g = s.defenders[0];
      out.steal = { n: evs('steal')[0]?.n ?? 0, loot: g.loot, loot2: g.loot2, chain: s.chain.length };
      return out;`;
    const grab = await effect(GRAB);

    // Moving hole: where it is after 5 s and 10 s, and a bank there (not at the centre).
    const HOLE = `
      const { pickUpRow, evs } = helpers;
      psy.command({ type: 'set', twists: ['movingHole'] });
      psy.advance(1);
      const t0 = psy.state().run.roundT;
      const at = (secs) => {
        const s = psy.advance(Math.round(secs * psy.stepsPerSecond));
        return { t: s.run.roundT, x: s.holes[0].x, y: s.holes[0].y };
      };
      const a = at(5 - t0);
      const b = at(5);
      // Carry 2, stand on the court centre while the hole is away from it: no bank.
      psy.command({ type: 'teleport', x: -6, y: 6 });
      psy.advance(5);
      pickUpRow(2);
      psy.clearEvents();
      let s = psy.state();
      const away = Math.hypot(s.holes[0].x, s.holes[0].y);
      psy.command({ type: 'teleport', x: 0, y: 0 });
      s = psy.advance(1);
      const atCentre = { banks: evs('bank').length, holeFromCentre: Math.hypot(s.holes[0].x, s.holes[0].y) };
      // Then chase the hole and walk in.
      for (let i = 0; i < 600 && !evs('bank').length; i++) {
        const h = s.holes[0];
        const dx = h.x - s.player.x;
        const dy = h.y - s.player.y;
        const m = Math.hypot(dx, dy) || 1;
        psy.feed({ stick: [dx / m, dy / m] });
        s = psy.advance(1);
      }
      psy.feed({});
      const bank = evs('bank')[0] ?? null;
      return { a, b, away, atCentre, bank: bank && { hx: bank.hx, hy: bank.hy, px: bank.x, py: bank.y, main: bank.main }, period: psy.tuning().rules.twists.movingHole };`;
    const hole = await effect(HOLE);

    // Short clock: the next round's length.
    const CLOCK = `
      const { toHome } = helpers;
      toHome();
      psy.command({ type: 'set', nextTwist: 'shortClock' });
      psy.command({ type: 'nextRound' });
      const s = psy.advance(1);
      return { twists: s.run.twists, timeLeft: s.run.timeLeft + 1 / psy.stepsPerSecond };`;
    const clock = await effect(CLOCK);

    // Bumper herd: six defenders added without a kind, with and without the twist.
    const HERD = `
      const kinds = () => {
        psy.command({ type: 'clearDefenders' });
        psy.advance(1);
        for (let i = 0; i < 6; i++) psy.command({ type: 'addDefender', at: [-10 + i * 4, -6] });
        return psy.advance(1).defenders.map((d) => d.type);
      };
      const plain = kinds();
      psy.command({ type: 'set', twists: ['bumperHerd'] });
      psy.advance(1);
      return { plain, herd: kinds() };`;
    const herd = await effect(HERD);
    await settle(page);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    const R = await page.evaluate(() => globalThis.__psy.tuning().rules);
    const T = R.twists;

    // Arrival and stacking.
    const due = (n) => n >= T.firstRound && (n - T.firstRound) % T.every === 0;
    let had = [];
    for (const a of arrive) {
      const next = a.round + 1;
      const want = due(next) && had.length < T.pool.length;
      expect(!!a.next === want, `at home after round ${a.round}: next twist ${a.next}, want ${want ? 'one' : 'none'}`);
      expect(a.shown.warning === want, `home after round ${a.round}: warning ${a.shown.warning ? 'shown' : 'hidden'}, want ${want ? 'shown' : 'hidden'}`);
      if (want) {
        expect(!had.includes(a.next) && T.pool.includes(a.next), `round ${next}'s twist ${a.next} is new and in the pool`);
        had = had.concat(a.next);
      }
      expect(JSON.stringify(a.after.twists) === JSON.stringify(had), `round ${a.after.round}: twists ${a.after.twists.join(',')}, want ${had.join(',')}`);
      expect(a.hud.length === had.length, `round ${a.after.round}: HUD shows ${a.hud.length} twist labels, want ${had.length}`);
    }
    const arrivals = arrive.filter((a) => a.next).map((a) => `${a.round + 1}:${a.next}`);
    expect(had.length === T.pool.length, `only ${had.length} twists arrived by round ${arrive.at(-1).after.round}`);

    // Greedy grabbers.
    const G = T.greedyGrabbers;
    expect(Math.abs(grab.greedy / grab.plain - G.speed) < 0.06, `grabber chase speed ${grab.plain.toFixed(2)} -> ${grab.greedy.toFixed(2)} (x${(grab.greedy / grab.plain).toFixed(2)}), want x${G.speed}`);
    expect(grab.steal.n === G.steal && grab.steal.loot !== null && grab.steal.loot2 !== null && grab.steal.chain === grab.loaded - G.steal, `greedy steal: ${JSON.stringify(grab.steal)}, from ${grab.loaded}`);

    // Moving hole.
    const M = hole.period;
    const want = (t) => {
      const a = (t / M.period) * Math.PI * 2;
      return [Math.cos(a) * M.radius, Math.sin(a) * M.radius];
    };
    // The hole is placed at the start of each step, from the round's clock before that step's tick.
    const step = 1 / (await page.evaluate(() => globalThis.__psy.stepsPerSecond));
    for (const p of [hole.a, hole.b]) {
      const [x, y] = want(p.t - step);
      expect(Math.hypot(p.x - x, p.y - y) < 0.01, `the hole at ${p.t.toFixed(2)} s is at (${p.x.toFixed(2)}, ${p.y.toFixed(2)}), want (${x.toFixed(2)}, ${y.toFixed(2)})`);
    }
    expect(hole.atCentre.banks === 0 && hole.atCentre.holeFromCentre > R.bankRadius + 0.5, `standing on the court centre with the hole ${hole.atCentre.holeFromCentre.toFixed(2)} away: ${hole.atCentre.banks} banks, want 0`);
    expect(hole.bank && hole.bank.main && Math.hypot(hole.bank.hx, hole.bank.hy) > M.radius - 0.01, `the bank in the moving hole: ${JSON.stringify(hole.bank)}`);

    // Short clock.
    const want2 = R.round.time - T.shortClock.seconds;
    expect(clock.twists.includes('shortClock') && Math.abs(clock.timeLeft - want2) < 0.01, `short clock: round of ${clock.timeLeft.toFixed(2)} s, want ${want2}`);

    // Bumper herd.
    const every = T.bumperHerd.every;
    expect(herd.herd.every((k, i) => i % every !== 0 || k === 'bumper'), `with the herd: ${herd.herd.join(', ')}; want every ${every}nd a bumper`);
    expect(herd.plain.join() === R.spawnOrder.slice(0, 6).join(), `without the herd: ${herd.plain.join(', ')}; want the spawn order`);
    const bumpers = (list) => list.filter((k) => k === 'bumper').length;

    return `arrived ${arrivals.join(', ')} and stacked; greedy: chase x${(grab.greedy / grab.plain).toFixed(2)}, stole ${grab.steal.n}; ` +
      `moving hole on its circle, a bank at (${hole.bank.hx.toFixed(1)}, ${hole.bank.hy.toFixed(1)}), none at the centre; short clock ${want2} s; ` +
      `herd: ${bumpers(herd.herd)} of 6 bumpers (${bumpers(herd.plain)} without)`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, twists);

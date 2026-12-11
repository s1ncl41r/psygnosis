// Target rounds and the pick (WO16):
// - round 1's target is rules.target.first (20); banking up to it ends the round on that bank, with a
//   targetReached event and no buzzer or ticks;
// - the pick shows 4 orbs, one of them the heal, all different; touching one applies it, the others go, and
//   round 2 starts with target first + perRound (26) and more defenders;
// - the heal orb heals rules.pick.heal (2), and nothing at full health;
// - trampoline, wall, overtime and patchUp are never offered in 30 picks; the same seed gives the same picks;
// - health reaching zero mid-round ends the run.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

const PICKS = 30;
const SHELVED = ['trampoline', 'wall', 'overtime', 'patchUp'];

// PICKS pick phases in a row (each round ended at once; the heal taken each time, so the mutation pool stays
// full). Returns every offer, in order.
async function offers(game) {
  const { page, errors } = await openGame(game, { mode: 'run', hash: 'classic' });
  try {
    const r = await page.evaluate(([DRIVE, n]) => {
      const psy = globalThis.__psy;
      const { toPick, takeOrb } = eval(DRIVE);
      psy.command({ type: 'set', hp: 99, maxHp: 99 });
      const seen = [];
      for (let i = 0; i < n; i++) {
        const s = toPick();
        if (s.run.phase !== 'pick') return { seen, stuck: s.run.phase };
        seen.push(s.run.orbs.map((o) => o.item));
        takeOrb('heal');
        let q = psy.state();
        for (let k = 0; k < 300 && q.run.phase !== 'play'; k++) q = psy.advance(1);
      }
      return { seen };
    }, [DRIVE, PICKS]);
    expect(errors.length === 0, `page error: ${errors[0]}`);
    return r;
  } finally {
    await page.close();
  }
}

export default async function target(game) {
  // The default court, so each round brings its defenders (health set high, so none of them ends the run).
  // (WO17) Every page here is #classic: WO16's targets count spheres (Rift rules count value: rift.mjs).
  const { page, errors } = await openGame(game, { mode: 'run', scene: 'default', hash: 'classic' });
  let r;
  try {
    r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { walkTo, pickUpRow, takeOrb, evs } = eval(DRIVE);
      const rules = psy.tuning().rules;
      psy.command({ type: 'set', hp: 99, maxHp: 99 });
      psy.advance(60);
      const start = psy.state();
      const defs1 = start.defenders.length;

      // Bank three short of the target, then carry exactly enough in: the round ends on that bank.
      psy.command({ type: 'set', banked: start.run.target - 3 });
      pickUpRow(3);
      psy.clearEvents();
      walkTo(0, 0, 0.1, 900, (q) => q.run.phase !== 'play');
      psy.advance(1);
      const atBank = psy.state();
      const reached = evs('targetReached');
      const bankEvs = evs('bank').length + evs('dunk').length;
      const buzz = evs('buzzer').length + evs('tick').length;

      // Through the clear, into the pick. The heal takes health 2 down to full.
      let s = psy.state();
      for (let i = 0; i < 300 && s.run.phase !== 'pick'; i++) s = psy.advance(1);
      const orbs = s.run.orbs.map((o) => o.item);
      const courtEmpty = s.defenders.length === 0 && s.blocks.filter((b) => b.state !== 'carried').length === 0;
      // A mutation (the first offered) is taken; the heal is checked on its own page below.
      const item = orbs.find((o) => o !== 'heal');
      psy.clearEvents();
      takeOrb(item);
      const took = psy.state();
      const picked = evs('picked');
      const gone = evs('pickGone').length;
      s = took;
      for (let i = 0; i < 300 && s.run.phase !== 'play'; i++) s = psy.advance(1);
      psy.advance(60);
      const r2 = psy.state();
      return {
        target1: start.run.target, first: rules.target.first, perRound: rules.target.perRound, healN: rules.pick.heal,
        reached, bankEvs, buzz, phaseAtBank: atBank.run.phase, carriedAtBank: atBank.chain.length,
        orbs, courtEmpty, item, owned: took.run.owned[item] ?? 0, picked, gone, orbsAfter: took.run.orbs.length,
        round2: r2.run.round, target2: r2.run.target, banked2: r2.run.banked, defs1, defs2: r2.defenders.length,
      };
    }, DRIVE);
    expect(errors.length === 0, `page error: ${errors[0]}`);
  } finally {
    await page.close();
  }
  expect(r.target1 === r.first && r.first === 20, `round 1's target is ${r.target1}, want ${r.first} (20)`);
  expect(r.reached.length === 1 && r.reached[0].banked >= r.target1, `targetReached: ${JSON.stringify(r.reached)}`);
  expect(r.bankEvs === 1, `${r.bankEvs} banks to reach the target from 3 short with 3 carried, want 1`);
  expect(r.buzz === 0, `${r.buzz} buzzer or tick events in the target loop, want 0`);
  expect(r.phaseAtBank === 'clear' && r.carriedAtBank === 0, `after the bank: phase ${r.phaseAtBank}, carrying ${r.carriedAtBank}`);
  expect(r.orbs.length === 4 && r.orbs.filter((o) => o === 'heal').length === 1 && new Set(r.orbs).size === 4,
    `the pick offered ${r.orbs.join(', ')}: want 4 different orbs, one of them the heal`);
  expect(r.courtEmpty, 'the court was not empty in the pick');
  expect(r.owned === 1 && r.picked.length === 1 && r.picked[0].item === r.item, `taking ${r.item}: owned ${r.owned}, picked ${JSON.stringify(r.picked)}`);
  expect(r.gone === 3 && r.orbsAfter === 0, `taking an orb: ${r.gone} others shattered, ${r.orbsAfter} left; want 3 and 0`);
  expect(r.round2 === 2 && r.target2 === r.first + r.perRound && r.target2 === 26 && r.banked2 === 0,
    `round 2: round ${r.round2}, target ${r.target2} (want 26), banked ${r.banked2}`);
  expect(r.defs2 > r.defs1, `round 2 started with ${r.defs2} defenders, round 1 with ${r.defs1}: want more`);

  // The heal: from 2 below max it heals rules.pick.heal; at full it does nothing.
  const h = await openGame(game, { mode: 'run', hash: 'classic' });
  let H;
  try {
    H = await h.page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { toPick, takeOrb } = eval(DRIVE);
      const heal = (hp) => {
        const s = toPick();
        psy.command({ type: 'set', hp });
        psy.advance(1);
        const before = psy.state().hp;
        const after = takeOrb('heal').hp;
        let q = psy.state();
        for (let k = 0; k < 300 && q.run.phase !== 'play'; k++) q = psy.advance(1);
        return { before, after, max: s.maxHp, phase: s.run.phase };
      };
      const low = heal(psy.state().maxHp - 3);
      const full = heal(psy.state().maxHp);
      return { low, full, heals: psy.state().stats.heals };
    }, DRIVE);
    expect(h.errors.length === 0, `page error: ${h.errors[0]}`);
  } finally {
    await h.page.close();
  }
  expect(H.low.after - H.low.before === r.healN, `the heal orb healed ${H.low.before} to ${H.low.after}, want +${r.healN}`);
  expect(H.full.after === H.full.max && H.full.before === H.full.max, `the heal at full health: ${H.full.before} to ${H.full.after}`);
  expect(H.heals === 2, `stats counted ${H.heals} heals, want 2`);

  // Death mid-round ends the run.
  const d = await openGame(game, { mode: 'run', hash: 'classic' });
  let D;
  try {
    D = await d.page.evaluate(() => {
      const psy = globalThis.__psy;
      psy.command({ type: 'set', hp: 1 });
      psy.advance(1);
      const p = psy.state().player;
      psy.command({ type: 'addDefender', kind: 'bumper', at: [p.x + 4, p.y] });
      let s = psy.state();
      for (let i = 0; i < 40 * psy.stepsPerSecond && !s.over; i++) s = psy.advance(1);
      return { over: s.over, hp: s.hp, phase: s.run.phase, banked: s.run.banked, target: s.run.target, why: s.stats.endedBy?.why };
    });
    expect(d.errors.length === 0, `page error: ${d.errors[0]}`);
  } finally {
    await d.page.close();
  }
  expect(D.over && D.hp <= 0 && D.phase === 'play' && D.why === 'charged', `death mid-round: over ${D.over}, health ${D.hp}, phase ${D.phase}, why ${D.why}`);

  // 30 picks: nothing shelved is ever offered; the same seed gives the same picks.
  const a = await offers(game);
  const b = await offers(game);
  expect(!a.stuck && a.seen.length === PICKS, `only ${a.seen.length} picks reached (stuck in ${a.stuck})`);
  const shelvedSeen = a.seen.flat().filter((id) => SHELVED.includes(id));
  expect(shelvedSeen.length === 0, `shelved items offered: ${shelvedSeen.join(', ')}`);
  expect(a.seen.every((o) => o.length === 4 && o.includes('heal') && new Set(o).size === 4), 'a pick did not offer 4 different orbs with the heal');
  expect(JSON.stringify(a.seen) === JSON.stringify(b.seen), 'the same seed gave different picks');
  const kinds = new Set(a.seen.flat());
  return `target ${r.target1} reached on one bank (no buzzer); pick ${r.orbs.join('/')}, took ${r.item}; round 2 target ${r.target2}, ` +
    `defenders ${r.defs1} -> ${r.defs2}; heal +${r.healN}, nothing at full; death ends the run; ${PICKS} picks offered ` +
    `${kinds.size - 1} mutations, none shelved, same twice`;
}

runIfMain(import.meta.url, target);

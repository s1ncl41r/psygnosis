// The pitch as levels (WO20): three touches, one score.
// - Touching an idle bumper costs 1 and gives hitSafe; a second touch inside hitSafe costs nothing; touching a
//   dizzy one costs nothing; a ground dash into an idle bumper empty-handed knocks it down unhurt; the same dash
//   while carrying costs 1.
// - A Leaper's swat costs 1; landing on a bumper's head is safe (empty-handed or carrying); a grabber's touch
//   steals and costs nothing (and costs 1 with grabberHurts on); a hugger's touch costs 1 instead of latching.
// - The third touch is out; within outPause + 0.1 s the player is at the start with full health, the defenders at
//   their homes, the spheres in the same places as the first attempt; attempts went up by 1. The restart action
//   does the same at once.
// - A walk-in of 1 wins bronze (a walk-in of gold's load too); a dunk of `silver` earns silver; of `gold`, gold.
//   The winning spheres are added to the saved total.
// - No health pickups appear. Same seed and inputs, same attempt.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

// In-page: a fresh match on team (the card up), started through the card's confirm.
const FRESH = `(team = 'bouncers') => {
  const psy = globalThis.__psy;
  psy.restart('pitch', team);
  psy.feed({ confirm: true }, 1);
  psy.advance(1);
  psy.feed({});
  psy.advance(1);
  psy.clearEvents();
  return psy.state();
}`;

// The touch rules, on an empty pitch (a check adds exactly the defenders it needs).
async function touches(game) {
  const { page, errors } = await openGame(game, { mode: 'pitch', scene: 'empty' });
  try {
    const r = await page.evaluate(([DRIVE, FRESH]) => {
      const psy = globalThis.__psy;
      const { pickUpRow, evs } = eval(DRIVE);
      const fresh = eval(FRESH);
      const sps = psy.stepsPerSecond;
      const R = psy.tuning().rules;
      const out = {};
      const def = (s, type) => s.defenders.find((d) => d.type === type);
      // Add one defender of `type` at (x, y); returns it.
      const add = (type, x, y) => {
        psy.command({ type: 'addDefender', kind: type, at: [x, y] });
        return def(psy.advance(1), type);
      };
      // Put the player beside defender d (touching distance, on the ground), and step once.
      const touch = (d, gap = 1.0) => {
        psy.command({ type: 'teleport', x: d.x - gap, y: d.y });
        return psy.advance(1);
      };

      // --- An idle bumper: 1, then nothing inside hitSafe ---
      let s = fresh();
      out.hits = { start: s.hp, max: s.maxHp };
      let b = add('bumper', -20, 0);
      s = touch(b);
      const hit = evs('hit')[0] ?? null;
      out.idle = { hp: s.hp, safe: s.player.safe, hit: hit && { charge: hit.charge, kind: hit.kind }, latched: false, st: b.st };
      b = def(s, 'bumper');
      s = touch(b);
      out.insideSafe = { hp: s.hp, safe: s.player.safe };

      // --- A dash into an idle bumper, empty-handed: it's knocked down, you're unhurt; then touching it dizzy ---
      s = fresh();
      b = add('bumper', -20, 0);
      psy.command({ type: 'teleport', x: b.x - 2.4, y: b.y });
      psy.advance(1);
      psy.feed({ stick: [1, 0], tackle: true }, 1);
      for (let i = 0; i < 0.6 * sps && !evs('tackleHit').length; i++) s = psy.advance(1);
      psy.feed({});
      s = psy.advance(Math.round(0.4 * sps));
      b = def(s, 'bumper');
      out.dash = { tackleHit: evs('tackleHit').length, hp: s.hp, dizzy: b.dizzy };
      s = touch(b, 0.9);
      out.dizzy = { hp: s.hp, dizzy: def(s, 'bumper').dizzy };

      // --- The same dash while carrying: a dodge, and it costs 1 ---
      s = fresh();
      pickUpRow(1);
      s = psy.state();
      b = add('bumper', s.player.x + 2.4, s.player.y);
      psy.clearEvents();
      psy.feed({ stick: [1, 0], tackle: true }, 1);
      for (let i = 0; i < 0.8 * sps && !evs('hit').length; i++) s = psy.advance(1);
      psy.feed({});
      out.carryDash = { carried: 1, tackles: evs('tackle').length, tackleHit: evs('tackleHit').length, hits: evs('hit').length, hp: s.hp, dizzy: def(s, 'bumper').dizzy };

      // --- Landing on a bumper's head: empty-handed (a stomp) and carrying (a bounce) ---
      const land = (carry) => {
        let q = fresh();
        if (carry) pickUpRow(1);
        const bb = add('bumper', -22, 0);
        psy.command({ type: 'teleport', x: bb.x, y: bb.y, z: 1.8 });
        psy.clearEvents();
        for (let i = 0; i < sps && !evs('stomp').length && !evs('bounce').length; i++) q = psy.advance(1);
        q = psy.advance(3);
        return { hp: q.hp, stomps: evs('stomp').length, bounces: evs('bounce').length, hits: evs('hit').length };
      };
      out.head = land(false);
      out.headCarry = land(true);

      // --- A grabber's touch steals and costs nothing; with grabberHurts it costs 1 ---
      s = fresh();
      pickUpRow(2);
      s = psy.state();
      add('grabber', s.player.x + 4, s.player.y);
      psy.clearEvents();
      for (let i = 0; i < 4 * sps && !evs('steal').length; i++) s = psy.advance(1);
      s = psy.advance(10);
      out.grabber = { steals: evs('steal').length, hp: s.hp, hits: evs('hit').length };
      psy.setTuning('rules', 'sudden.grabberHurts', true);
      s = fresh();
      const gr = add('grabber', -20, 0);
      s = touch(gr, 0.85);
      out.grabberHurts = { hp: s.hp, hits: evs('hit').length };
      psy.setTuning('rules', 'sudden.grabberHurts', false);

      // --- A hugger's touch costs 1 instead of latching ---
      s = fresh();
      const hg = add('hugger', -20, 0);
      s = touch(hg, 0.95);
      s = psy.advance(3);
      out.hugger = { hp: s.hp, hugs: evs('hug').length, latched: s.defenders.some((d) => d.latched), hits: evs('hit').length };

      // --- A Leaper's swat costs 1 ---
      s = fresh();
      psy.command({ type: 'teleport', x: -6, y: 4 });
      psy.advance(10);
      const lp = add('leaper', 1, 4);
      psy.clearEvents();
      for (let i = 0; i < 4 * sps && !evs('coil').length; i++) s = psy.advance(1);
      psy.advance(10);
      const before = psy.state().hp;
      // (WO23) A full jump: held through the tap window, then let go. (WO25: with the charged jump off, the jump fires
      // on the press: hold it to the peak.)
      const F = psy.tuning().feel;
      psy.feed({ jump: true }, F.chargeJump.on ? Math.ceil(F.chargeJump.tapTime * sps) + 2 : Math.ceil((F.jumpPower / F.gravity) * sps) + 2);
      for (let i = 0; i < 2 * sps && !evs('swat').length; i++) s = psy.advance(1);
      psy.feed({});
      s = psy.advance(3);
      const sw = evs('hit').find((e) => e.swat) ?? null;
      out.swat = { coils: evs('coil').length, swats: evs('swat').length, before, hp: s.hp, hit: sw && { by: sw.by === lp.id, charge: sw.charge } };
      return out;
    }, [DRIVE, FRESH]);
    expect(errors.length === 0, `page error: ${errors[0]}`);
    return r;
  } finally {
    await page.close();
  }
}

// Out and the retry, the restart action, no health pickups: on the default scene (the team on the pitch).
async function attempts(game) {
  const { page, errors } = await openGame(game, { mode: 'pitch', scene: 'default' });
  try {
    const r = await page.evaluate(([DRIVE, FRESH]) => {
      const psy = globalThis.__psy;
      const { evs } = eval(DRIVE);
      const fresh = eval(FRESH);
      const sps = psy.stepsPerSecond;
      const R = psy.tuning().rules;
      const out = { sps, outPause: R.sudden.outPause };
      const spheres = (s) => s.blocks.map((b) => [b.x, b.y].map((v) => Math.round(v * 1e5)).join(',')).sort().join(';');
      const homeDist = (d) => Math.hypot(d.x - d.home.x, d.y - d.home.y);
      psy.restart('pitch', 'bouncers');
      const s0 = psy.state();
      out.first = { spheres: spheres(s0), n: s0.blocks.length, attempt: s0.match.attempt, hp: s0.hp, sudden: s0.match.sudden, phase: s0.match.phase, start: [s0.player.x, s0.player.y] };
      let s = fresh();

      // --- The third touch: out, then the retry ---
      psy.command({ type: 'set', hp: 1 });
      const b = s.defenders.find((d) => d.type === 'bumper' && d.home);
      psy.command({ type: 'teleport', x: b.x - 1.0, y: b.y });
      let outTick = null;
      for (let i = 0; i < 2 * sps && outTick === null; i++) {
        s = psy.advance(1);
        outTick = evs('out')[0]?.tick ?? null;
      }
      const o = evs('out')[0] ?? null;
      let retryTick = null;
      let at = null;
      for (let i = 0; i < 2 * sps && retryTick === null; i++) {
        s = psy.advance(1);
        const e = evs('retry')[0];
        if (e) {
          retryTick = e.tick;
          at = s;
        }
      }
      out.out = {
        ev: o && { kind: o.kind, by: o.by === b.id }, outTick, retryTick, over: s.over,
        retry: at && {
          attempt: at.match.attempt, hp: at.hp, maxHp: at.maxHp, x: at.player.x, y: at.player.y, spheres: spheres(at), n: at.blocks.length,
          homes: at.defenders.filter((d) => d.home).map(homeDist), goal: at.defenders.filter((d) => d.goal).length, chain: at.chain.length, time: at.match.time,
        },
        words: evs('out').length,
      };

      // --- The restart action: the same reset at once ---
      psy.feed({ stick: [1, 0] });
      psy.advance(Math.round(1.5 * sps));
      psy.feed({});
      psy.clearEvents();
      const moved = psy.state().player.x;
      psy.feed({ restart: true }, 1);
      s = psy.advance(1);
      psy.feed({});
      out.restart = {
        moved, attempt: s.match.attempt, retry: evs('retry').length, x: s.player.x, y: s.player.y, hp: s.hp,
        spheres: spheres(s) === out.first.spheres, homes: s.defenders.filter((d) => d.home).map(homeDist),
      };

      // --- No health pickups: hurt (1 of 3 health), standing at the start for 100 s ---
      psy.command({ type: 'set', hp: 1 });
      psy.clearEvents();
      for (let i = 0; i < 100; i++) psy.advance(sps);
      s = psy.state();
      const kinds = evs('pickupSpawn').map((e) => e.kind);
      out.pickups = { kinds, health: kinds.filter((k) => k === 'health').length, hp: s.hp, weight: R.pickups.weights.health };
      return out;
    }, [DRIVE, FRESH]);
    expect(errors.length === 0, `page error: ${errors[0]}`);
    return r;
  } finally {
    await page.close();
  }
}

// Medals by load, and the saved sphere total.
async function wins(game) {
  const { page, errors } = await openGame(game, { mode: 'pitch', scene: 'empty' });
  try {
    const r = await page.evaluate(([DRIVE, FRESH]) => {
      const psy = globalThis.__psy;
      const { pickUpRow, evs } = eval(DRIVE);
      const fresh = eval(FRESH);
      const G = psy.tuning().rules.pitch.goal;
      const team = psy.tuning().teams[0];
      psy.ladder.reset();
      const out = [];
      // Carry n spheres to the goal: a walk-in (on the ground) or a dunk (from above the rim).
      const score = (n, dunk) => {
        fresh();
        pickUpRow(n);
        const carried = psy.state().chain.length;
        psy.clearEvents();
        psy.command({ type: 'teleport', x: G.x, y: G.y, z: dunk ? 1.6 : 0 });
        let s = psy.state();
        for (let i = 0; i < 30 && !s.over; i++) s = psy.advance(1);
        const mo = evs('matchOver')[0] ?? null;
        out.push({
          n, dunk, carried, over: s.over, medal: mo?.medal ?? null, beaten: mo?.beaten, evN: mo?.n, evDunk: mo?.dunk, attempts: mo?.attempts,
          chimes: evs('medal').length, view: psy.pitchScreens().view, spheres: psy.ladder.spheres(),
        });
      };
      score(1, false);
      score(team.silver, true);
      score(team.gold, true);
      score(team.gold, false);
      score(team.silver - 1, true);
      const rec = psy.ladder.best('bouncers');
      return { out, team: { silver: team.silver, gold: team.gold }, rec, total: psy.ladder.spheres(), stateSpheres: psy.ladder.state().spheres };
    }, [DRIVE, FRESH]);
    // The total survives a reload.
    await page.reload();
    await page.waitForFunction(() => globalThis.__psy);
    r.reloaded = await page.evaluate(() => globalThis.__psy.ladder.spheres());
    await page.evaluate(() => globalThis.__psy.ladder.reset());
    expect(errors.length === 0, `page error: ${errors[0]}`);
    return r;
  } finally {
    await page.close();
  }
}

// The same scripted attempt twice: a run at the first line, touches, an out and the retry, then more running.
async function replay(game) {
  const { page, errors } = await openGame(game, { mode: 'pitch', scene: 'default' });
  try {
    const r = await page.evaluate((FRESH) => {
      const psy = globalThis.__psy;
      eval(FRESH)();
      const sticks = [[1, 0], [1, -0.4], [1, 0.3], [0.6, 1], [1, 0], [1, -1], [1, 0], [1, 0.5]];
      const path = [];
      sticks.forEach((stick, k) => {
        psy.feed({ stick, jump: k % 3 === 2, tackle: k % 4 === 1 });
        for (let i = 0; i < 60; i++) psy.advance(1);
        const s = psy.state();
        path.push([s.player.x, s.player.y, s.hp, s.match.attempt, s.match.time, s.chain.length, ...s.defenders.map((d) => d.x + d.y)].map((v) => Math.round(v * 1e4)));
      });
      const ev = psy.events();
      return { path: JSON.stringify(path), touches: ev.filter((e) => e.type === 'hit').length, outs: ev.filter((e) => e.type === 'out').length };
    }, FRESH);
    expect(errors.length === 0, `page error: ${errors[0]}`);
    return r;
  } finally {
    await page.close();
  }
}

export default async function sudden(game) {
  const t = await touches(game);
  expect(t.hits.start === 3 && t.hits.max === 3, `an attempt starts with ${t.hits.start}/${t.hits.max} health, want 3/3`);
  expect(t.idle.hp === 2 && t.idle.safe > 0 && t.idle.hit && t.idle.hit.charge === false && t.idle.hit.kind === 'bumper',
    `touching an idle bumper: hp ${t.idle.hp}, safe ${t.idle.safe}, hit ${JSON.stringify(t.idle.hit)}; want 2, safe, a non-charge hit`);
  expect(t.insideSafe.hp === 2, `a second touch inside hitSafe cost something: hp ${t.insideSafe.hp}`);
  expect(t.dash.tackleHit === 1 && t.dash.hp === 3 && t.dash.dizzy > 0, `an empty-handed dash into a bumper: ${JSON.stringify(t.dash)}; want it knocked down, hp 3`);
  expect(t.dizzy.hp === 3, `touching a dizzy bumper cost something: ${JSON.stringify(t.dizzy)}`);
  expect(t.carryDash.tackles === 1 && t.carryDash.tackleHit === 0 && t.carryDash.hp === 2,
    `a carrying dash into a bumper: ${JSON.stringify(t.carryDash)}; want a dodge (no tackle hit) that costs 1`);
  expect(t.head.stomps === 1 && t.head.hp === 3 && t.head.hits === 0, `landing on a bumper's head empty-handed: ${JSON.stringify(t.head)}; want a stomp, hp 3`);
  expect(t.headCarry.bounces === 1 && t.headCarry.hp === 3 && t.headCarry.hits === 0, `landing on a bumper's head carrying: ${JSON.stringify(t.headCarry)}; want a bounce, hp 3`);
  expect(t.grabber.steals >= 1 && t.grabber.hp === 3 && t.grabber.hits === 0, `a grabber's touch: ${JSON.stringify(t.grabber)}; want a steal and hp 3`);
  expect(t.grabberHurts.hp === 2 && t.grabberHurts.hits === 1, `with grabberHurts on, a grabber's touch: ${JSON.stringify(t.grabberHurts)}; want hp 2`);
  expect(t.hugger.hp === 2 && t.hugger.hugs === 0 && !t.hugger.latched, `a hugger's touch: ${JSON.stringify(t.hugger)}; want hp 2, no latch`);
  expect(t.swat.swats === 1 && t.swat.hp === t.swat.before - 1 && t.swat.hit?.by, `a Leaper's swat: ${JSON.stringify(t.swat)}; want 1 swat costing 1`);

  const a = await attempts(game);
  expect(a.first.sudden && a.first.hp === 3 && a.first.attempt === 1 && a.first.n === 20, `the first attempt: ${JSON.stringify({ ...a.first, spheres: undefined })}`);
  const o = a.out;
  expect(o.ev && o.ev.kind === 'bumper' && o.ev.by && o.outTick !== null, `the third touch gave no out event: ${JSON.stringify(o.ev)}`);
  expect(o.retryTick !== null && !o.over, `no retry after the out (over ${o.over})`);
  const after = (o.retryTick - o.outTick) / a.sps;
  expect(after <= a.outPause + 0.1 + 1e-9, `the retry came ${after.toFixed(3)} s after the out, want within outPause ${a.outPause} + 0.1`);
  const q = o.retry;
  expect(q.attempt === 2 && q.hp === 3 && q.maxHp === 3 && q.x === a.first.start[0] && q.y === a.first.start[1] && q.chain === 0,
    `the retry: attempt ${q.attempt}, hp ${q.hp}/${q.maxHp}, at (${q.x}, ${q.y}), carrying ${q.chain}`);
  expect(q.homes.length > 0 && q.homes.every((d) => d < 1) && q.goal === 1, `the retry's defenders: ${q.homes.map((d) => d.toFixed(2))} from home, ${q.goal} at the goal`);
  expect(q.n === 20 && q.spheres === a.first.spheres, `the retry's ${q.n} spheres are not where the first attempt's were`);
  const rs = a.restart;
  expect(rs.moved > a.first.start[0] + 3 && rs.attempt === 3 && rs.retry === 1 && rs.x === a.first.start[0] && rs.hp === 3 && rs.spheres && rs.homes.every((d) => d < 1),
    `the restart action: ${JSON.stringify(rs)}`);
  expect(a.pickups.kinds.length > 0 && a.pickups.health === 0 && a.pickups.hp === 1 && a.pickups.weight > 0,
    `100 s hurt on the pitch: pickups ${a.pickups.kinds.join(', ')}; want some, none of them health`);

  const w = await wins(game);
  const [walk1, silver, gold, walkBig, under] = w.out;
  const ok = (x, n, dunk, medal) => x.carried === n && x.over && x.beaten && x.medal === medal && x.evN === n && x.evDunk === dunk && x.view === 'over';
  expect(ok(walk1, 1, false, 'bronze') && walk1.chimes === 1, `a walk-in of 1: ${JSON.stringify(walk1)}; want bronze`);
  expect(ok(silver, w.team.silver, true, 'silver') && silver.chimes === 2, `a dunk of ${w.team.silver}: ${JSON.stringify(silver)}; want silver`);
  expect(ok(gold, w.team.gold, true, 'gold') && gold.chimes === 3, `a dunk of ${w.team.gold}: ${JSON.stringify(gold)}; want gold`);
  expect(ok(walkBig, w.team.gold, false, 'bronze'), `a walk-in of ${w.team.gold}: ${JSON.stringify(walkBig)}; want bronze`);
  expect(ok(under, w.team.silver - 1, true, 'bronze'), `a dunk of ${w.team.silver - 1}: ${JSON.stringify(under)}; want bronze`);
  const sum = w.out.reduce((n, x) => n + x.n, 0);
  expect(w.total === sum && w.stateSpheres === sum && w.reloaded === sum, `the saved sphere total is ${w.total} (${w.reloaded} after a reload), want ${sum}`);
  expect(w.rec.beaten && w.rec.medal === 'gold' && w.rec.bestLoad === w.team.gold && w.rec.firstWin === 1 && w.rec.bestTime !== null,
    `the ladder's record: ${JSON.stringify(w.rec)}`);

  const r1 = await replay(game);
  const r2 = await replay(game);
  expect(r1.path === r2.path, 'the same seed and inputs gave two different attempts');

  return `idle touch 3 -> 2, safe ${t.idle.safe.toFixed(2)} s; dash knocks down empty-handed, costs 1 carrying; swat, hugger cost 1; ` +
    `head and grabber safe; out -> retry in ${after.toFixed(2)} s, same ${q.n} spheres; restart at once; ` +
    `${a.pickups.kinds.length} pickups in 100 s, no health; walk-in 1 bronze, dunk ${w.team.silver} silver, dunk ${w.team.gold} gold; ` +
    `${sum} spheres saved; replay: ${r1.touches} touches, ${r1.outs} outs, same both times`;
}

runIfMain(import.meta.url, sudden);

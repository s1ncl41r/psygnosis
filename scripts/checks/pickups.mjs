// Pickups (WO16):
// - the first appears no sooner than rules.pickups.first (8 s) into a round; none is health while health is full;
// - they vanish after rules.pickups.life; the same seed gives the same pickups;
// - each kind does what it says: health +1; stamina to full and moves free; magnet pulls a sphere 4 away in; moon
//   raises the jump peak; bowling knocks a grabber dizzy; freeze slows a bumper's charge.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

const WATCH_S = 150;

// A round of the run on the empty court with pickups switched on, the player standing still at full health:
// every pickup that appears (tick, kind) and every one that vanishes untaken.
async function spawns(game) {
  const { page, errors } = await openGame(game, { mode: 'run' });
  try {
    const r = await page.evaluate((secs) => {
      const psy = globalThis.__psy;
      psy.command({ type: 'set', pickups: true });
      const t0 = psy.advance(1).tick;
      psy.clearEvents();
      psy.advance(secs * psy.stepsPerSecond);
      const ev = psy.events();
      const s = psy.state();
      return {
        t0, hz: psy.stepsPerSecond, hp: s.hp, maxHp: s.maxHp,
        spawned: ev.filter((e) => e.type === 'pickupSpawn').map((e) => ({ tick: e.tick, kind: e.kind, id: e.id, x: e.x, y: e.y })),
        gone: ev.filter((e) => e.type === 'pickupGone').map((e) => ({ tick: e.tick, kind: e.kind, x: e.x, y: e.y })),
        taken: ev.filter((e) => e.type === 'pickupTaken').length,
      };
    }, WATCH_S);
    expect(errors.length === 0, `page error: ${errors[0]}`);
    return r;
  } finally {
    await page.close();
  }
}

export default async function pickups(game) {
  const P = await (async () => {
    const { page } = await openGame(game);
    try {
      return await page.evaluate(() => globalThis.__psy.tuning().rules.pickups);
    } finally {
      await page.close();
    }
  })();

  const a = await spawns(game);
  const b = await spawns(game);
  expect(a.spawned.length >= 4, `${a.spawned.length} pickups in ${WATCH_S} s, want at least 4`);
  const firstS = (a.spawned[0].tick - a.t0) / a.hz;
  expect(firstS >= P.first - 0.05, `the first pickup came ${firstS.toFixed(2)} s in, want no sooner than ${P.first}`);
  expect(a.hp === a.maxHp && a.spawned.every((q) => q.kind !== 'health'), `a health pickup appeared at full health: ${a.spawned.map((q) => q.kind).join(', ')}`);
  expect(a.taken === 0, `${a.taken} pickups were taken by a player standing still`);
  // Each one vanished life seconds after it appeared (matched by spot).
  for (const q of a.spawned) {
    const g = a.gone.find((e) => e.x === q.x && e.y === q.y);
    if (!g) continue; // still on the court at the end
    const life = (g.tick - q.tick) / a.hz;
    expect(Math.abs(life - P.life) < 0.05, `a ${q.kind} pickup lasted ${life.toFixed(2)} s, want ${P.life}`);
  }
  expect(a.gone.length >= 3, `only ${a.gone.length} pickups vanished in ${WATCH_S} s`);
  expect(JSON.stringify(a.spawned) === JSON.stringify(b.spawned), 'the same seed gave different pickups');

  // Each kind, taken by teleporting onto it.
  const { page, errors } = await openGame(game, { mode: 'sandbox' });
  let r;
  try {
    r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { restZ } = eval(DRIVE);
      const out = {};
      const feel = psy.tuning().feel;
      const take = (kind) => {
        const p = psy.state().player;
        psy.command({ type: 'addPickup', kind, at: [p.x, p.y] });
        return psy.advance(2);
      };
      const settle = () => {
        psy.feed({});
        let s = psy.advance(1);
        for (let i = 0; i < 240 && !s.player.grounded; i++) s = psy.advance(1);
        return psy.advance(30);
      };
      const jumpPeak = () => {
        let s = settle();
        let peak = 0;
        // (WO23) A full jump: held through the tap window, then let go.
        // (WO25: with the charged jump off, the jump fires on the press: hold it to the peak, moon gravity included.)
        const F = psy.tuning().feel;
        const hold = F.chargeJump.on ? Math.ceil(F.chargeJump.tapTime * psy.stepsPerSecond) + 2 : 2 * psy.stepsPerSecond;
        for (let i = 0; i < 150; i++) {
          psy.feed({ jump: i < hold });
          s = psy.advance(1);
          peak = Math.max(peak, s.player.z);
          if (i > hold + 10 && s.player.grounded) break;
        }
        psy.feed({});
        return peak;
      };
      const tapJump = () => {
        psy.feed({ jump: true }, 1);
        psy.advance(1);
        psy.feed({});
      };

      // Health: +1.
      psy.command({ type: 'set', hp: 3, maxHp: 5 });
      psy.advance(1);
      out.health = [psy.state().hp, take('health').hp];

      // Stamina: two jumps spend it; the pickup fills it; a jump while it runs spends nothing.
      settle();
      tapJump();
      settle();
      tapJump();
      settle();
      const low = psy.state().player.stamina;
      const full = take('stamina').player.stamina;
      tapJump();
      psy.advance(3);
      const afterJump = psy.state().player.stamina;
      out.stamina = { low, full, afterJump, max: feel.stamina.max, effect: psy.state().effects.stamina ?? 0 };
      settle();

      // Magnet: a sphere resting 4 away is pulled in.
      let p = psy.state().player;
      psy.command({ type: 'addBlocks', at: [p.x + 4, p.y, restZ() + 0.01] });
      psy.advance(40);
      const before = psy.state();
      const sphere = before.blocks[before.blocks.length - 1];
      take('magnet');
      let s = psy.advance(psy.stepsPerSecond);
      const b = s.blocks.find((q) => q.id === sphere.id);
      p = s.player;
      out.magnet = {
        from: Math.hypot(sphere.x - before.player.x, sphere.y - before.player.y),
        to: b ? Math.hypot(b.x - p.x, b.y - p.y) : null, carried: s.chain.length,
      };
      for (let i = 0; i < 9 * psy.stepsPerSecond && s.effects.magnet; i++) s = psy.advance(1);

      // Moon: a held jump peaks higher.
      const plain = jumpPeak();
      take('moon');
      out.moon = { plain, moon: jumpPeak() };
      for (let i = 0; i < 9 * psy.stepsPerSecond && psy.state().effects.moon; i++) psy.advance(1);

      // Bowling: walking into a grabber knocks it dizzy.
      settle();
      p = psy.state().player;
      psy.command({ type: 'addDefender', kind: 'grabber', at: [p.x + 2.5, p.y] });
      psy.advance(2);
      take('bowling');
      psy.clearEvents();
      s = psy.state();
      let dizzy = 0;
      for (let i = 0; i < 120 && !dizzy; i++) {
        const g = s.defenders[0];
        const dx = g.x - s.player.x;
        const dy = g.y - s.player.y;
        const m = Math.hypot(dx, dy) || 1;
        psy.feed({ stick: [dx / m, dy / m] });
        s = psy.advance(1);
        dizzy = s.defenders[0]?.dizzy ?? 0;
      }
      psy.feed({});
      out.bowling = { dizzy, bowled: psy.events().filter((e) => e.type === 'bowled').length };
      psy.command({ type: 'clearDefenders' });
      psy.advance(2);
      return out;
    }, DRIVE);
    expect(errors.length === 0, `page error: ${errors[0]}`);
  } finally {
    await page.close();
  }

  // Freeze: a bumper's charge is slower. Its top speed while charging, without and with freeze.
  const chargeSpeed = async (frozen) => {
    const g = await openGame(game, { mode: 'sandbox' });
    try {
      return await g.page.evaluate((frozen) => {
        const psy = globalThis.__psy;
        psy.command({ type: 'set', hp: 99, maxHp: 99 });
        const p = psy.state().player;
        if (frozen) {
          psy.command({ type: 'addPickup', kind: 'freeze', at: [p.x, p.y] });
          psy.advance(2);
        }
        psy.command({ type: 'addDefender', kind: 'bumper', at: [p.x + 6, p.y] });
        let s = psy.advance(1);
        let top = 0;
        let last = null;
        const steps = (frozen ? 4.5 : 4) * psy.stepsPerSecond;
        for (let i = 0; i < steps; i++) {
          s = psy.advance(1);
          const d = s.defenders[0];
          if (d && d.st === 'charge' && last) top = Math.max(top, Math.hypot(d.x - last.x, d.y - last.y) * psy.stepsPerSecond);
          last = d ? { x: d.x, y: d.y } : null;
        }
        return { top, freezeLeft: s.effects.freeze ?? 0 };
      }, frozen);
    } finally {
      await g.page.close();
    }
  };
  const warm = await chargeSpeed(false);
  const cold = await chargeSpeed(true);

  expect(r.health[1] === r.health[0] + P.health.heal, `health pickup: ${r.health[0]} to ${r.health[1]}`);
  expect(r.stamina.low < r.stamina.max && r.stamina.full === r.stamina.max && r.stamina.afterJump === r.stamina.max && r.stamina.effect > 0,
    `stamina pickup: ${r.stamina.low} -> ${r.stamina.full}, after a jump ${r.stamina.afterJump} (max ${r.stamina.max})`);
  expect(Math.abs(r.magnet.from - 4) < 0.6 && (r.magnet.carried > 0 || r.magnet.to < r.magnet.from - 2),
    `magnet: a sphere ${r.magnet.from.toFixed(2)} away ended ${r.magnet.to?.toFixed(2)} away, carried ${r.magnet.carried}`);
  expect(r.moon.moon > r.moon.plain * 1.3, `moon: peak ${r.moon.moon.toFixed(2)} against ${r.moon.plain.toFixed(2)} without`);
  expect(r.bowling.dizzy > 0 && r.bowling.bowled >= 1, `bowling: the grabber was not knocked dizzy (dizzy ${r.bowling.dizzy}, bowled ${r.bowling.bowled})`);
  expect(warm.top > 0 && cold.top > 0 && cold.freezeLeft > 0, `freeze: no charge seen (warm ${warm.top}, cold ${cold.top}, freeze left ${cold.freezeLeft})`);
  expect(cold.top < warm.top * 0.6, `freeze: the charge reached ${cold.top.toFixed(1)} u/s against ${warm.top.toFixed(1)} without`);

  const kinds = [...new Set(a.spawned.map((q) => q.kind))];
  return `first pickup at ${firstS.toFixed(1)} s, ${a.spawned.length} in ${WATCH_S} s (${kinds.join(', ')}; no health at full), each lasting ${P.life} s, ` +
    `same twice; health +1; stamina ${r.stamina.low} -> ${r.stamina.full} and a free jump; magnet ${r.magnet.from.toFixed(1)} -> ` +
    `${r.magnet.carried ? 'picked up' : r.magnet.to.toFixed(1)}; moon peak ${r.moon.plain.toFixed(2)} -> ${r.moon.moon.toFixed(2)}; ` +
    `bowling dizzy ${r.bowling.dizzy.toFixed(1)} s; freeze charge ${warm.top.toFixed(1)} -> ${cold.top.toFixed(1)} u/s`;
}

runIfMain(import.meta.url, pickups);

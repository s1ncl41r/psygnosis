// Shoot (WO25): B / K. Hold to aim at the hole, release to launch along a fixed arc.
// - Empty-handed, a press is denied with why 'empty' and spends nothing.
// - Holding B at full speed stops the player within 0.15 s, with momentum and with grip movement.
// - The aim's distance grows from shoot.min to shoot.max over shoot.fill, slower carrying more.
// - Released with the landing point on the hole: caught, a dunk of everything carried, style 'shot' (or 'longShot'
//   from shoot.longFrom). Released short: the player lands short, still carrying.
// - No air dash, double jump or slam during the flight.
// - A hit cancels the aim; a Leaper can swat the flight.
// - In the air, a press is denied with why 'air'.
// (WO26) The hold sets the launch speed (the distance follows): a soft hold is a quick short hop landing at its
// distance, a full hold lands at max in about 0.7 s, and flight time and speed grow with the hold.
// In the sandbox (its hole at the centre), on the 'x' controls.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

export default async function shoot(game) {
  const { page, errors } = await openGame(game, { mode: 'sandbox', scene: 'empty' });
  try {
    const r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { pickUpRow, evs } = eval(DRIVE);
      const sps = psy.stepsPerSecond;
      const T = psy.tuning();
      const S = T.feel.shoot;
      const out = { S, max: T.feel.stamina.max, cost: T.feel.stamina.shoot };
      const settle = () => {
        let s = psy.advance(1);
        for (let i = 0; i < 4 * sps && !s.player.grounded; i++) s = psy.advance(1);
        return s;
      };
      // Drop everything carried, rest, full stamina.
      let mode = 'sandbox';
      const reset = () => {
        psy.feed({});
        psy.advance(1);
        psy.restart(mode);
        psy.advance(5);
      };
      // Pick up n spheres away from the hole, then stand at (x, y) with full stamina.
      const carryAt = (n, x, y) => {
        psy.command({ type: 'teleport', x: -10, y: -9 });
        settle();
        if (n > 0) pickUpRow(n);
        psy.command({ type: 'teleport', x, y });
        settle();
        psy.command({ type: 'set', stamina: out.max });
        psy.advance(2);
        psy.clearEvents();
        return psy.state();
      };
      // Hold B for steps (first step is the press). Returns the state.
      const hold = (steps, extra = {}) => {
        let s;
        for (let i = 0; i < steps; i++) {
          psy.feed({ slam: true, ...extra });
          s = psy.advance(1);
        }
        return s;
      };
      // Steps of holding for the aim to reach dist, carrying n. (WO26) The hold sets the speed and the distance
      // goes with its square: d = (sqrt(min) + (sqrt(max) - sqrt(min)) f)^2, so f = (sqrt(d) - sqrt(min)) /
      // (sqrt(max) - sqrt(min)).
      const fracFor = (dist) => (Math.sqrt(dist) - Math.sqrt(S.min)) / (Math.sqrt(S.max) - Math.sqrt(S.min));
      const stepsFor = (dist, n) => Math.round(fracFor(dist) * S.fill * (1 + S.loadSlow * n) * sps);
      // Release and step until grounded again (or a dunk); returns the state.
      const release = (maxSteps = 3 * sps, extra = null) => {
        psy.feed({});
        let s = psy.advance(1);
        for (let i = 0; i < maxSteps; i++) {
          if (extra) extra(i, s);
          s = psy.advance(1);
          if (s.player.grounded && !s.player.shot && i > 3) break;
        }
        return s;
      };

      // Empty-handed: denied, nothing spent.
      reset();
      let s = carryAt(0, 6, 0);
      const stamina0 = s.player.stamina;
      s = hold(10);
      psy.feed({});
      s = psy.advance(1);
      out.empty = { denied: evs('denied').filter((e) => e.action === 'shoot' && e.why === 'empty').length, aim: s.player.aim, stamina: [stamina0, s.player.stamina], releases: evs('shootRelease').length };

      // Stopping from full speed, in each movement model.
      out.stop = {};
      for (const model of ['momentum', 'grip']) {
        reset();
        psy.setTuning('feel', 'moveModel', model);
        carryAt(2, -12, -7);
        psy.feed({ stick: [1, 0] });
        s = psy.advance(sps);
        const speed = Math.hypot(s.player.vx, s.player.vy);
        let steps = -1;
        for (let i = 1; i <= sps / 2; i++) {
          psy.feed({ slam: true, stick: [1, 0] });
          s = psy.advance(1);
          if (Math.hypot(s.player.vx, s.player.vy) < 0.05) {
            steps = i;
            break;
          }
        }
        out.stop[model] = { speed, steps, aiming: !!s.player.aim };
        psy.feed({});
        psy.advance(2);
      }
      psy.setTuning('feel', 'moveModel', T.feel.moveModel);

      // The distance grows: right after the press, at fill, and how many steps to reach max with 1 and with 10.
      const growth = (n) => {
        reset();
        carryAt(n, -8, -8);
        let st = hold(1);
        const first = st.player.aim?.dist ?? null;
        let k = 1;
        while (st.player.aim && st.player.aim.dist < S.max - 1e-9 && k < 5 * sps) {
          st = hold(1);
          k++;
        }
        const last = st.player.aim?.dist ?? null;
        psy.command({ type: 'hurt' });
        psy.feed({});
        psy.advance(sps);
        return { first, last, steps: k };
      };
      out.grow1 = growth(1);
      out.grow10 = growth(10);

      // On target: a shot from 6 away, and a long shot from 9 away.
      const shotFrom = (x, n) => {
        reset();
        carryAt(n, x, 0);
        let st = hold(stepsFor(x, n));
        const aim = st.player.aim;
        st = release();
        // The style event can follow its bank by a few steps.
        st = psy.advance(sps);
        return {
          aim: aim && { dist: aim.dist, on: aim.on },
          release: evs('shootRelease')[0] ?? null,
          dunk: evs('dunk').find((e) => e.shot) ?? null,
          styles: evs('style').map((e) => e.move),
          carried: st.chain.length,
        };
      };
      // In the arena, where style counts (the sandbox keeps none), with no creatures arriving.
      mode = 'arena';
      psy.setTuning('rules', 'arena.base.start', 0);
      psy.setTuning('rules', 'arena.base.max', 0);
      psy.setTuning('rules', 'blocksPerDefender', 1000);
      out.shot = shotFrom(6, 3);
      out.long = shotFrom(9, 3);
      out.arenaDefenders = psy.state().defenders.length;
      mode = 'sandbox';

      // (WO26) Flights by hold: a short hold (3) and a full one (12), each released toward the hole from far enough
      // out to miss short. Landing spot, flight time and launch speed.
      const flight = (dist, from) => {
        reset();
        carryAt(3, from, 0);
        let st = hold(dist >= S.max ? Math.ceil(S.fill * (1 + S.loadSlow * 3) * sps) + 2 : stepsFor(dist, 3));
        const aimDist = st.player.aim?.dist ?? null;
        psy.feed({});
        st = psy.advance(1);
        const rel = evs('shootRelease')[0] ?? null;
        const x0 = rel?.x ?? null;
        let steps = 1;
        for (; steps < 3 * sps && !(st.player.grounded && !st.player.shot && steps > 2); steps++) st = psy.advance(1);
        return { aimDist, v: rel?.v ?? null, landed: x0 === null ? null : Math.abs(st.player.x - x0), seconds: steps / sps, miss: evs('shotMiss').length };
      };
      out.soft = flight(3, -15);
      out.hard = flight(S.max, -15);

      // Short: from 9 away, released at 3: lands near 6 out, still carrying, a miss.
      reset();
      carryAt(3, 9, 0);
      hold(stepsFor(3, 3));
      s = release();
      out.short = { x: s.player.x, y: s.player.y, carried: s.chain.length, miss: evs('shotMiss')[0] ?? null, dunks: evs('dunk').length, banks: evs('bank').length };

      // In flight: dash, jump (slam / double jump) presses do nothing but a denial.
      reset();
      carryAt(3, 9, 0);
      hold(stepsFor(3, 3));
      s = release(3 * sps, (i) => {
        if (i === 6) psy.feed({ tackle: true }, 1);
        if (i === 12) psy.feed({ jump: true }, 1);
        if (i === 18) psy.feed({ slam: true }, 1);
      });
      out.flight = {
        airDash: evs('airDash').length, doubleJump: evs('doubleJump').length, slam: evs('slam').length,
        denied: evs('denied').filter((e) => e.why === 'shot' || e.why === 'air').length, miss: evs('shotMiss').length,
      };

      // A hit cancels the aim.
      reset();
      carryAt(3, 9, 0);
      s = hold(10);
      const aimingBefore = !!s.player.aim;
      psy.command({ type: 'hurt' });
      s = psy.advance(1);
      out.hit = { before: aimingBefore, after: !!s.player.aim, lost: evs('shootLost').length };
      psy.feed({});
      psy.advance(sps);

      // A Leaper swats the flight: it coils by the player, the shot launches, it leaps.
      // (As leaper.mjs sets it up, in the run: the player at (-6, 4), the Leaper 7 to its right.)
      mode = 'run';
      reset();
      carryAt(4, -6, 4);
      psy.command({ type: 'addDefender', kind: 'leaper', at: [1, 4] });
      mode = 'sandbox';
      let coiled = false;
      for (let i = 0; i < 4 * sps && !coiled; i++) {
        psy.feed({});
        psy.advance(1);
        coiled = evs('coil').length > 0;
      }
      // A shot along the line to the hole, over the Leaper. (WO26: the hold sets the speed, so a 4-unit shot became
      // a 0.3 s hop under the Leaper's reach; 6 flies about 1.3 high for 0.5 s and still falls short of the catch.)
      hold(stepsFor(6, psy.state().chain.length));
      s = release(3 * sps);
      out.swat = { coiled, leaps: evs('leap').length, swats: evs('swat').length, shotAfter: !!s.player.shot, released: evs('shootRelease').length };

      // In the air: denied, why 'air'.
      reset();
      carryAt(3, 9, 0);
      psy.feed({ jump: true }, 1);
      psy.advance(1);
      for (let i = 0; i < 8; i++) psy.advance(1);
      psy.clearEvents();
      psy.feed({ slam: true }, 1);
      s = psy.advance(1);
      out.air = { denied: evs('denied').filter((e) => e.action === 'shoot' && e.why === 'air').length, aim: !!s.player.aim, z: s.player.z };
      return out;
    }, DRIVE);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    const f = (n) => (n == null ? 'null' : n.toFixed(2));
    const { S } = r;
    const sps = 60;
    expect(r.empty.denied === 1 && !r.empty.aim && r.empty.stamina[0] === r.empty.stamina[1] && r.empty.releases === 0,
      `empty-handed: ${r.empty.denied} denials (why empty), aim ${!!r.empty.aim}, stamina ${r.empty.stamina.join(' -> ')}, ${r.empty.releases} releases`);
    for (const [model, st] of Object.entries(r.stop)) {
      expect(st.speed > 8 && st.steps > 0 && st.steps / sps <= 0.15 && st.aiming,
        `${model}: from ${f(st.speed)} u/s, stopped after ${st.steps} steps (want within 0.15 s), aiming ${st.aiming}`);
    }
    expect(Math.abs(r.grow1.first - S.min) < 0.3 && Math.abs(r.grow1.last - S.max) < 1e-6,
      `the aim grows ${f(r.grow1.first)} -> ${f(r.grow1.last)}, want ${S.min} -> ${S.max}`);
    const want1 = S.fill * (1 + S.loadSlow) * sps;
    const want10 = S.fill * (1 + S.loadSlow * 10) * sps;
    expect(Math.abs(r.grow1.steps - want1) <= 2 && Math.abs(r.grow10.steps - want10) <= 2,
      `steps to full aim: ${r.grow1.steps} carrying 1 (want ${f(want1)}), ${r.grow10.steps} carrying 10 (want ${f(want10)})`);
    for (const [name, sh, move] of [['shot', r.shot, 'shot'], ['long shot', r.long, 'longShot']]) {
      expect(sh.aim?.on && sh.release?.on, `${name}: aim ${JSON.stringify(sh.aim)}, released on target ${sh.release?.on}`);
      expect(sh.dunk && sh.dunk.shot === move && sh.dunk.n === 3 && sh.carried === 0,
        `${name}: dunk ${JSON.stringify(sh.dunk && { shot: sh.dunk.shot, n: sh.dunk.n })}, carried after ${sh.carried}; want a dunk of 3, shot '${move}'`);
      expect(sh.styles.includes(move), `${name}: style moves ${sh.styles.join(', ')}, want ${move}`);
    }
    // (WO26) The throw: a soft hold is a quick, short hop that lands at its distance (WO25's lob took about 1.7 s
    // for any distance); a full hold lands at max in about 0.7 s; flight time and launch speed grow with the hold.
    for (const [name, fl, d] of [['soft hold', r.soft, 3], ['full hold', r.hard, S.max]]) {
      expect(fl.miss === 1 && Math.abs(fl.landed - d) < 0.4 && Math.abs(fl.aimDist - d) < 0.2,
        `${name}: aimed ${f(fl.aimDist)}, landed ${f(fl.landed)} from the takeoff, want ${d} (${fl.miss} misses)`);
    }
    expect(r.soft.seconds < 0.6, `soft hold: flew ${f(r.soft.seconds)} s, want a quick hop (under 0.6 s)`);
    expect(Math.abs(r.hard.seconds - 0.7) < 0.12, `full hold: flew ${f(r.hard.seconds)} s, want about 0.7`);
    expect(r.hard.seconds > r.soft.seconds && r.hard.v > r.soft.v, `flight time and speed grow with the hold: ${f(r.soft.seconds)} s at ${f(r.soft.v)} vs ${f(r.hard.seconds)} s at ${f(r.hard.v)}`);
    expect(r.short.miss?.side === 'short' && r.short.carried === 3 && r.short.dunks === 0 && Math.abs(r.short.x - 6) < 0.8,
      `short: landed at (${f(r.short.x)}, ${f(r.short.y)}) carrying ${r.short.carried}, miss ${JSON.stringify(r.short.miss)}, ${r.short.dunks} dunks`);
    expect(r.flight.airDash === 0 && r.flight.doubleJump === 0 && r.flight.slam === 0 && r.flight.denied >= 3 && r.flight.miss === 1,
      `in flight: ${r.flight.airDash} air dashes, ${r.flight.doubleJump} double jumps, ${r.flight.slam} slams, ${r.flight.denied} denials; want none and 3 denials`);
    expect(r.hit.before && !r.hit.after && r.hit.lost === 1, `a hit while aiming: aiming ${r.hit.before} -> ${r.hit.after}, ${r.hit.lost} shootLost`);
    expect(r.swat.coiled && r.swat.released === 1 && r.swat.leaps >= 1 && r.swat.swats === 1,
      `a Leaper and a shot: coiled ${r.swat.coiled}, ${r.swat.released} releases, ${r.swat.leaps} leaps, ${r.swat.swats} swats`);
    expect(r.air.denied === 1 && !r.air.aim, `in the air (z ${f(r.air.z)}): ${r.air.denied} denials why 'air', aiming ${r.air.aim}`);
    return `stops in ${r.stop.momentum.steps} / ${r.stop.grip.steps} steps (momentum / grip); full aim in ${r.grow1.steps} steps (${r.grow10.steps} carrying 10); ` +
      `shot from 6 and long shot from 9 caught; short lands at ${f(r.short.x)}; swatted mid-flight`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, shoot);

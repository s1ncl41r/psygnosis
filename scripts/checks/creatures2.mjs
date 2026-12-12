// The arena's four new creatures (WO24), on the arena's empty court (health counts; nothing arrives on its own).
// - Spitter: winds up for rules.spitter.windup before every spit; the landing ring is drawn for the whole flight; a
//   direct hit costs 1; the puddle slows you and stops jumps for puddle.time.
// - Splitter: a touch knocks 1 sphere loose and costs no health; dazed, it splits into split.count after
//   splitDelay; a splitling knocked down pops; splitlings pop after split.life.
// - Shielder: turns to face you; a tackle from the front is blocked and bounces you; from behind it's dazed; a stomp
//   dazes it; a dunk of bigDunk (6) knocks it down from the front, where a smaller dunk is blocked.
// - Swarm: count mites; a mite's touch knocks 1 sphere loose, then waits nibbleCd; a slam wave pops the mites it
//   reaches.
// (WO25) Run with the arena's three WO25 switches off (touchHurts, grabberSteals, bumpersHunt): the WO24 arena.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

export default async function creatures2(game) {
  const { page, errors } = await openGame(game, { mode: 'arena' });
  try {
    const r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { walkTo, pickUpRow, evs, jumper, jumpHold, airPress } = eval(DRIVE);
      const sps = psy.stepsPerSecond;
      const rules = psy.tuning().rules;
      const out = {};
      // (WO25) The WO24 arena these behaviours belong to: touch doesn't hurt, grabbers steal, bumpers take posts.
      // (The WO25 touches are checked in arena.mjs.)
      psy.setTuning('rules', 'arena.touchHurts', false);
      psy.setTuning('rules', 'arena.grabberSteals', true);
      psy.setTuning('rules', 'arena.bumpersHunt', false);
      const fresh = (x = -8, y = 8) => {
        psy.restart('arena');
        psy.command({ type: 'set', hp: 50, maxHp: 50, pickups: false });
        psy.command({ type: 'teleport', x, y });
        psy.advance(10);
        psy.clearEvents();
      };
      const add = (kind, at) => {
        const before = new Set(psy.state().defenders.map((d) => d.id));
        psy.command({ type: 'addDefender', kind, at });
        const s = psy.advance(1);
        return s.defenders.filter((d) => !before.has(d.id));
      };
      const def = (id) => psy.state().defenders.find((d) => d.id === id) ?? null;
      const angle = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      // A ground dash at (x, y) from where the player stands (empty-handed: Rift rules disarm a carrier's dash).
      const dashAt = (x, y, steps = Math.round(0.8 * sps)) => {
        for (let i = 0; i < steps; i++) {
          const s = psy.state().player;
          const m = Math.hypot(x - s.x, y - s.y) || 1;
          psy.feed({ stick: [(x - s.x) / m, (y - s.y) / m], tackle: i === 0 });
          psy.advance(1);
        }
        psy.feed({});
      };

      // --- Spitter ---
      {
        fresh(-6, 0);
        const [sp] = add('spitter', [4, 0]);
        const hp0 = psy.state().hp;
        let ringMissing = 0;
        let flying = 0;
        let s = psy.state();
        let firstSplat = null;
        for (let i = 0; i < 14 * sps && !firstSplat; i++) {
          s = psy.stepAndDraw(1 / sps);
          const rings = new Set(psy.spitMarks().filter((m) => m.kind === 'ring').map((m) => m.id));
          for (const b of s.blobs) {
            flying++;
            if (!rings.has(b.id)) ringMissing++;
          }
          firstSplat = evs('splat')[0] ?? null;
        }
        const winds = evs('spitWind');
        const spits = evs('spit');
        out.spitter = {
          pairs: spits.map((e) => {
            const w = winds.filter((q) => q.id === e.id && q.tick <= e.tick).pop();
            return w ? (e.tick - w.tick) / sps : null;
          }),
          flying, ringMissing, splat: firstSplat,
          hits: evs('hit').filter((e) => e.kind === 'spitter').length,
          hpLost: hp0 - psy.state().hp,
          flight: spits[0] && firstSplat ? (firstSplat.tick - spits[0].tick) / sps : null,
        };
        // The puddle: the spitter goes; walk in from its centre, against the same walk on dry court.
        psy.command({ type: 'clearDefenders' });
        psy.advance(Math.round(0.2 * sps));
        const q = psy.state().puddles[0];
        const speedAfter = (x, y) => {
          psy.command({ type: 'teleport', x, y });
          psy.advance(2);
          psy.feed({ stick: [1, 0] });
          const st = psy.advance(Math.round(0.25 * sps));
          psy.feed({});
          psy.advance(Math.round(0.3 * sps));
          return Math.hypot(st.player.vx, st.player.vy);
        };
        const wet = q ? speedAfter(q.x - 0.8, q.y) : null;
        const dry = speedAfter(-10, 10);
        // A jump in the puddle is denied.
        psy.command({ type: 'teleport', x: q.x, y: q.y });
        psy.advance(3);
        psy.clearEvents();
        psy.feed({ jump: true }, jumpHold());
        psy.advance(jumpHold() + 10);
        const inJump = { jumps: evs('jump').length + evs('chargeJump').length, denied: evs('denied').filter((e) => e.why === 'puddle').length, inPuddle: psy.state().player.inPuddle };
        // It lasts puddle.time of play (hit-stop freezes it, as it freezes everything): it was made with that much,
        // and runs out on time from here: still there a step before, gone a step after; then a jump works.
        const tNow = psy.state().puddles[0]?.t ?? 0;
        const before = psy.advance(Math.round(tNow * sps) - 1).puddles.length;
        const gone = psy.advance(2).puddles.length;
        psy.advance(3);
        psy.clearEvents();
        psy.feed({ jump: true }, jumpHold());
        psy.advance(jumpHold() + 10);
        out.puddle = {
          found: !!q, made: q ? q.time : null, wet, dry, inJump, before, gone,
          after: evs('jump').length,
        };
      }

      // --- Splitter ---
      {
        fresh(-8, 8);
        pickUpRow(3);
        const p = psy.state().player;
        const hp0 = psy.state().hp;
        const c0 = psy.state().chain.length;
        psy.clearEvents();
        const [sp] = add('splitter', [p.x + 1.4, p.y]);
        let s = psy.state();
        for (let i = 0; i < Math.round(1.1 * sps); i++) s = psy.advance(1);
        out.splitTouch = { bumps: evs('bump').map((e) => e.n), carried: [c0, s.chain.length], hpLost: hp0 - s.hp };
        // Daze it with a dash (empty-handed): it warns, then splits.
        psy.command({ type: 'scatterAll' });
        psy.command({ type: 'clearDefenders' });
        psy.advance(2);
        psy.command({ type: 'teleport', x: -8, y: 0 });
        psy.advance(5);
        const [sq] = add('splitter', [-5, 0]);
        psy.clearEvents();
        dashAt(-5, 0);
        for (let i = 0; i < sps && !evs('split').length; i++) psy.advance(1);
        const warn = evs('splitWarn').find((e) => e.id === sq.id);
        const split = evs('split').find((e) => e.id === sq.id);
        s = psy.state();
        const lings = s.defenders.filter((d) => d.type === 'splitling');
        out.split = {
          warned: !!warn, split: !!split, delay: warn && split ? (split.tick - warn.tick) / sps : null,
          lings: lings.length, parentGone: !def(sq.id), splitTick: split?.tick ?? null,
        };
        // Knock a splitling down: a slam beside them.
        psy.advance(Math.round(0.6 * sps));
        psy.clearEvents();
        const jump = jumper();
        let slammed = false;
        for (let i = 0; i < 2 * sps && !slammed; i++) {
          const st = psy.state();
          if (!st.player.grounded && st.player.vz < 0 && st.player.z > rules.slamMinHeight + 0.3) {
            airPress();
            slammed = true;
          } else psy.feed({ jump: jump(true) });
          psy.advance(1);
        }
        psy.feed({});
        psy.advance(Math.round(0.6 * sps));
        out.lingPop = { pops: evs('splitlingPop').length, left: psy.state().defenders.filter((d) => d.type === 'splitling').length, slamLand: evs('slamLand').length };
        // Splitlings run out: a fresh split, then wait out their life.
        psy.command({ type: 'clearDefenders' });
        psy.command({ type: 'teleport', x: -8, y: 0 });
        psy.advance(5);
        const [sr] = add('splitter', [-5, 0]);
        psy.clearEvents();
        dashAt(-5, 0);
        for (let i = 0; i < sps && !evs('split').length; i++) psy.advance(1);
        const sp2 = evs('split')[0];
        const ids = psy.state().defenders.filter((d) => d.type === 'splitling').map((d) => d.id);
        psy.command({ type: 'teleport', x: 8, y: -8 });
        psy.advance(Math.round((rules.splitter.split.life + 0.5) * sps));
        const pops = evs('splitlingPop').filter((e) => ids.includes(e.id));
        out.lingLife = { n: ids.length, pops: pops.map((e) => (sp2 ? (e.tick - sp2.tick) / sps : null)), left: psy.state().defenders.filter((d) => ids.includes(d.id)).length };
        void sr;
      }

      // --- Shielder ---
      {
        fresh(-8, 0);
        psy.setTuning('rules', 'shielder.speed', 0);
        const [sh] = add('shielder', [-8, 5]);
        psy.advance(Math.round(2 * sps));
        let s = psy.state();
        let d = def(sh.id);
        out.face = angle(d.yaw - Math.atan2(s.player.y - d.y, s.player.x - d.x));
        // A dash at its front.
        psy.command({ type: 'teleport', x: -8, y: 2.6 });
        psy.advance(Math.round(0.6 * sps));
        psy.clearEvents();
        // Dash at it, letting go of the stick once it blocks; the player's velocity a moment after the block.
        let vyAfter = null;
        for (let i = 0; i < 0.6 * sps; i++) {
          const blocked = evs('blocked').some((e) => e.id === sh.id);
          psy.feed(blocked ? {} : { stick: [0, 1], tackle: i === 0 });
          s = psy.advance(1);
          if (blocked && vyAfter === null && !s.frozen) vyAfter = s.player.vy;
        }
        psy.feed({});
        out.front = { blocked: evs('blocked').filter((e) => e.id === sh.id).length, hits: evs('tackleHit').filter((e) => e.id === sh.id).length, dizzy: def(sh.id).dizzy > 0, vyAfter };
        // From behind: put the player at its back and dash at once.
        psy.advance(Math.round(1.5 * sps));
        d = def(sh.id);
        psy.command({ type: 'teleport', x: d.x - Math.cos(d.yaw) * 2.4, y: d.y - Math.sin(d.yaw) * 2.4 });
        psy.advance(1);
        psy.clearEvents();
        dashAt(d.x, d.y, Math.round(0.5 * sps));
        out.back = { blocked: evs('blocked').filter((e) => e.id === sh.id).length, hits: evs('tackleHit').filter((e) => e.id === sh.id).length, dizzy: def(sh.id).dizzy > 0 };
        // A stomp: drop onto its head.
        psy.command({ type: 'clearDefenders' });
        psy.command({ type: 'teleport', x: -8, y: 0 });
        psy.advance(5);
        const [sh2] = add('shielder', [-8, 4]);
        psy.advance(Math.round(1.5 * sps));
        d = def(sh2.id);
        psy.clearEvents();
        psy.command({ type: 'teleport', x: d.x, y: d.y, z: 1.8 });
        psy.advance(Math.round(0.8 * sps));
        out.stomp = { stomps: evs('stomp').filter((e) => e.id === sh2.id).length, dazed: evs('dizzy').some((e) => e.id === sh2.id) };

        // Dunks at a shielder facing the hole from 4 away: 3 spheres are blocked, 6 knock it down.
        const dunkAt = (n) => {
          psy.command({ type: 'clearDefenders' });
          psy.command({ type: 'teleport', x: 0, y: 0 });
          psy.setTuning('rules', 'shielder.turnRate', rules.shielder.turnRate);
          psy.advance(5);
          const [q] = add('shielder', [4, 0]);
          psy.advance(Math.round(2.5 * sps)); // it turns to face the player, at the hole
          psy.setTuning('rules', 'shielder.turnRate', 0);
          psy.command({ type: 'teleport', x: -8, y: 8 });
          psy.advance(10);
          const got = pickUpRow(n).chain.length;
          psy.command({ type: 'teleport', x: 0, y: 8 });
          psy.advance(10);
          psy.clearEvents();
          const lead = (jumpHold() / sps) * psy.tuning().feel.playerSpeed;
          const j = jumper();
          for (let i = 0; i < 400 && !(evs('bank').length || evs('dunk').length); i++) {
            const st = psy.state();
            psy.feed({ stick: [0, -1], jump: j(Math.hypot(st.player.x, st.player.y) < rules.bankRadius + 2.6 + lead) });
            psy.advance(1);
          }
          psy.feed({});
          psy.advance(5);
          const e = evs('dunk')[0] ?? evs('bank')[0];
          const dq = def(q.id);
          return { got, kind: e?.type, n: e?.n, facing: angle(dq.yaw - Math.atan2(-dq.y, -dq.x)), blocked: evs('blocked').some((b) => b.id === q.id), dizzy: dq.dizzy > 0 };
        };
        out.dunk3 = dunkAt(3);
        out.dunk6 = dunkAt(6);
        psy.setTuning('rules', 'shielder.turnRate', rules.shielder.turnRate);
        psy.setTuning('rules', 'shielder.speed', rules.shielder.speed);
      }

      // --- Swarm ---
      {
        fresh(-8, 8);
        pickUpRow(6);
        const c0 = psy.state().chain.length;
        const hp0 = psy.state().hp;
        psy.clearEvents();
        const p = psy.state().player;
        const mites = add('swarm', [p.x + 3, p.y]);
        psy.advance(Math.round(2.5 * sps));
        const nibbles = evs('nibble');
        const byMite = {};
        for (const e of nibbles) (byMite[e.id] ??= []).push(e.tick);
        const gaps = Object.values(byMite).flatMap((ts) => ts.slice(1).map((t, i) => (t - ts[i]) / sps));
        const s = psy.state();
        out.swarm = {
          mites: mites.filter((d) => d.type === 'mite').length, swarmIds: new Set(mites.map((d) => d.swarm)).size,
          nibbles: nibbles.length, ones: nibbles.every((e) => e.n === 1), lost: c0 - s.chain.length, hpLost: hp0 - s.hp,
          minGap: gaps.length ? Math.min(...gaps) : null,
        };
        // A slam wave pops the mites it reaches: drop what's carried, let them gather, slam.
        psy.command({ type: 'scatterAll' });
        psy.advance(Math.round(0.4 * sps));
        psy.clearEvents();
        const before = psy.state().defenders.filter((d) => d.type === 'mite');
        const jump = jumper();
        let slammed = false;
        for (let i = 0; i < 2 * sps && !slammed; i++) {
          const st = psy.state();
          if (!st.player.grounded && st.player.vz < 0 && st.player.z > rules.slamMinHeight + 0.3) {
            airPress();
            slammed = true;
          } else psy.feed({ jump: jump(true) });
          psy.advance(1);
        }
        psy.feed({});
        for (let i = 0; i < sps && !evs('slamLand').length; i++) psy.advance(1);
        // Popped mites are removed at the next defender update.
        const after = psy.advance(2);
        out.swarmPop = { before: before.length, slamLand: evs('slamLand').length, pops: evs('mitePop').length, left: after.defenders.filter((d) => d.type === 'mite').length };
      }
      return { out, rules, hitStop: psy.tuning().feel.hitStop.tackleHit };
    }, DRIVE);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    const { out: o, rules } = r;
    const S = rules.spitter;
    const step = 1.5 / 60;
    // Spitter.
    expect(o.spitter.pairs.length >= 1, 'the spitter never spat');
    expect(o.spitter.pairs.every((w) => w !== null && w >= S.windup - step), `spit after wind-ups of ${o.spitter.pairs.join(', ')} s, want ${S.windup}`);
    expect(o.spitter.flying > 0 && o.spitter.ringMissing === 0, `the landing ring was missing on ${o.spitter.ringMissing} of ${o.spitter.flying} flight frames`);
    expect(Math.abs(o.spitter.flight - S.flight) <= step, `the blob flew ${o.spitter.flight} s, want ${S.flight}`);
    expect(o.spitter.hits === 1 && o.spitter.hpLost === 1, `a direct hit on a still player: ${o.spitter.hits} hits, ${o.spitter.hpLost} health lost; want 1 and 1`);
    expect(o.puddle.found, 'no puddle where the blob landed');
    expect(o.puddle.wet <= o.puddle.dry * (S.puddle.slow + 0.15), `in the puddle the player reached ${o.puddle.wet.toFixed(2)}, on dry court ${o.puddle.dry.toFixed(2)}`);
    expect(o.puddle.inJump.inPuddle && o.puddle.inJump.jumps === 0 && o.puddle.inJump.denied >= 1, `a jump in the puddle: ${JSON.stringify(o.puddle.inJump)}`);
    expect(o.puddle.made === S.puddle.time && o.puddle.before === 1 && o.puddle.gone === 0, `the puddle: ${o.puddle.before} just before ${S.puddle.time} s, ${o.puddle.gone} just after; want 1 then 0`);
    expect(o.puddle.after === 1, 'a jump after the puddle dried did not work');
    // Splitter.
    const P = rules.splitter;
    expect(o.splitTouch.bumps.length === 1 && o.splitTouch.bumps[0] === P.loose && o.splitTouch.carried[0] - o.splitTouch.carried[1] === P.loose, `a splitter's touch: bumps ${JSON.stringify(o.splitTouch)}`);
    expect(o.splitTouch.hpLost === 0, `a splitter's touch cost ${o.splitTouch.hpLost} health`);
    // The dash's hit-stop freezes the split clock along with everything else.
    const stop = r.hitStop;
    expect(o.split.warned && o.split.split && o.split.delay >= P.splitDelay - step && o.split.delay <= P.splitDelay + stop + step, `split: ${JSON.stringify(o.split)}, want a split ${P.splitDelay} s (plus up to ${stop} s of hit-stop) after the warning`);
    expect(o.split.lings === P.split.count && o.split.parentGone, `split into ${o.split.lings}, parent gone ${o.split.parentGone}`);
    // A slam among them (its wave, or a stomp on the way down): whatever is knocked down pops for good.
    expect(o.lingPop.pops >= 1 && o.lingPop.left === P.split.count - o.lingPop.pops, `a slam by the splitlings: ${JSON.stringify(o.lingPop)}`);
    expect(o.lingLife.n === P.split.count && o.lingLife.left === 0 && o.lingLife.pops.every((t) => Math.abs(t - P.split.life) <= step), `splitlings' life: ${JSON.stringify(o.lingLife)}, want ${P.split.life} s`);
    // Shielder.
    const H = rules.shielder;
    expect(o.face < 0.2, `the shielder faces ${o.face.toFixed(2)} rad off the player after 2 s`);
    expect(o.front.blocked >= 1 && o.front.hits === 0 && !o.front.dizzy, `a dash at its front: ${JSON.stringify(o.front)}`);
    expect(o.front.vyAfter !== null && o.front.vyAfter < -1, `the block didn't bounce the player back (vy ${o.front.vyAfter})`);
    expect(o.back.blocked === 0 && o.back.hits === 1 && o.back.dizzy, `a dash at its back: ${JSON.stringify(o.back)}`);
    expect(o.stomp.stomps >= 1 && o.stomp.dazed, `a stomp on it: ${JSON.stringify(o.stomp)}`);
    const arc = (H.shieldArc / 2) * (Math.PI / 180);
    expect(o.dunk3.kind === 'dunk' && o.dunk3.n === 3 && o.dunk3.facing < arc && o.dunk3.blocked && !o.dunk3.dizzy, `a dunk of 3 at a facing shielder: ${JSON.stringify(o.dunk3)}, want blocked`);
    expect(o.dunk6.kind === 'dunk' && o.dunk6.n === H.bigDunk && o.dunk6.facing < arc && !o.dunk6.blocked && o.dunk6.dizzy, `a dunk of ${H.bigDunk} at a facing shielder: ${JSON.stringify(o.dunk6)}, want knocked down`);
    // Swarm.
    const M = rules.swarm;
    expect(o.swarm.mites === M.count && o.swarm.swarmIds === 1, `a swarm brought ${o.swarm.mites} mites in ${o.swarm.swarmIds} swarms, want ${M.count} in 1`);
    // (Each nibbled sphere lands nearby, and the player walks some of them back up.)
    expect(o.swarm.nibbles >= 1 && o.swarm.ones && o.swarm.lost >= 1 && o.swarm.hpLost === 0, `nibbles: ${JSON.stringify(o.swarm)}`);
    expect(o.swarm.minGap === null || o.swarm.minGap >= M.nibbleCd - step, `a mite nibbled again after ${o.swarm.minGap} s, want ${M.nibbleCd}`);
    expect(o.swarmPop.pops >= 1 && o.swarmPop.left === o.swarmPop.before - o.swarmPop.pops, `a slam among the mites: ${JSON.stringify(o.swarmPop)}`);
    return `spitter: wind-ups ${o.spitter.pairs.map((w) => w.toFixed(2)).join(', ')} s, ring on all ${o.spitter.flying} flight frames, hit -1; ` +
      `puddle: ${o.puddle.wet.toFixed(1)} vs ${o.puddle.dry.toFixed(1)} u/s, jump denied, gone at ${S.puddle.time} s; ` +
      `splitter: bump -1 no damage, split ${o.split.delay.toFixed(2)} s into ${o.split.lings}, slam popped ${o.lingPop.pops}, life ${o.lingLife.pops.map((t) => t.toFixed(2)).join('/')} s; ` +
      `shielder: faces ${o.face.toFixed(2)} rad, front blocked, back dazed, stomp dazed, dunk 3 blocked, dunk 6 down; ` +
      `swarm: ${o.swarm.mites} mites, ${o.swarm.nibbles} nibbles (min gap ${o.swarm.minGap?.toFixed(2)} s), slam popped ${o.swarmPop.pops} of ${o.swarmPop.before}`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, creatures2);

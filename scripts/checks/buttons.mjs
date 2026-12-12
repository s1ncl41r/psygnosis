// The buttons.
// - The dash button on the ground winds up, then tackles dashWindup.time later (WO13); running off a ramp
//   during the wind-up cancels it. In the air it air dashes once, and a second press in the same jump is denied.
// (WO23) Everything else is on the jump button (feel.controls 'x'):
// - On the ground a tap (released within chargeJump.tapTime) jumps on its release; held past tapTime it charges,
//   and the release launches the charged jump.
// - In the air a press slams. With a double jump owned, the first air press double-jumps and the second slams.
// - A press while still rising within slamAfter of leaving the ground does nothing.
// - Carrying under Rift rules denies the slam (why 'carrying').
// - A dunk then a jump press within rules.style.slamWindow is a slam-dunk; a dash press there is not.
// - The old slam button (east, K) is shoot in play (WO25: empty-handed, only a denial); with the shelved 'split'
//   layout it still slams in the air and charges on the ground (denied there with the charged jump off).
// (WO25) The charged jump is shelved (off): a press jumps at once. The tap and hold cases switch it on.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

export default async function buttons(game) {
  const { page, errors } = await openGame(game);
  let dunks;
  let doubled;
  try {
    const r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { evs, jumpHold } = eval(DRIVE);
      const sps = psy.stepsPerSecond;
      const F = psy.tuning().feel;
      const out = {};
      // Back on the ground with full stamina, every move ready.
      const rest = () => {
        psy.feed({});
        psy.advance(2 * sps);
        psy.clearEvents();
      };
      // A full jump, then n steps after leaving the ground (jump let go).
      const rise = (n) => {
        psy.feed({ jump: true }, jumpHold());
        let s = psy.advance(1);
        for (let i = 0; i < sps && s.player.grounded; i++) s = psy.advance(1);
        psy.feed({});
        for (let i = 0; i < n; i++) s = psy.advance(1);
        return s;
      };
      const kinds = () => psy.events().map((e) => e.type + (e.action ? `:${e.action}` : '')).join(', ');
      psy.command({ type: 'teleport', x: -6, y: 4 });
      rest();

      // Dash on the ground: a wind-up (WO13), then a tackle dashWindup.time after the press.
      const W13 = F.dashWindup;
      psy.feed({ tackle: true }, 1);
      let s = psy.advance(1);
      // The press's own step (an event's tick is the step it happened in; the state's tick has moved on by one).
      const pressTick = evs('dashCharge')[0]?.tick ?? s.tick - 1;
      const windup = { phase: s.player.phase, charges: evs('dashCharge').length, tacklesAtPress: evs('tackle').length };
      for (let i = 0; i < sps && !evs('tackle').length; i++) s = psy.advance(1);
      const t = evs('tackle')[0];
      out.ground = { windup, delay: t ? (t.tick - pressTick) / sps : null, windupTime: W13.time, step: 1 / sps, tackles: evs('tackle').length, airDashes: evs('airDash').length, phase: s.player.phase };
      rest();

      // (WO13) Running off the top of a ramp during the wind-up cancels it: no tackle, stamina not refunded.
      const R = psy.tuning().rules.ramp;
      const rampX = -6;
      const rampY = -4;
      psy.command({ type: 'addProp', kind: 'ramp', at: [rampX, rampY] });
      psy.command({ type: 'teleport', x: rampX - 4.5, y: rampY });
      rest();
      const edge = rampX + R.half[0] * Math.cos(R.tilt);
      psy.feed({ stick: [1, 0] });
      let pressed = null;
      for (let i = 0; i < 3 * sps && pressed === null; i++) {
        s = psy.advance(1);
        if (s.player.grounded && s.player.z > R.height && s.player.x > edge - 0.4) {
          pressed = { stamina: s.player.stamina };
          psy.feed({ stick: [1, 0], tackle: true }, 1);
          s = psy.advance(1);
          pressed.phase = s.player.phase;
          pressed.staminaAfter = s.player.stamina;
          psy.feed({ stick: [1, 0] });
        }
      }
      for (let i = 0; i < sps / 2; i++) s = psy.advance(1);
      psy.feed({});
      out.ramp = { pressed, cancels: evs('dashCancel').length, tackles: evs('tackle').length, cost: F.stamina.dash };
      psy.command({ type: 'clearProps' });
      psy.command({ type: 'teleport', x: -6, y: 4 });
      rest();

      // Dash in the air: one air dash, then a second press in the same jump is denied.
      rise(12);
      psy.clearEvents();
      psy.feed({ tackle: true }, 1);
      s = psy.advance(1);
      const first = { airDashes: evs('airDash').length, dashing: s.player.airDashLeft > 0, z: s.player.z, tackles: evs('tackle').length };
      psy.advance(12);
      psy.feed({ tackle: true }, 1);
      s = psy.advance(1);
      out.air = {
        first,
        second: evs('airDash').length,
        denied: evs('denied').filter((e) => e.action === 'airDash'),
        grounded: s.player.grounded,
      };
      rest();

      // (WO25) The charged jump shelved (the default): a press jumps on its own step.
      psy.feed({ jump: true }, 1);
      s = psy.advance(1);
      out.instant = { on: F.chargeJump.on, atPress: evs('jump').length, charges: evs('chargeStart').length, left: !s.player.grounded };
      rest();

      // (WO23) With the charged jump on: a tap: no jump on the press's step; the jump comes on the release.
      psy.setTuning('feel', 'chargeJump.on', true);
      psy.feed({ jump: true }, 1);
      s = psy.advance(1);
      const atPress = evs('jump').length;
      s = psy.advance(1);
      out.tap = { atPress, onRelease: evs('jump').length, charges: evs('chargeStart').length, left: !s.player.grounded, tapTime: F.chargeJump.tapTime };
      rest();

      // (WO23) A hold: charging starts tapTime after the press (no jump meanwhile); the release launches the
      // charged jump.
      psy.feed({ jump: true });
      let held = 0;
      s = psy.advance(1);
      for (; held < sps && !s.player.charging; held++) s = psy.advance(1);
      const startedAfter = (held + 1) / sps;
      const jumpsWhileHeld = evs('jump').length;
      for (let i = 0; i < Math.ceil(F.chargeJump.minCharge * F.chargeJump.fill * sps) + 4; i++) s = psy.advance(1);
      psy.feed({});
      s = psy.advance(1);
      out.hold = { startedAfter, jumpsWhileHeld, chargeJumps: evs('chargeJump').length, jumps: evs('jump').length, left: !s.player.grounded };
      for (let i = 0; i < 4 * sps && !psy.state().player.grounded; i++) psy.advance(1);
      psy.setTuning('feel', 'chargeJump.on', false);
      rest();

      // (WO23) Slam in the air: the jump button.
      rise(18);
      psy.clearEvents();
      psy.feed({ jump: true }, 1);
      s = psy.advance(1);
      out.slamAir = { slams: evs('slam').length, slamming: s.player.slamming, airDashes: evs('airDash').length, jumps: evs('jump').length };
      rest();

      // (WO23) A press while still rising, inside slamAfter of leaving the ground: nothing.
      rise(0);
      psy.clearEvents();
      const early = psy.state().player;
      psy.feed({ jump: true }, 1);
      s = psy.advance(1);
      out.early = { kinds: kinds(), slams: evs('slam').length, rising: early.vz > 0, slamAfter: F.slamAfter };
      for (let i = 0; i < 2 * sps && !psy.state().player.grounded; i++) psy.advance(1);
      rest();

      // (WO23) The old slam button in play: (WO25) now shoot; empty-handed it's only a denial (why 'empty'), on the
      // ground or in the air.
      psy.feed({ slam: true }, 1);
      psy.advance(3);
      out.eastGround = kinds();
      rise(18);
      psy.clearEvents();
      psy.feed({ slam: true }, 1);
      psy.advance(2);
      out.eastAir = kinds();
      for (let i = 0; i < 2 * sps && !psy.state().player.grounded; i++) psy.advance(1);
      rest();

      // The shelved 'split' layout: east slams in the air, charges on the ground (denied with the charge off).
      psy.setTuning('feel', 'controls', 'split');
      psy.setTuning('feel', 'chargeJump.on', true);
      psy.feed({ jump: true });
      s = psy.advance(1);
      for (let i = 0; i < 18; i++) s = psy.advance(1);
      psy.clearEvents();
      psy.feed({ jump: true, slam: true }, 1);
      s = psy.advance(1);
      out.split = { airSlams: evs('slam').length };
      psy.feed({});
      for (let i = 0; i < 2 * sps && !psy.state().player.grounded; i++) psy.advance(1);
      rest();
      psy.feed({ slam: true });
      s = psy.advance(2);
      out.split.charges = evs('chargeStart').length;
      out.split.charging = s.player.charging;
      psy.feed({});
      psy.advance(3 * sps);
      psy.setTuning('feel', 'chargeJump.on', false);
      psy.clearEvents();
      psy.feed({ slam: true }, 1);
      psy.advance(2);
      out.split.denied = evs('denied').filter((e) => e.action === 'slam').length;
      psy.setTuning('feel', 'controls', 'x');
      return out;
    }, DRIVE);

    // Slam-dunks need the run (style is scored there); and Rift rules disarm a carrier's slam.
    const run = await openGame(game, { mode: 'run' });
    try {
      dunks = await run.page.evaluate((DRIVE) => {
        const psy = globalThis.__psy;
        const { pickUpRow, evs, jumper, jumpHold } = eval(DRIVE);
        const rules = psy.tuning().rules;
        const sps = psy.stepsPerSecond;
        const lead = (jumpHold() / sps) * psy.tuning().feel.playerSpeed;
        // A dunk from (0, 8), then press (two steps after the dunk) the given button. Returns the style move.
        const dunkThen = (press) => {
          psy.command({ type: 'teleport', x: -6, y: 6 });
          psy.advance(2 * sps);
          pickUpRow(2);
          psy.command({ type: 'teleport', x: 0, y: 8 });
          psy.advance(2 * sps);
          psy.clearEvents();
          let s = psy.state();
          let pressed = false;
          const jump = jumper();
          for (let i = 0; i < 400 && !pressed; i++) {
            psy.feed({ stick: [0, -1], jump: jump(Math.hypot(s.player.x, s.player.y) < rules.bankRadius + 2.6 + lead) });
            s = psy.advance(1);
            if (evs('dunk').length) {
              psy.feed({}, 1);
              psy.advance(1);
              psy.feed(press, 1);
              pressed = true;
            }
          }
          psy.advance(60);
          psy.feed({});
          return { dunks: evs('dunk').length, style: evs('style').map((e) => e.move), slams: evs('slam').length };
        };
        const out = { slam: dunkThen({ jump: true }), dash: dunkThen({ tackle: true }), window: rules.style.slamWindow };
        // Carrying (Rift rules): a jump press in the air is a slam, denied for carrying.
        psy.command({ type: 'teleport', x: -6, y: 6 });
        psy.advance(2 * sps);
        pickUpRow(1);
        psy.feed({ jump: true }, jumpHold());
        let s = psy.advance(1);
        for (let i = 0; i < sps && (s.player.grounded || s.player.vz > 0); i++) s = psy.advance(1);
        psy.clearEvents();
        psy.feed({ jump: true }, 1);
        s = psy.advance(1);
        out.carrying = { carried: s.chain.length, slams: evs('slam').length, denied: evs('denied').filter((e) => e.action === 'slam').map((e) => e.why) };
        return out;
      }, DRIVE);
      expect(run.errors.length === 0, `page error: ${run.errors[0]}`);
    } finally {
      await run.page.close();
    }

    // A double jump owned (bought in the timed loop's shop): the first air press double-jumps, the second slams.
    const timed = await openGame(game, { mode: 'run', hash: 'timed' });
    try {
      doubled = await timed.page.evaluate((DRIVE) => {
        const psy = globalThis.__psy;
        const { toHome, evs, jumpHold } = eval(DRIVE);
        const sps = psy.stepsPerSecond;
        toHome();
        psy.command({ type: 'set', style: 100, offer: ['doubleJump', 'biggerHeart', 'wall'] });
        psy.advance(1);
        psy.command({ type: 'buy', item: 'doubleJump' });
        psy.advance(1);
        psy.command({ type: 'nextRound' });
        psy.advance(2 * sps);
        psy.command({ type: 'clearDefenders' });
        psy.advance(sps);
        psy.clearEvents();
        psy.feed({ jump: true }, jumpHold());
        let s = psy.advance(1);
        const presses = [];
        for (let k = 0; k < 2; k++) {
          for (let i = 0; i < 2 * sps && (s.player.grounded || s.player.vz > 0); i++) s = psy.advance(1);
          psy.feed({ jump: true }, 1);
          s = psy.advance(1);
          presses.push(psy.events().map((e) => e.type).filter((e) => e === 'doubleJump' || e === 'slam'));
          psy.clearEvents();
        }
        return { owned: psy.state().run.owned.doubleJump ?? 0, presses };
      }, DRIVE);
      expect(timed.errors.length === 0, `page error: ${timed.errors[0]}`);
    } finally {
      await timed.page.close();
    }

    expect(errors.length === 0, `page error: ${errors[0]}`);
    const g = r.ground;
    expect(g.windup.phase === 'windup' && g.windup.charges === 1 && g.windup.tacklesAtPress === 0, `dash on the ground: phase ${g.windup.phase} after the press, ${g.windup.charges} dashCharge events, ${g.windup.tacklesAtPress} tackles; want a wind-up first`);
    expect(g.tackles === 1 && g.airDashes === 0 && g.phase === 'tackle', `dash on the ground: ${g.tackles} tackles, ${g.airDashes} air dashes, phase ${g.phase}; want a tackle`);
    expect(g.delay !== null && Math.abs(g.delay - g.windupTime) <= g.step + 1e-9, `the tackle started ${g.delay?.toFixed(3)} s after the press, want dashWindup.time ${g.windupTime} (within a step)`);
    const rp = r.ramp;
    expect(rp.pressed, 'never reached the top of the ramp on the ground to press dash');
    expect(rp.pressed.phase === 'windup' && rp.pressed.staminaAfter === rp.pressed.stamina - rp.cost, `dash near the ramp's top: phase ${rp.pressed.phase}, stamina ${rp.pressed.stamina} -> ${rp.pressed.staminaAfter}; want a wind-up costing ${rp.cost}`);
    expect(rp.cancels === 1 && rp.tackles === 0, `running off the ramp during the wind-up: ${rp.cancels} cancels, ${rp.tackles} tackles; want it cancelled with no tackle`);
    const a = r.air;
    expect(a.first.airDashes === 1 && a.first.dashing && a.first.tackles === 0, `dash in the air: ${a.first.airDashes} air dashes (dashing ${a.first.dashing}), ${a.first.tackles} tackles; want one air dash`);
    expect(!a.grounded, 'the player had landed before the second air dash press');
    expect(a.second === 1, `a second dash press in the same jump air dashed again (${a.second} in all)`);
    expect(a.denied.length === 1 && !a.denied[0].winded, `the second air dash press: ${a.denied.length} airDash denials (winded ${a.denied[0]?.winded}); want 1, not for stamina`);
    const tp = r.tap;
    expect(tp.atPress === 0 && tp.onRelease === 1 && tp.charges === 0 && tp.left, `a tap: ${tp.atPress} jumps on the press's step, ${tp.onRelease} by the release, ${tp.charges} charges (left the ground ${tp.left}); want the jump on the release`);
    const h = r.hold;
    expect(h.jumpsWhileHeld === 0 && Math.abs(h.startedAfter - r.tap.tapTime) <= 2 / 60, `a hold: charging began ${h.startedAfter.toFixed(3)} s after the press (tapTime ${r.tap.tapTime}), ${h.jumpsWhileHeld} jumps meanwhile`);
    expect(h.chargeJumps === 1 && h.jumps === 0 && h.left, `the hold's release: ${h.chargeJumps} charged jumps, ${h.jumps} plain jumps, left the ground ${h.left}; want the charged jump`);
    const sa = r.slamAir;
    expect(sa.slams === 1 && sa.slamming && sa.airDashes === 0 && sa.jumps === 0, `jump pressed in the air: ${sa.slams} slams (slamming ${sa.slamming}), ${sa.airDashes} air dashes, ${sa.jumps} jumps; want a slam`);
    const e = r.early;
    expect(e.rising && e.slams === 0 && e.kinds === '', `a press while rising inside slamAfter ${e.slamAfter} s: ${e.slams} slams, events [${e.kinds}] (rising ${e.rising}); want nothing`);
    expect(r.eastGround === 'denied:shoot' && r.eastAir === 'denied:shoot', `the old slam button (now shoot) empty-handed: ground [${r.eastGround}], air [${r.eastAir}]; want only a shoot denial`);
    const ins = r.instant;
    expect(!ins.on && ins.atPress === 1 && ins.charges === 0 && ins.left, `charged jump off: a press gave ${ins.atPress} jumps on its step, ${ins.charges} charges (left the ground ${ins.left}); want the jump at once`);
    const sp = r.split;
    expect(sp.airSlams === 1 && sp.charges === 1 && sp.charging && sp.denied === 1, `split layout: ${sp.airSlams} air slams, ${sp.charges} charges (charging ${sp.charging}), ${sp.denied} denials with the charge off; want 1, 1, 1`);
    const c = dunks.carrying;
    expect(c.carried === 1 && c.slams === 0 && c.denied.length === 1 && c.denied[0] === 'carrying', `carrying under Rift rules, jump in the air: ${c.slams} slams, denials ${c.denied.join(', ')} (carrying ${c.carried}); want denied, why carrying`);
    expect(dunks.slam.dunks === 1 && dunks.slam.style.length === 1 && dunks.slam.style[0] === 'slamDunk', `a dunk then a jump press: ${dunks.slam.dunks} dunks, style ${dunks.slam.style.join(', ')}; want slamDunk`);
    expect(dunks.dash.dunks === 1 && dunks.dash.style.length === 1 && dunks.dash.style[0] === 'dunk', `a dunk then a dash press: ${dunks.dash.dunks} dunks, style ${dunks.dash.style.join(', ')}; want a plain dunk`);
    const [p1, p2] = doubled.presses;
    expect(doubled.owned >= 1 && p1.join() === 'doubleJump' && p2.join() === 'slam', `double jump owned (${doubled.owned}): first air press [${p1.join(', ')}], second [${p2.join(', ')}]; want doubleJump, then slam`);
    return `ground dash winds up, tackles ${g.delay.toFixed(3)} s later; ramp cancels the wind-up; one air dash (z ${a.first.z.toFixed(2)}); ` +
      `jump: a tap jumps on release, a hold charges after ${h.startedAfter.toFixed(3)} s, in the air it slams (double jump first when owned), nothing inside slamAfter; ` +
      `east is shoot in play, empty-handed a denial (split: slams, charges); charge off jumps at once; carrying denies the slam; dunk + jump press within ${dunks.window} s = slamDunk, + dash = dunk`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, buttons);

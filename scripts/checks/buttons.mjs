// Dash and slam on separate buttons (WO12).
// - The dash button on the ground winds up, then tackles dashWindup.time later (WO13); running off a ramp
//   during the wind-up cancels it. In the air it air dashes once, and a second press in the same jump
//   is denied.
// - The slam button in the air slams; on the ground it's denied.
// - A dunk then a slam press within rules.style.slamWindow is a slam-dunk; a dash press there is not.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

export default async function buttons(game) {
  const { page, errors } = await openGame(game);
  let dunks;
  try {
    const r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { evs } = eval(DRIVE);
      const sps = psy.stepsPerSecond;
      const out = {};
      // Back on the ground with full stamina, every move ready.
      const rest = () => {
        psy.feed({});
        psy.advance(2 * sps);
        psy.clearEvents();
      };
      // Jump (held) and rise for n steps.
      const rise = (n) => {
        psy.feed({ jump: true });
        for (let i = 0; i < n; i++) psy.advance(1);
      };
      psy.command({ type: 'teleport', x: -6, y: 4 });
      rest();

      // Dash on the ground: a wind-up (WO13), then a tackle dashWindup.time after the press.
      const W13 = psy.tuning().feel.dashWindup;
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
      out.ramp = { pressed, cancels: evs('dashCancel').length, tackles: evs('tackle').length, cost: psy.tuning().feel.stamina.dash };
      psy.command({ type: 'clearProps' });
      psy.command({ type: 'teleport', x: -6, y: 4 });
      rest();

      // Dash in the air: one air dash, then a second press in the same jump is denied.
      rise(12);
      psy.feed({ jump: true, tackle: true }, 1);
      s = psy.advance(1);
      const first = { airDashes: evs('airDash').length, dashing: s.player.airDashLeft > 0, z: s.player.z, tackles: evs('tackle').length };
      psy.feed({ jump: true });
      psy.advance(12);
      psy.feed({ jump: true, tackle: true }, 1);
      s = psy.advance(1);
      out.air = {
        first,
        second: evs('airDash').length,
        denied: evs('denied').filter((e) => e.action === 'airDash'),
        grounded: s.player.grounded,
      };
      rest();

      // Slam in the air.
      rise(18);
      psy.feed({ jump: true, slam: true }, 1);
      s = psy.advance(1);
      out.slamAir = { slams: evs('slam').length, slamming: s.player.slamming, airDashes: evs('airDash').length };
      rest();

      // Slam on the ground (WO21): held, it charges a jump (no slam); with the charged jump off, denied.
      psy.clearEvents();
      psy.feed({ slam: true });
      s = psy.advance(2);
      out.slamGround = { slams: evs('slam').length, charges: evs('chargeStart').length, charging: s.player.charging, grounded: s.player.grounded };
      psy.feed({});
      psy.advance(3 * psy.stepsPerSecond);
      psy.setTuning('feel', 'chargeJump.on', false);
      psy.clearEvents();
      psy.feed({ slam: true }, 1);
      s = psy.advance(2);
      out.slamGround.off = { slams: evs('slam').length, denied: evs('denied').filter((e) => e.action === 'slam').length, grounded: s.player.grounded };
      psy.setTuning('feel', 'chargeJump.on', true);
      return out;
    }, DRIVE);

    // Slam-dunks need the run (style is scored there).
    const run = await openGame(game, { mode: 'run' });
    try {
      dunks = await run.page.evaluate((DRIVE) => {
        const psy = globalThis.__psy;
        const { pickUpRow, evs } = eval(DRIVE);
        const rules = psy.tuning().rules;
        // A dunk from (0, 8), then press (one step after the dunk) the given button. Returns the style move.
        const dunkThen = (press) => {
          psy.command({ type: 'teleport', x: -6, y: 6 });
          psy.advance(2 * psy.stepsPerSecond);
          pickUpRow(2);
          psy.command({ type: 'teleport', x: 0, y: 8 });
          psy.advance(2 * psy.stepsPerSecond);
          psy.clearEvents();
          let s = psy.state();
          let pressed = false;
          for (let i = 0; i < 400 && !pressed; i++) {
            psy.feed({ stick: [0, -1], jump: Math.hypot(s.player.x, s.player.y) < rules.bankRadius + 2.6 });
            s = psy.advance(1);
            if (evs('dunk').length) {
              psy.feed(press, 1);
              pressed = true;
            }
          }
          psy.advance(60);
          psy.feed({});
          return { dunks: evs('dunk').length, style: evs('style').map((e) => e.move), slams: evs('slam').length };
        };
        return { slam: dunkThen({ slam: true }), dash: dunkThen({ tackle: true }), window: rules.style.slamWindow };
      }, DRIVE);
      expect(run.errors.length === 0, `page error: ${run.errors[0]}`);
    } finally {
      await run.page.close();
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
    const sa = r.slamAir;
    expect(sa.slams === 1 && sa.slamming && sa.airDashes === 0, `slam in the air: ${sa.slams} slams (slamming ${sa.slamming}), ${sa.airDashes} air dashes; want a slam`);
    const sg = r.slamGround;
    expect(sg.grounded && sg.slams === 0 && sg.charges === 1 && sg.charging, `slam held on the ground: ${sg.slams} slams, ${sg.charges} charges (charging ${sg.charging}); want a charge`);
    expect(sg.off.grounded && sg.off.slams === 0 && sg.off.denied === 1, `slam on the ground, charged jump off: ${sg.off.slams} slams, ${sg.off.denied} slam denials; want denied`);
    expect(dunks.slam.dunks === 1 && dunks.slam.style.length === 1 && dunks.slam.style[0] === 'slamDunk', `a dunk then a slam press: ${dunks.slam.dunks} dunks, style ${dunks.slam.style.join(', ')}; want slamDunk`);
    expect(dunks.dash.dunks === 1 && dunks.dash.style.length === 1 && dunks.dash.style[0] === 'dunk', `a dunk then a dash press: ${dunks.dash.dunks} dunks, style ${dunks.dash.style.join(', ')}; want a plain dunk`);
    return `ground dash winds up, tackles ${g.delay.toFixed(3)} s later; running off a ramp cancels the wind-up; air dash once (at z ${a.first.z.toFixed(2)}), second press denied; slam in the air, charges on the ground (denied with the charged jump off); ` +
      `dunk + slam press within ${dunks.window} s = slamDunk, + dash press = dunk`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, buttons);

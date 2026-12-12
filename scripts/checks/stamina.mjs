// Stamina (WO12): jumping and dashing use it.
// - Four jumps in a row from full (each pressed as the last lands): the 4th is denied, and the winded sound plays.
// - Stamina doesn't refill in the air; on the ground it refills after regenDelay.
// - A dash spends its stamina at the press, as its wind-up starts (WO13).
// - A new round starts with full stamina; trampoline bounces cost nothing.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

export default async function stamina(game) {
  // (WO16) It buys the trampoline at the timed loop's home: the trampoline is shelved from the pick, so #timed.
  const { page, errors } = await openGame(game, { mode: 'run', hash: 'timed' });
  try {
    // A real key press the game doesn't use starts sound, so the winded sound can be heard.
    await page.keyboard.press('KeyQ');
    const r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { toHome, evs } = eval(DRIVE);
      const sps = psy.stepsPerSecond;
      const F = psy.tuning().feel.stamina;
      const out = { F };
      psy.command({ type: 'teleport', x: -6, y: 6 });
      psy.advance(sps);
      psy.clearEvents();
      psy.clearSounds();

      // Four jumps in a row, each pressed the step after the last one lands.
      let s = psy.state();
      out.before = s.player.stamina;
      const tries = [];
      const air = [];
      for (let k = 0; k < 4; k++) {
        const jumps = evs('jump').length;
        // (WO23) A tap jumps on its release, the step after the press.
        psy.feed({ jump: true }, 1);
        s = psy.advance(2);
        const jumped = evs('jump').length > jumps;
        tries.push({ jumped, stamina: s.player.stamina });
        if (!jumped) break;
        // In the air: note stamina every step until landing.
        const seen = [];
        for (let i = 0; i < 3 * sps && !s.player.grounded; i++) {
          s = psy.advance(1);
          if (!s.player.grounded) seen.push(s.player.stamina);
        }
        air.push({ min: Math.min(...seen), max: Math.max(...seen) });
      }
      out.tries = tries;
      out.air = air;
      out.denied = evs('denied').filter((e) => e.action === 'jump');
      out.sounds = psy.sounds();

      // On the ground: no refill for regenDelay, then a refill.
      const landed = s.player.stamina;
      // (WO23) Less one more step: the 4th try waited a step for its release.
      const delaySteps = Math.floor(F.regenDelay * sps) - 2;
      for (let i = 0; i < delaySteps; i++) s = psy.advance(1);
      out.ground = { landed, afterDelay: s.player.stamina };
      for (let i = 0; i < sps / 2; i++) s = psy.advance(1);
      out.ground.later = s.player.stamina;

      // (WO13) A dash spends its stamina at the press, before the wind-up ends.
      psy.advance(2 * sps);
      s = psy.state();
      const beforeDash = s.player.stamina;
      psy.feed({ tackle: true }, 1);
      s = psy.advance(1);
      out.dash = { before: beforeDash, after: s.player.stamina, phase: s.player.phase };
      while (s.player.phase !== 'none') s = psy.advance(1);

      // Spend some, then end the round and buy the trampoline: the next round starts full, with it on the court.
      psy.feed({ jump: true }, 1);
      s = psy.advance(2);
      out.spentBeforeRound = s.player.stamina;
      toHome();
      psy.command({ type: 'set', style: 100, offer: ['trampoline', 'magnetSlam', 'overtime'] });
      psy.advance(1);
      psy.command({ type: 'buy', item: 'trampoline' });
      psy.advance(1);
      psy.command({ type: 'nextRound' });
      s = psy.advance(2);
      out.roundStart = s.player.stamina;
      const tramp = s.props.find((q) => q.kind === 'trampoline');

      // Spend two jumps' worth, then drop onto the trampoline and bounce: stamina never drops.
      psy.advance(sps);
      for (let k = 0; k < 2; k++) {
        psy.feed({ jump: true }, 1);
        s = psy.advance(2);
        for (let i = 0; i < 3 * sps && !s.player.grounded; i++) s = psy.advance(1);
        s = psy.advance(1);
      }
      psy.command({ type: 'teleport', x: tramp.x, y: tramp.y, z: 1 });
      s = psy.advance(1);
      psy.clearEvents();
      const start = s.player.stamina;
      let low = start;
      for (let i = 0; i < 4 * sps; i++) {
        s = psy.advance(1);
        low = Math.min(low, s.player.stamina);
      }
      out.tramp = { launches: evs('trampoline').filter((e) => e.id === 0).length, start, low };
      return out;
    }, DRIVE);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    const { F } = r;
    const f = (n) => n.toFixed(1);
    expect(r.before === F.max, `started with ${f(r.before)} stamina, want ${F.max}`);
    const made = r.tries.filter((q) => q.jumped).length;
    expect(made === 3 && r.tries.length === 4 && !r.tries[3].jumped, `jumps in a row from full: ${r.tries.map((q) => (q.jumped ? 'jump' : 'denied')).join(', ')}; want 3 jumps, then denied`);
    expect(r.denied.length === 1 && r.denied[0].winded, `the 4th jump: ${r.denied.length} jump denials (winded ${r.denied[0]?.winded}); want 1, winded`);
    expect(r.sounds.includes('winded'), `the 4th jump played ${r.sounds.join(', ') || 'nothing'}; want the winded sound`);
    for (const [k, a] of r.air.entries()) expect(a.min === a.max, `jump ${k + 1}: stamina changed in the air (${f(a.min)} to ${f(a.max)})`);
    expect(r.ground.afterDelay === r.ground.landed, `on the ground stamina went ${f(r.ground.landed)} -> ${f(r.ground.afterDelay)} within the ${F.regenDelay} s delay`);
    expect(r.ground.later > r.ground.afterDelay, `on the ground stamina did not refill after the delay (${f(r.ground.afterDelay)} -> ${f(r.ground.later)})`);
    expect(r.dash.phase === 'windup' && Math.abs(r.dash.before - F.dash - r.dash.after) < 1e-9, `a dash press: phase ${r.dash.phase}, stamina ${f(r.dash.before)} -> ${f(r.dash.after)}; want the wind-up, ${F.dash} spent at the press`);
    expect(r.spentBeforeRound < F.max && r.roundStart === F.max, `next round started with ${f(r.roundStart)} stamina (spent to ${f(r.spentBeforeRound)} before), want ${F.max}`);
    expect(r.tramp.launches >= 2, `the trampoline launched ${r.tramp.launches} times, want at least 2`);
    expect(r.tramp.start < F.max && r.tramp.low >= r.tramp.start, `trampoline bounces took stamina from ${f(r.tramp.start)} to ${f(r.tramp.low)}`);
    return `jumps from full: ${r.tries.map((q) => f(q.stamina)).join(', ')} then denied (winded sound); flat in the air; ` +
      `ground: ${f(r.ground.landed)} through the delay, ${f(r.ground.later)} half a second later; round 2 starts at ${f(r.roundStart)}; ` +
      `${r.tramp.launches} trampoline launches cost nothing (${f(r.tramp.start)} -> ${f(r.tramp.low)})`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, stamina);

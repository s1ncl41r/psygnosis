// Entering the bank from a jump with a stack scores double and records a dunk event.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

export default async function dunk(game) {
  // (WO17) The WO16 dunk (double points): #classic. Rift rules' dunk value and wave are in rift.mjs.
  const { page, errors } = await openGame(game, { hash: 'classic' });
  try {
    const r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { pickUpRow, jumper, jumpHold } = eval(DRIVE);
      const rules = psy.tuning().rules;
      const stack = pickUpRow(2).chain.length;
      // Line up below the bank, then run at it and jump a few units out: a full jump (WO23: the press is held
      // through the tap window, so it starts that much further out).
      psy.command({ type: 'teleport', x: 0, y: 8 });
      psy.advance(30);
      psy.clearEvents();
      let s = psy.state();
      let jumped = false;
      let maxCentre = 0;
      const jump = jumper();
      const lead = (jumpHold() / psy.stepsPerSecond) * psy.tuning().feel.playerSpeed;
      for (let i = 0; i < 300; i++) {
        const dist = Math.hypot(s.player.x, s.player.y);
        if (!jumped && dist < rules.bankRadius + 2.6 + lead) jumped = true;
        psy.feed({ stick: [0, -1], jump: jump(jumped) });
        s = psy.advance(1);
        maxCentre = Math.max(maxCentre, s.player.z + s.player.radius);
        if (psy.events().some((e) => e.type === 'dunk' || e.type === 'bank')) break;
      }
      psy.feed({});
      const ev = psy.events();
      return {
        stack,
        dunk: ev.find((e) => e.type === 'dunk') ?? null,
        bank: ev.find((e) => e.type === 'bank') ?? null,
        score: psy.state().score,
        maxCentre,
        vz: psy.state().player.vz,
        rules: { per: rules.pointsPerBlock, mult: rules.dunkMultiplier, min: rules.dunkMinHeight },
      };
    }, DRIVE);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    expect(r.stack === 2, `carrying ${r.stack} blocks before the dunk, want 2`);
    expect(!r.bank, 'it banked instead of dunking');
    expect(r.dunk, `no dunk event (highest centre ${r.maxCentre.toFixed(2)}, need above ${r.rules.min})`);
    const want = r.stack * r.rules.per * r.rules.mult;
    expect(r.dunk.points === want && r.score === want, `dunk scored ${r.dunk.points} (score ${r.score}), want double: ${want}`);
    return `dunk with ${r.stack} blocks scored ${r.dunk.points} (a walk-in bank would score ${want / r.rules.mult})`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, dunk);

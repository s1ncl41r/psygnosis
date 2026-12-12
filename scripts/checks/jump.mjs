// A full jump peaks between 2.2 and 2.9 units; a one-step tap peaks lower; both come back to rest on the
// court (z within 0.005 of 0, since WO3's physics) and grounded.
// (WO23) Everything is on the jump button: a tap (released within feel.chargeJump.tapTime) jumps on its release,
// and the jump cut makes it the short hop; held past tapTime it starts a charge, and a release before minCharge is
// the full normal jump. So the full jump is held for the tap window plus two steps (DRIVE's jumpHold).
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

export default async function jump(game) {
  const { page, errors } = await openGame(game);
  try {
    const result = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { jumpHold } = eval(DRIVE);
      // Feed jump for `reads` reads, then step until it has left the ground and come back.
      function hop(reads) {
        psy.clearEvents();
        psy.feed({ jump: true }, reads);
        let peak = 0;
        let steps = 0;
        let s = psy.advance(1);
        let waited = 0;
        while (s.player.grounded && waited < reads + 30) {
          s = psy.advance(1);
          waited++;
        }
        const leftGround = !s.player.grounded;
        while (!s.player.grounded && steps < 600) {
          peak = Math.max(peak, s.player.z);
          s = psy.advance(1);
          steps++;
        }
        psy.feed({});
        const jumps = psy.events().filter((e) => e.type === 'jump').length;
        const charged = psy.events().filter((e) => e.type === 'chargeJump').length;
        // Physics lands a hair inside the court and pushes back out; judge the resting height a moment later.
        const end = psy.advance(10).player;
        return { leftGround, peak, airSteps: steps + 1, end, jumps, charged, waited };
      }
      const full = hop(jumpHold());
      psy.advance(60);
      const tap = hop(1);
      return { full, tap, hz: psy.stepsPerSecond };
    }, DRIVE);

    const { full, tap, hz } = result;
    const f = (n) => n.toFixed(3);
    expect(errors.length === 0, `page error: ${errors[0]}`);
    expect(full.leftGround, 'full jump never left the ground');
    expect(full.jumps === 1 && full.charged === 0, `full jump fired ${full.jumps} jump events and ${full.charged} charged jumps, want 1 and 0`);
    expect(full.peak >= 2.2 && full.peak <= 2.9, `full jump peaked at ${f(full.peak)}, want 2.2 to 2.9`);
    expect(tap.leftGround, 'tapped jump never left the ground');
    expect(tap.peak < full.peak, `tap peaked at ${f(tap.peak)}, not lower than the full jump ${f(full.peak)}`);
    for (const [name, r] of [['full', full], ['tap', tap]]) {
      // With physics the resting height is within a contact's thickness of 0, not exactly 0 (WO3).
      expect(r.end.grounded && Math.abs(r.end.z) < 0.005, `${name} jump ended at z=${r.end.z.toFixed(4)} grounded=${r.end.grounded}`);
    }
    return `full peak ${f(full.peak)} airtime ${f(full.airSteps / hz)}s (left the ground ${full.waited + 1} steps after the press); ` +
      `tap peak ${f(tap.peak)} airtime ${f(tap.airSteps / hz)}s (left ${tap.waited + 1} steps after)`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, jump);

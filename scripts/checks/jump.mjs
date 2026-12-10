// A held jump peaks between 2.2 and 2.9 units; a one-step tap peaks lower; both come back to rest on the
// court (z within 0.005 of 0, since WO3's physics) and grounded.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';

export default async function jump(game) {
  const { page, errors } = await openGame(game);
  try {
    const result = await page.evaluate(() => {
      const psy = globalThis.__psy;
      // Feed jump (held, or for one read), then step until back on the ground.
      function hop(reads) {
        psy.clearEvents();
        psy.feed({ jump: true }, reads);
        let peak = 0;
        let steps = 0;
        let s = psy.advance(1);
        const leftGround = !s.player.grounded;
        while (!s.player.grounded && steps < 600) {
          peak = Math.max(peak, s.player.z);
          s = psy.advance(1);
          steps++;
        }
        psy.feed({});
        const jumps = psy.events().filter((e) => e.type === 'jump').length;
        // Physics lands a hair inside the court and pushes back out; judge the resting height a moment later.
        const end = psy.advance(10).player;
        return { leftGround, peak, airSteps: steps + 1, end, jumps };
      }
      const held = hop(Infinity);
      psy.advance(10);
      const tap = hop(1);
      return { held, tap, hz: psy.stepsPerSecond };
    });

    const { held, tap, hz } = result;
    const f = (n) => n.toFixed(3);
    expect(errors.length === 0, `page error: ${errors[0]}`);
    expect(held.leftGround, 'held jump never left the ground');
    expect(held.jumps === 1, `held jump fired ${held.jumps} jump events, want 1`);
    expect(held.peak >= 2.2 && held.peak <= 2.9, `held jump peaked at ${f(held.peak)}, want 2.2 to 2.9`);
    expect(tap.leftGround, 'tapped jump never left the ground');
    expect(tap.peak < held.peak, `tap peaked at ${f(tap.peak)}, not lower than held ${f(held.peak)}`);
    for (const [name, r] of [['held', held], ['tap', tap]]) {
      // With physics the resting height is within a contact's thickness of 0, not exactly 0 (WO3).
      expect(r.end.grounded && Math.abs(r.end.z) < 0.005, `${name} jump ended at z=${r.end.z.toFixed(4)} grounded=${r.end.grounded}`);
    }
    return `held peak ${f(held.peak)} airtime ${f(held.airSteps / hz)}s; tap peak ${f(tap.peak)} airtime ${f(tap.airSteps / hz)}s`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, jump);

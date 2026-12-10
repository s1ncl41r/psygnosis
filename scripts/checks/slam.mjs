// From the top of a held jump, a slam reaches the ground in fewer steps than falling without one,
// and a slamLand event is recorded.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';

// Jump and hold to the peak; then either slam or keep falling. Returns steps from the peak to the ground.
async function fromPeak(game, slam) {
  const { page, errors } = await openGame(game);
  try {
    const r = await page.evaluate((slam) => {
      const psy = globalThis.__psy;
      psy.feed({ jump: true });
      let s = psy.advance(1);
      while (s.player.vz > 0) s = psy.advance(1);
      const peak = s.player.z;
      psy.clearEvents();
      psy.feed(slam ? { jump: true, tackle: true } : { jump: true });
      let steps = 0;
      while (!s.player.grounded && steps < 600) {
        s = psy.advance(1);
        steps++;
        if (slam) psy.feed({ jump: true });
      }
      return { peak, steps, events: psy.events() };
    }, slam);
    expect(errors.length === 0, `page error: ${errors[0]}`);
    return r;
  } finally {
    await page.close();
  }
}

export default async function slam(game) {
  const fall = await fromPeak(game, false);
  const slammed = await fromPeak(game, true);
  const f = (n) => n.toFixed(3);
  expect(Math.abs(fall.peak - slammed.peak) < 1e-9, `the two runs peaked at different heights (${f(fall.peak)}, ${f(slammed.peak)})`);
  expect(slammed.events.some((e) => e.type === 'slam'), 'tackle pressed at the peak did not start a slam');
  expect(slammed.steps < fall.steps, `slam took ${slammed.steps} steps to land, falling took ${fall.steps}`);
  const land = slammed.events.find((e) => e.type === 'slamLand');
  expect(land, 'no slamLand event recorded');
  expect(!fall.events.some((e) => e.type === 'slamLand'), 'a plain fall recorded a slamLand');
  return `from peak ${f(fall.peak)}: slam lands in ${slammed.steps} steps at speed ${f(land.speed)}, falling takes ${fall.steps}`;
}

runIfMain(import.meta.url, slam);

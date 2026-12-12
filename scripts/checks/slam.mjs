// From the top of a full jump, a slam reaches the ground in fewer steps than falling without one,
// and a slamLand event is recorded.
// (WO23) The slam is the jump button pressed in the air; the full jump is held through the tap window (DRIVE).
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

// Jump to the peak; then either slam or keep falling. Returns steps from the peak to the ground.
async function fromPeak(game, slam) {
  const { page, errors } = await openGame(game);
  try {
    const r = await page.evaluate(([slam, DRIVE]) => {
      const psy = globalThis.__psy;
      const { jumpFull } = eval(DRIVE);
      psy.feed({ jump: true }, jumpFull());
      let s = psy.advance(1);
      for (let i = 0; i < 60 && s.player.grounded; i++) s = psy.advance(1);
      while (s.player.vz > 0) s = psy.advance(1);
      // (WO25) Jump is still held at the peak (the jump fires on the press now): let go for a step, so the slam's
      // press is a new press.
      psy.feed({});
      s = psy.advance(1);
      const peak = s.player.z;
      psy.clearEvents();
      psy.feed(slam ? { jump: true } : {}, slam ? 1 : Infinity);
      let steps = 0;
      while (!s.player.grounded && steps < 600) {
        s = psy.advance(1);
        steps++;
      }
      return { peak, steps, events: psy.events() };
    }, [slam, DRIVE]);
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
  expect(slammed.events.some((e) => e.type === 'slam'), 'slam pressed at the peak did not start a slam');
  expect(slammed.steps < fall.steps, `slam took ${slammed.steps} steps to land, falling took ${fall.steps}`);
  const land = slammed.events.find((e) => e.type === 'slamLand');
  expect(land, 'no slamLand event recorded');
  expect(!fall.events.some((e) => e.type === 'slamLand'), 'a plain fall recorded a slamLand');
  return `from peak ${f(fall.peak)}: slam lands in ${slammed.steps} steps at speed ${f(land.speed)}, falling takes ${fall.steps}`;
}

runIfMain(import.meta.url, slam);

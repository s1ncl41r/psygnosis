// A press fed for exactly one read reaches exactly one sim step:
//   - advance(): one step follows the read;
//   - the frame loop, faked: a frame with no sim step, then a frame with several;
//   - the frame loop with real time released.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';

export default async function press(game) {
  const results = {};

  // 1. One read, one step.
  {
    const { page } = await openGame(game);
    results.advance = await page.evaluate(() => {
      const psy = globalThis.__psy;
      psy.clearEvents();
      psy.feed({ jump: true }, 1);
      psy.advance(1);
      psy.advance(psy.stepsPerSecond * 2);
      return psy.events();
    });
    await page.close();
  }

  // 2. Faked frames: the press is polled on a frame with no sim step, then a three-step frame runs.
  //    Jump and tackle both, since a repeated tackle press would show up as a denied event.
  for (const action of ['jump', 'tackle']) {
    const { page } = await openGame(game);
    results['frames-' + action] = await page.evaluate((action) => {
      const psy = globalThis.__psy;
      psy.clearEvents();
      psy.feed({ [action]: true }, 1);
      const afterEmpty = psy.frame(0).tick;
      psy.frame(0);
      const tickBefore = psy.state().tick;
      // 3.5 steps' worth of time: three steps, half a step left over (avoids float edge cases at exactly 3).
      const afterMulti = psy.frame(3.5 / psy.stepsPerSecond).tick;
      for (let i = 0; i < psy.stepsPerSecond * 2; i++) psy.frame(1 / psy.stepsPerSecond);
      return { events: psy.events(), afterEmpty, tickBefore, afterMulti };
    }, action);
    await page.close();
  }

  // 3. Real time: release the clock, feed one read, let the real frame loop run.
  {
    const { page } = await openGame(game);
    await page.evaluate(() => {
      const psy = globalThis.__psy;
      psy.clearEvents();
      psy.release();
      psy.feed({ jump: true }, 1);
    });
    await page.waitForTimeout(1500);
    results.realtime = await page.evaluate(() => ({ events: globalThis.__psy.events(), tick: globalThis.__psy.state().tick }));
    await page.close();
  }

  const count = (events, type) => events.filter((e) => e.type === type).length;
  expect(count(results.advance, 'jump') === 1, `advance: ${count(results.advance, 'jump')} jumps from one press`);

  const fj = results['frames-jump'];
  expect(fj.afterMulti - fj.tickBefore === 3, `faked frame ran ${fj.afterMulti - fj.tickBefore} steps, want 3`);
  expect(count(fj.events, 'jump') === 1, `faked frames: ${count(fj.events, 'jump')} jumps from one press`);
  const ft = results['frames-tackle'];
  expect(count(ft.events, 'tackle') === 1, `faked frames: ${count(ft.events, 'tackle')} tackles from one press`);
  expect(count(ft.events, 'denied') === 0, `faked frames: one tackle press also gave ${count(ft.events, 'denied')} denied presses`);

  const rt = results.realtime;
  expect(rt.tick > 0, 'real-time frame loop never stepped the sim');
  expect(count(rt.events, 'jump') === 1, `real time: ${count(rt.events, 'jump')} jumps from one press`);
  return `real time ran ${rt.tick} steps`;
}

runIfMain(import.meta.url, press);

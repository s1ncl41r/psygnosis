// The live tuning panel: every slider writes its tuning value while the game runs, a few of them visibly
// change play at once, and "Copy settings" and "Copy run stats" copy (run stats only in sandbox).
import { catchClipboard, expect, openGame, runIfMain, settle, text } from '../lib/harness.mjs';

// Distance moved in one second of stick right, from a standstill.
const RUN_ONE_SECOND = () => {
  const psy = globalThis.__psy;
  psy.command({ type: 'teleport', x: -6, y: 0 });
  psy.advance(2);
  const x0 = psy.state().player.x;
  psy.feed({ stick: [1, 0] });
  const x1 = psy.advance(psy.stepsPerSecond).player.x;
  psy.feed({});
  psy.advance(30);
  return x1 - x0;
};
// Highest the player gets on a held jump.
const JUMP_PEAK = () => {
  const psy = globalThis.__psy;
  let peak = 0;
  psy.feed({ jump: true });
  for (let i = 0; i < 90; i++) peak = Math.max(peak, psy.advance(1).player.z);
  psy.feed({});
  psy.advance(30);
  return peak;
};

export default async function tuning(game) {
  const { page, errors } = await openGame(game);
  try {
    const copied = await catchClipboard(page);
    await page.click('#tuneBtn');
    const open = await page.$eval('#tune', (el) => !el.hidden);

    // Every slider: move it to an end it isn't at, and see the tuning table take the value.
    const sliders = await page.$$eval('#tune input[type=range]', (els) => els.map((el) => {
      const before = globalThis.__psy.tuning()[el.dataset.table][el.dataset.key];
      const to = Number(el.value) === Number(el.max) ? el.min : el.max;
      el.value = to;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      const after = globalThis.__psy.tuning()[el.dataset.table][el.dataset.key];
      // Put it back.
      el.value = String(before);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return { name: `${el.dataset.table}.${el.dataset.key}`, before, to: Number(to), after, back: globalThis.__psy.tuning()[el.dataset.table][el.dataset.key] };
    }));

    // Live effect on play: player speed and jump power, each measured, slid, measured again.
    const set = (table, key, v) => page.$eval(`#tune input[data-table="${table}"][data-key="${key}"]`, (el, v) => {
      el.value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, v);
    const runBefore = await page.evaluate(RUN_ONE_SECOND);
    await set('feel', 'playerSpeed', 5);
    const runAfter = await page.evaluate(RUN_ONE_SECOND);
    const peakBefore = await page.evaluate(JUMP_PEAK);
    await set('feel', 'jumpPower', 8);
    const peakAfter = await page.evaluate(JUMP_PEAK);

    // Copy settings, and copy run stats (sandbox).
    // Each label is read right after its own click: the label goes back after looks.copiedLabelMs, which a slow
    // browser can pass between two clicks.
    const clickAndRead = async (label) => {
      const sel = `#tune button:text-is("${label}")`;
      const button = await page.$(sel);
      await button.click();
      // The copy resolves a moment after the click: wait for the label to change from its own text.
      await page.waitForFunction(([b, was]) => b.textContent !== was, [button, label], { timeout: 5000 }).catch(() => {});
      return button.evaluate((b) => b.textContent);
    };
    const done = [await clickAndRead(text('tune.copy')), await clickAndRead(text('over.copy'))];
    await settle(page);
    const clips = await copied();
    // In run rules the stats button hides (the run-over screen has its own).
    await page.click('#modeBtn');
    await settle(page);
    const statsHiddenInRun = await page.$eval(`#tune button:nth-last-of-type(1)`, (b) => b.hidden);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    expect(open, 'the tuning button did not open the panel');
    // WO3's groups: Feel 8, Tension 3, Chaos 2, Rules 7, View 1, Sound 1.
    expect(sliders.length === 22, `${sliders.length} sliders, want the 22 WO3 named`);
    for (const s of sliders) {
      expect(s.after === s.to, `slider ${s.name} set to ${s.to} left the value at ${s.after}`);
      expect(s.back === s.before, `slider ${s.name} could not be put back to ${s.before}`);
    }
    expect(runAfter < runBefore - 1, `player speed 5 ran ${runAfter.toFixed(2)} in a second, no slower than ${runBefore.toFixed(2)}`);
    expect(peakAfter < peakBefore - 0.5, `jump power 8 peaked at ${peakAfter.toFixed(2)}, no lower than ${peakBefore.toFixed(2)}`);
    expect(clips.length === 2, `${clips.length} copies made, want 2`);
    const settings = JSON.parse(clips[0]);
    expect(settings.feel?.playerSpeed === 5 && settings.rules && settings.looks && settings.sound, 'Copy settings did not copy every tuning table with live values');
    expect(clips[1].startsWith(text('title')) && clips[1].includes(text('stats.score')), 'Copy run stats did not copy the stats');
    expect(done.filter((s) => s === text('copy.done')).length === 2, `copy buttons did not say "${text('copy.done')}": ${done.join(' / ')}`);
    expect(statsHiddenInRun, 'Copy run stats still shows in run rules');
    return `${sliders.length} sliders write live; speed 5: ${runBefore.toFixed(2)} -> ${runAfter.toFixed(2)} units/s; jump 8: peak ${peakBefore.toFixed(2)} -> ${peakAfter.toFixed(2)}; both copies work`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, tuning);

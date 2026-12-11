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
    // A slider's key may be a dotted path into a nested table (WO8: 'round.time').
    const sliders = await page.$$eval('#tune input[type=range]', (els) => els.map((el) => {
      const read = () => el.dataset.key.split('.').reduce((o, k) => o[k], globalThis.__psy.tuning()[el.dataset.table]);
      const before = read();
      const to = Number(el.value) === Number(el.max) ? el.min : el.max;
      el.value = to;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      const after = read();
      // Put it back.
      el.value = String(before);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return { name: `${el.dataset.table}.${el.dataset.key}`, before, to: Number(to), after, back: read() };
    }));
    const loop = await page.evaluate(() => {
      const r = globalThis.__psy.tuning().rules;
      // WO8: round time, defenders per round, style values, prices; WO9: Patch up's step, draft size, reroll
      // price and step, twist start and spacing.
      return 2 + Object.keys(r.style.value).length + r.shop.items.length + 6;
    });

    // (WO10) The Momentum movement checkbox: on sets feel.moveModel to 'momentum', off back to 'grip'.
    const box = '#tune input[type=checkbox][data-table="feel"][data-key="moveModel"]';
    const model = () => page.evaluate(() => globalThis.__psy.tuning().feel.moveModel);
    const modelStart = await model();
    await page.click(box);
    const modelOn = await model();
    await page.click(box);
    const modelOff = await model();
    // (WO14) The Giant on checkbox: off clears rules.giant.enabled, on sets it again.
    const giantBox = '#tune input[type=checkbox][data-table="rules"][data-key="giant.enabled"]';
    const giantEnabled = () => page.evaluate(() => globalThis.__psy.tuning().rules.giant.enabled);
    const giantStart = await giantEnabled();
    await page.click(giantBox);
    const giantOff = await giantEnabled();
    await page.click(giantBox);
    const giantOn = await giantEnabled();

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
    // In the run the stats button hides (the run-over screen has its own).
    await page.click('#modeBtn');
    await settle(page);
    const statsHiddenInRun = await page.$eval(`#tune button:nth-last-of-type(1)`, (b) => b.hidden);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    expect(open, 'the tuning button did not open the panel');
    // WO3's groups: Feel 8, Tension 3, Chaos 2, Rules 7, View 1, Sound 1; WO8's Loop: round time, defenders
    // per round, every style value, every shop price.
    // WO10's Momentum (test) group: 8 sliders, and its checkbox; WO11 adds 2 (cut speed loss, line-up angle).
    // WO12's Stamina group: 7 sliders. WO13 adds 2 to Feel (dash wind-up time, speed kept).
    // WO14: Camera tilt in View, and the Giant group's 8 sliders (and its on checkbox).
    expect(sliders.length === 22 + 2 + 7 + 10 + 1 + 8 + loop, `${sliders.length} sliders, want the 22 WO3 named, 2 for the dash wind-up, 7 in Stamina, 10 in Momentum, camera tilt, 8 in Giant and ${loop} in Loop`);
    expect(sliders.some((s) => s.name === 'looks.camTiltDeg'), 'no View slider for looks.camTiltDeg');
    for (const key of ['drift', 'actCooldown', 'delightAt', 'furyAt', 'dullAfter', 'slamRadius', 'slamDamage', 'giftBlocks']) {
      expect(sliders.some((s) => s.name === 'rules.giant.' + key), `no Giant slider for rules.giant.${key}`);
    }
    expect(giantStart === true && giantOff === false && giantOn === true, `giant checkbox: ${giantStart} -> ${giantOff} -> ${giantOn}, want on -> off -> on`);
    for (const key of ['time', 'keep']) {
      expect(sliders.some((s) => s.name === 'feel.dashWindup.' + key), `no Feel slider for feel.dashWindup.${key}`);
    }
    for (const key of ['max', 'jump', 'doubleJump', 'dash', 'airDash', 'regen', 'regenDelay']) {
      expect(sliders.some((s) => s.name === 'feel.stamina.' + key), `no Stamina slider for feel.stamina.${key}`);
    }
    for (const key of ['accel', 'brake', 'turnSlow', 'turnFast', 'turnSpeedLoss', 'lineUpAngle', 'plantAngle', 'plantMinSpeed', 'plantBrake', 'plantExit']) {
      expect(sliders.some((s) => s.name === 'feel.momentum.' + key), `no Momentum slider for feel.momentum.${key}`);
    }
    expect(modelStart === 'grip' && modelOn === 'momentum' && modelOff === 'grip', `momentum checkbox: ${modelStart} -> ${modelOn} -> ${modelOff}, want grip -> momentum -> grip`);
    for (const key of ['round.time', 'round.defendersPerRound', 'style.value.stompDunk', 'shop.magnetSlam.price',
      'shop.pal.price', 'shop.patchUp.priceStep', 'shop.draft.offer', 'shop.draft.rerollPrice', 'shop.draft.rerollStep', 'twists.firstRound', 'twists.every']) {
      expect(sliders.some((s) => s.name === 'rules.' + key), `no Loop slider for rules.${key}`);
    }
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
    expect(statsHiddenInRun, 'Copy run stats still shows in the run');
    return `${sliders.length} sliders write live; speed 5: ${runBefore.toFixed(2)} -> ${runAfter.toFixed(2)} units/s; jump 8: peak ${peakBefore.toFixed(2)} -> ${peakAfter.toFixed(2)}; both copies work`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, tuning);

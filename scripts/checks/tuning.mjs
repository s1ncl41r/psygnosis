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
// Highest the player gets on a full jump (WO23: held through the tap window, then let go).
const JUMP_PEAK = () => {
  const psy = globalThis.__psy;
  let peak = 0;
  psy.feed({ jump: true }, Math.ceil(psy.tuning().feel.chargeJump.tapTime * psy.stepsPerSecond) + 2);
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
      // WO8: defenders per round and the style values; WO9: twist start and spacing. (WO16) The round time, the
      // prices, Patch up's step, the draft size and the reroll are the shelved timed loop's: hidden.
      return 1 + Object.keys(r.style.value).length + 2;
    });
    // (WO16) Loot 1 (sphere size), Target 2, Pick 2, Pickups 4.
    const wo16 = ['lootRadius', 'target.first', 'target.perRound', 'pick.mutations', 'pick.heal', 'pickups.every.0',
      'pickups.every.1', 'pickups.max', 'pickups.life'];
    // (WO17) The Rift group: 12 sliders (and its on/off checkbox). (WO18) Plus the lane guard: 13.
    const wo17 = ['walkValue', 'loadBonus', 'rimPost', 'laneAt', 'laneSpread', 'laneGuard', 'trapBack', 'zoneRing', 'react', 'waveBase',
      'wavePer', 'target.first', 'target.perRound'].map((k) => 'rift.' + k);
    const riftBox = await page.$$eval('#tune input[type=checkbox][data-table="rules"][data-key="rift.on"]', (els) => els.length);

    // (WO10) The Momentum movement checkbox: off sets feel.moveModel to 'grip', on back to 'momentum' (the default
    // since after WO15).
    const box = '#tune input[type=checkbox][data-table="feel"][data-key="moveModel"]';
    const model = () => page.evaluate(() => globalThis.__psy.tuning().feel.moveModel);
    const modelStart = await model();
    await page.click(box);
    const modelOn = await model();
    await page.click(box);
    const modelOff = await model();
    // (WO15) The giant is shelved: no Giant group (no checkbox, no sliders) in the panel.
    const giantControls = await page.$$eval('#tune input[data-key^="giant."]', (els) => els.length);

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
    // (WO19) The Pitch group: none in the run; on the pitch 5 pitch sliders and the team's target and speed.
    // (WO20) Plus three touches: its on/off and grabbers-hurt checkboxes, touches, out pause, spheres per attempt,
    // and the team's silver and gold loads.
    const pitchRows = () => page.$$eval('#tune input[data-key^="pitch."], #tune input[data-key^="sudden."], #tune input[data-table="teams"]',
      (els) => els.map((e) => `${e.dataset.table}.${e.dataset.key}`));
    const pitchInRun = await pitchRows();
    await page.click('#modeBtn');
    await settle(page);
    const pitchOnPitch = await pitchRows();
    const teamBefore = await page.evaluate(() => globalThis.__psy.tuning().teams[globalThis.__psy.ladder.nextIndex()].target);
    await page.$eval('#tune input[data-table="teams"][data-key$=".target"]', (el) => {
      el.value = '30';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const teamLive = await page.evaluate(() => globalThis.__psy.state().match.target);
    await page.$eval('#tune input[data-table="teams"][data-key$=".target"]', (el, v) => {
      el.value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, teamBefore);
    // (WO21) The Downward group: none on the pitch; its 11 sliders in Downward (WO23: shelved, the mode button skips
    // it, so a page booted into it).
    const downRows = (p) => p.$$eval('#tune input[data-key^="down."]', (els) => els.length);
    const downOnPitch = await downRows(page);
    // (WO24) The Arena group: none on the pitch; in the arena 5 sliders, and a checkbox and a joins-at slider per
    // roster entry. A roster checkbox keeps its creature out.
    const arenaRows = () => page.$$eval('#tune input[data-key^="arena."]', (els) => els.map((e) => e.type));
    const arenaOnPitch = (await arenaRows()).length;
    await page.click('#modeBtn');
    await settle(page);
    const arenaInArena = await arenaRows();
    const roster = await page.evaluate(() => globalThis.__psy.tuning().rules.arena.roster.length);
    await page.$eval('#tune input[type=checkbox][data-key="arena.roster.0.on"]', (el) => el.click());
    const rosterOff = await page.evaluate(() => globalThis.__psy.tuning().rules.arena.roster[0].on);
    await page.$eval('#tune input[type=checkbox][data-key="arena.roster.0.on"]', (el) => el.click());
    let downInDown = 0;
    {
      const d = await openGame(game, { mode: 'down' });
      try {
        await d.page.click('#tuneBtn');
        await settle(d.page);
        downInDown = await downRows(d.page);
      } finally {
        await d.page.close();
      }
    }

    expect(errors.length === 0, `page error: ${errors[0]}`);
    expect(downOnPitch === 0 && downInDown === 11, `Downward sliders: ${downOnPitch} on the pitch, ${downInDown} in Downward; want 0 and 11`);
    const arenaRanges = arenaInArena.filter((t) => t === 'range').length;
    const arenaBoxes = arenaInArena.filter((t) => t === 'checkbox').length;
    // (WO25) Plus three switches: touchHurts, grabberSteals, bumpersHunt.
    expect(arenaOnPitch === 0 && arenaRanges === 5 + roster && arenaBoxes === roster + 3, `Arena controls: ${arenaOnPitch} on the pitch; in the arena ${arenaRanges} sliders and ${arenaBoxes} checkboxes, want ${5 + roster} and ${roster + 3}`);
    expect(rosterOff === false, 'unchecking the first roster entry did not switch it off');
    expect(open, 'the tuning button did not open the panel');
    // WO3's groups: Feel 8, Tension 3, Chaos 2, Rules 7, View 1, Sound 1; WO8's Loop: round time, defenders
    // per round, every style value, every shop price.
    // WO10's Momentum (test) group: 8 sliders, and its checkbox; WO11 adds 2 (cut speed loss, line-up angle).
    // WO12's Stamina group: 7 sliders. WO13 adds 2 to Feel (dash wind-up time, speed kept).
    // WO14: Camera tilt in View. (WO14's Giant group, 8 sliders and a checkbox, is hidden while he is shelved, WO15.)
    // WO19: the pitch camera's lead in View (the Pitch group shows on the pitch only).
    // WO21: 5 charged jump sliders in Feel (fill, up, forward, loadSlow, its stamina cost) and its checkbox; the
    // Downward group shows in Downward only.
    // WO23: tapTime and slamAfter sliders in Feel (and the 'split' layout checkbox).
    // WO24: the Creatures group, 10 sliders, everywhere (the Arena group shows in the arena only).
    const wo24 = ['spitter.range', 'spitter.windup', 'spitter.flight', 'spitter.puddle.time', 'splitter.split.count', 'splitter.split.life',
      'shielder.shieldArc', 'shielder.turnRate', 'swarm.count', 'swarm.nibbleCd'];
    // WO25: 7 shoot sliders in Feel, and the shoot's stamina cost in Stamina (8 there now).
    // (WO26) apex shelved; angle, gravityScale and kick added.
    const wo25 = ['shoot.min', 'shoot.max', 'shoot.fill', 'shoot.loadSlow', 'shoot.angle', 'shoot.gravityScale', 'shoot.kick', 'shoot.catch', 'shoot.stopTime', 'stamina.shoot'];
    // WO27: the Clay group (in the clay look only; #clay since WO29): 4 sliders, the flicker checkbox, and two choices (timing,
    // between).
    // (WO28) Plus squash amount and squash back (sliders), Set (a choice), Studio light, Springs and Smear (checkboxes).
    const wo27 = ['clay.playerRate', 'clay.boil', 'clay.prints', 'clay.dentsLast', 'clay.squash.amount', 'clay.squash.back'];
    // (WO29) Clay is shelved: the default (gummy) page shows no Clay group. The Clay group's rows are checked on a
    // #clay page below.
    expect(sliders.length === 22 + 2 + 7 + 10 + 1 + 1 + 5 + 2 + loop + wo16.length + wo17.length + wo24.length + wo25.length,
      `${sliders.length} sliders, want the 22 WO3 named, 2 for the dash wind-up, 7 in Stamina, 10 in Momentum, camera tilt and pitch lead, 5 for the charged jump, 2 for the jump button, ${loop} in Loop, ${wo16.length} from WO16, ${wo17.length} in Rift, ${wo24.length} in Creatures and ${wo25.length} for shoot`);
    expect(!sliders.some((s) => s.name.startsWith('looks.clay.')), 'the gummy look shows Clay sliders');
    const choices = await page.$$eval('#tune select', (els) => els.map((el) => `${el.dataset.table}.${el.dataset.key}`));
    expect(choices.length === 0, `the gummy look shows choice rows: ${choices.join(', ')}`);
    {
      const cp = await openGame(game, { hash: 'clay' });
      try {
        const clayRows = await cp.page.evaluate(() => ({
          sliders: [...document.querySelectorAll('#tune input[type=range]')].map((el) => `${el.dataset.table}.${el.dataset.key}`),
          choices: [...document.querySelectorAll('#tune select')].map((el) => `${el.dataset.table}.${el.dataset.key}`),
        }));
        for (const key of wo27) expect(clayRows.sliders.includes('looks.' + key), `#clay: no Clay slider for looks.${key}`);
        expect(['timing', 'between', 'set'].every((k) => clayRows.choices.includes('looks.clay.' + k)), `#clay: Clay choices ${clayRows.choices.join(', ')}, want timing, between and set`);
      } finally {
        await cp.page.close();
      }
    }
    for (const key of wo25) expect(sliders.some((s) => s.name === 'feel.' + key), `no slider for feel.${key}`);
    for (const key of wo24) expect(sliders.some((s) => s.name === 'rules.' + key), `no Creatures slider for rules.${key}`);
    for (const key of ['chargeJump.fill', 'chargeJump.up', 'chargeJump.forward', 'chargeJump.loadSlow', 'stamina.chargeJump', 'chargeJump.tapTime', 'slamAfter']) {
      expect(sliders.some((s) => s.name === 'feel.' + key), `no Feel slider for feel.${key}`);
    }
    expect(!sliders.some((s) => s.name.startsWith('rules.down.')), 'the run shows Downward sliders');
    expect(sliders.some((s) => s.name === 'looks.pitchCam.lead'), 'no View slider for looks.pitchCam.lead');
    expect(pitchInRun.length === 0, `the run shows Pitch sliders: ${pitchInRun.join(', ')}`);
    const wantPitch = ['rules.pitch.time', 'rules.pitch.loot.count', 'rules.pitch.passBy', 'rules.pitch.pressRange', 'rules.pitch.tripPause',
      'rules.sudden.on', 'rules.sudden.hits', 'rules.sudden.outPause', 'rules.sudden.grabberHurts', 'rules.sudden.loot.count'];
    expect(pitchOnPitch.length === 14 && wantPitch.every((k) => pitchOnPitch.includes(k)) && pitchOnPitch.filter((k) => k.startsWith('teams.')).length === 4,
      `the pitch shows ${pitchOnPitch.join(', ')}; want the 5 pitch sliders, the 5 three-touch controls and the team's target, speed, silver and gold`);
    expect(teamLive === 30, `the team target slider set the match's target to ${teamLive}, want 30 at once`);
    for (const key of [...wo16, ...wo17]) expect(sliders.some((s) => s.name === 'rules.' + key), `no slider for rules.${key}`);
    expect(riftBox === 1, `${riftBox} Rift on/off checkboxes, want 1`);
    for (const key of ['round.time', 'shop.pal.price', 'shop.draft.offer']) {
      expect(!sliders.some((s) => s.name === 'rules.' + key), `the timed loop's rules.${key} still shows in the target loop`);
    }
    expect(sliders.some((s) => s.name === 'looks.camTiltDeg'), 'no View slider for looks.camTiltDeg');
    expect(giantControls === 0, `${giantControls} Giant controls in the panel while he is shelved, want none`);
    for (const key of ['time', 'keep']) {
      expect(sliders.some((s) => s.name === 'feel.dashWindup.' + key), `no Feel slider for feel.dashWindup.${key}`);
    }
    for (const key of ['max', 'jump', 'doubleJump', 'dash', 'airDash', 'regen', 'regenDelay']) {
      expect(sliders.some((s) => s.name === 'feel.stamina.' + key), `no Stamina slider for feel.stamina.${key}`);
    }
    for (const key of ['accel', 'brake', 'turnSlow', 'turnFast', 'turnSpeedLoss', 'lineUpAngle', 'plantAngle', 'plantMinSpeed', 'plantBrake', 'plantExit']) {
      expect(sliders.some((s) => s.name === 'feel.momentum.' + key), `no Momentum slider for feel.momentum.${key}`);
    }
    // Momentum is the default now: the first click turns it off (grip), the second back on.
    expect(modelStart === 'momentum' && modelOn === 'grip' && modelOff === 'momentum', `momentum checkbox: ${modelStart} -> ${modelOn} -> ${modelOff}, want momentum -> grip -> momentum`);
    for (const key of ['round.defendersPerRound', 'style.value.stompDunk', 'twists.firstRound', 'twists.every']) {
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

// WO27 the clay look (render only; the sim doesn't read any of it).
// - Every clay and stone shader patch is applied, with no shader errors.
// - Timing 'mixed': a stalking bumper's drawn position changes every frame, while its leg pose (its first foot)
//   changes only on the frames that strike a new pose: every 4th frame at 24 a second (its rate is 4).
// - A hit forces the player's new pose on the frame it happens.
// - Timing 'smooth': a new pose every frame.
// - The front end's Look option writes #clay, which boots the clay look; with no word (and with WO27's #gummy) the
//   game boots in gummy, the default again since WO29.
// (WO29) The clay look is shelved: this check opens its pages with #clay.
import { BOOT_MS, expect, openGame, runIfMain } from '../lib/harness.mjs';
import { creatures as CT } from '../../src/tuning/creatures.js';

export default async function clay(game) {
  const notes = [];
  const { page, errors, consoleErrors } = await openGame(game, { hash: 'clay' });
  try {
    const info = await page.evaluate(() => ({ look: globalThis.__psy.creatures?.look, clay: globalThis.__psy.creatures?.clay }));
    expect(info.look === 'clay' && info.clay, `the game booted in look ${info.look} (clay ${info.clay}), want clay`);

    // Mixed timing: a bumper stalking the player from far off, drawn at 24 frames a second.
    const mixed = await page.evaluate((rate) => {
      const psy = globalThis.__psy;
      const T = psy.tuning();
      psy.command({ type: 'addDefender', kind: 'bumper', at: [12, 0] });
      psy.advance(1);
      const id = psy.state().defenders[0].id;
      const fps = T.looks.clay.fps;
      // Settle: a few frames for the first pose.
      for (let i = 0; i < 6; i++) psy.stepAndDraw(1 / fps);
      const frames = [];
      let last = psy.creatures.poses()[id];
      for (let i = 0; i < 48; i++) {
        psy.stepAndDraw(1 / fps);
        const now = psy.creatures.poses()[id];
        frames.push({
          posed: now.poses !== last.poses,
          footMoved: JSON.stringify(now.foot) !== JSON.stringify(last.foot),
          rootMoved: JSON.stringify(now.root) !== JSON.stringify(last.root),
          st: psy.state().defenders.find((d) => d.id === id).st,
        });
        last = now;
      }
      return { rate, frames };
    }, CT.recipes.bumper.clay.rate);
    const F = mixed.frames;
    const stalking = F.every((f) => f.st === 'stalk');
    expect(stalking, `the bumper left its stalk (states ${[...new Set(F.map((f) => f.st))].join(', ')}): the check needs it moving without a tell`);
    expect(F.every((f) => f.rootMoved), `the bumper's position held still on ${F.filter((f) => !f.rootMoved).length} of ${F.length} frames: travel must update every frame`);
    const strayFoot = F.filter((f) => f.footMoved && !f.posed).length;
    expect(strayFoot === 0, `the bumper's foot moved on ${strayFoot} frames with no new pose: the leg pose must hold between poses`);
    const posed = F.map((f, i) => (f.posed ? i : -1)).filter((i) => i >= 0);
    const gaps = posed.slice(1).map((p, i) => p - posed[i]);
    // Frame timing: allow a pose a frame early or late now and then, but on average every `rate` frames.
    const mean = gaps.reduce((a, b) => a + b, 0) / Math.max(1, gaps.length);
    expect(Math.abs(mean - mixed.rate) < 0.5 && gaps.every((g) => Math.abs(g - mixed.rate) <= 1),
      `bumper poses every ${gaps.join(', ')} frames at 24 a second, want every ${mixed.rate}`);
    notes.push(`mixed: bumper moved every frame, ${posed.length} poses in ${F.length} frames (every ${mean.toFixed(2)})`);

    // A hit forces the player's pose on its frame (a tiny frame, so the clock alone wouldn't strike one).
    const hit = await page.evaluate(() => {
      const psy = globalThis.__psy;
      for (let i = 0; i < 3; i++) psy.stepAndDraw(1 / 24);
      const before = psy.creatures.poses().player.poses;
      psy.stepAndDraw(1 / 1000); // nothing due: no pose
      const idle = psy.creatures.poses().player.poses - before;
      psy.command({ type: 'hurt' });
      psy.stepAndDraw(1 / 1000);
      const after = psy.creatures.poses().player.poses;
      return { idle, struck: after - before - idle, hit: psy.events().some((e) => e.type === 'hit') };
    });
    expect(hit.hit, 'the hurt command made no hit');
    expect(hit.idle === 0, `a 1 ms frame with nothing due struck ${hit.idle} player poses`);
    expect(hit.struck >= 1, 'the hit did not strike a new player pose on its frame');
    notes.push('a hit struck a new pose on its frame');

    // Smooth timing: a new pose every frame.
    const smooth = await page.evaluate(() => {
      const psy = globalThis.__psy;
      psy.setTuning('looks', 'clay.timing', 'smooth');
      const id = psy.state().defenders[0].id;
      let last = psy.creatures.poses()[id].poses;
      let every = 0;
      for (let i = 0; i < 20; i++) {
        psy.stepAndDraw(1 / 60);
        const now = psy.creatures.poses()[id].poses;
        if (now > last) every++;
        last = now;
      }
      psy.setTuning('looks', 'clay.timing', 'mixed');
      return every;
    });
    expect(smooth === 20, `smooth timing struck a pose on ${smooth} of 20 frames, want every frame`);
    notes.push('smooth: a pose every frame');

    // (WO28) The default set is the old court (no stone wall): swap to the shelved clay set live, so its stone wall
    // compiles too, then back.
    const patches = await page.evaluate(() => {
      const psy = globalThis.__psy;
      psy.setTuning('looks', 'clay.set', 'clay');
      for (let i = 0; i < 2; i++) psy.stepAndDraw(1 / 60);
      const out = { p: psy.creatures.clayPatches(), per: psy.creatures.clayPatchesPerCompile };
      psy.setTuning('looks', 'clay.set', 'old');
      psy.stepAndDraw(1 / 60);
      return out;
    });
    const want = patches.p.compiles.clay * patches.per.clay + patches.p.compiles.stone * patches.per.stone;
    expect(patches.p.missing.length === 0, `clay patches not applied: ${patches.p.missing.join('; ')}`);
    expect(patches.p.compiles.clay > 0 && patches.p.compiles.stone > 0, `clay compiles ${patches.p.compiles.clay}, stone ${patches.p.compiles.stone}`);
    expect(patches.p.applied === want, `${patches.p.applied} clay patches applied, want ${want}`);
    expect(errors.length + consoleErrors.length === 0, `errors in the clay look: ${[...errors, ...consoleErrors].slice(0, 2).join(' | ')}`);
    notes.push(`${patches.p.applied} clay patches applied (${patches.p.compiles.clay} clay, ${patches.p.compiles.stone} stone compiles)`);
  } finally {
    await page.close();
  }

  // The front end's Look option: Clay (one right of Gummy), then up to the sandbox and start it.
  const base = game.url.replace(/\/$/, '') + '/';
  const menu = await game.browser.newPage({ viewport: { width: 960, height: 600 } });
  try {
    const tap = async (key) => {
      await menu.keyboard.press(key);
      await menu.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      await menu.waitForTimeout(20);
    };
    await menu.goto(base + '#menu', { timeout: BOOT_MS });
    await menu.waitForFunction(() => !document.getElementById('frontEnd')?.hidden, null, { timeout: BOOT_MS });
    const rows = await menu.evaluate(() => [...document.querySelectorAll('#frontEnd [data-row]')].map((r) => r.textContent));
    const lookRow = rows.findIndex((r) => /^\s*Look/.test(r));
    expect(lookRow >= 0, `the front end has no Look row (rows: ${rows.map((r) => r.slice(0, 12)).join(', ')})`);
    for (let i = 0; i < lookRow; i++) await tap('ArrowDown');
    await tap('ArrowRight');
    for (let i = 0; i < lookRow; i++) await tap('ArrowUp');
    await menu.evaluate(() => { globalThis.__oldPage = true; });
    await menu.keyboard.press('Enter');
    await menu.waitForFunction(() => !globalThis.__oldPage && document.documentElement.dataset.mode, null, { timeout: BOOT_MS });
    const hash = await menu.evaluate(() => globalThis.location.hash.slice(1));
    expect(hash === 'sandbox+clay', `look set to Clay, then the sandbox: wrote #${hash}, want #sandbox+clay`);
    const booted = await menu.evaluate(() => ({ look: globalThis.__psy?.creatures?.look, clay: globalThis.__psy?.creatures?.clay }));
    if (booted.look !== undefined) expect(booted.look === 'clay' && booted.clay, `#sandbox+clay booted look ${booted.look}, want clay`);
  } finally {
    await menu.close();
  }
  // No word boots gummy; WO27's #gummy still means gummy.
  for (const hash of ['', 'gummy']) {
    const g = await openGame(game, { hash });
    try {
      const look = await g.page.evaluate(() => ({ look: globalThis.__psy.creatures.look, clay: globalThis.__psy.creatures.clay }));
      expect(look.look === 'gummy' && !look.clay, `#${hash} booted look ${look.look} (clay ${look.clay}), want gummy`);
    } finally {
      await g.page.close();
    }
  }
  notes.push('the Look option writes #clay; no word and #gummy both boot the gummy look');
  return notes.join('; ');
}

runIfMain(import.meta.url, clay);

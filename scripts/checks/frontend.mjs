// The front end (WO21).
// - A page with no hash shows the menu.
// - Each choice writes the right hash words, and the game boots in that mode and variant.
// - ?check skips the menu.
// - The pause menu's "Front end" item returns to it.
// Driven with real key presses on plain pages (no check hook), as a player would; the mode booted is read from
// <html data-mode>, the variant's tuning from a check page opened with the same hash.
import { BOOT_MS, expect, openGame, runIfMain } from '../lib/harness.mjs';

export default async function frontend(game) {
  const base = game.url.replace(/\/$/, '') + '/';
  const page = await game.browser.newPage({ viewport: { width: 960, height: 600 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const menuOpen = () => page.evaluate(() => {
    const m = document.getElementById('frontEnd');
    return !!m && !m.hidden;
  });
  // A key press, then a pause long enough for a sim step to take it (presses inside one step latch as one): two
  // drawn frames, however slow they are (WO24: the default sandbox behind the menu got busier).
  const tap = async (key) => {
    await page.keyboard.press(key);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await page.waitForTimeout(20);
  };
  // A fresh load (a goto that only changes the hash would be a same-page navigation, which the game then reloads).
  async function visit(url) {
    await page.goto('about:blank');
    await page.goto(url, { timeout: BOOT_MS });
    await page.waitForFunction(() => document.documentElement.dataset.mode, null, { timeout: BOOT_MS });
  }
  const waitMode = () => page.waitForFunction(() => document.documentElement.dataset.mode, null, { timeout: BOOT_MS });
  // Press a key that leaves the page (a hash change reloads it), and wait for the new page to boot.
  async function pressAndReload(key) {
    await page.evaluate(() => {
      globalThis.__oldPage = true;
    });
    await page.keyboard.press(key);
    await page.waitForFunction(() => !globalThis.__oldPage && document.documentElement.dataset.mode, null, { timeout: BOOT_MS });
  }
  // Open the menu, move down `down` rows, press right `right` times, then Enter; returns the hash and mode booted.
  async function choose(down, right, url = base + '#menu') {
    await visit(url);
    await page.waitForFunction(() => !document.getElementById('frontEnd')?.hidden, null, { timeout: BOOT_MS });
    for (let i = 0; i < down; i++) await tap('ArrowDown');
    for (let i = 0; i < right; i++) await tap('ArrowRight');
    await pressAndReload('Enter');
    return page.evaluate(() => ({ hash: globalThis.location.hash.slice(1), mode: document.documentElement.dataset.mode, menu: !document.getElementById('frontEnd')?.hidden }));
  }
  // The tuning a check page boots with for these hash words.
  async function tuningFor(hash) {
    // The menu page runs in real time: park it, or the check page boots too slowly.
    await page.goto('about:blank');
    const g = await openGame(game, { hash });
    try {
      return await g.page.evaluate(() => {
        const T = globalThis.__psy.tuning();
        return { mode: globalThis.__psy.state().mode, rift: T.rules.rift.on, loop: T.rules.loop, sudden: T.rules.sudden.on, move: T.feel.moveModel };
      });
    } finally {
      await g.page.close();
    }
  }

  try {
    // No hash: the menu.
    await visit(base);
    expect(await menuOpen(), 'a page with no hash did not show the front end');

    // (WO23) Downward is shelved: not on the menu.
    const listed = await page.evaluate(() => document.getElementById('frontEnd')?.textContent ?? '');
    expect(!/Downward/.test(listed), 'the front end still lists Downward');

    // Rows: 0 sandbox, 1 run, 2 pitch, 3 arena (WO24), 4 movement, 5 giant, 6 look (WO27; WO29: Gummy first, Clay writes #clay; tested in clay.mjs).
    expect(/The arena \(endless\)/.test(listed), 'the front end does not list the arena');
    const cases = [
      { down: 0, right: 0, hash: 'sandbox', mode: 'sandbox' },
      { down: 1, right: 0, hash: 'run', mode: 'run', check: { rift: true, loop: 'target' } },
      { down: 1, right: 1, hash: 'run+classic', mode: 'run', check: { rift: false } },
      { down: 1, right: 2, hash: 'run+timed', mode: 'run', check: { loop: 'timed' } },
      { down: 2, right: 0, hash: 'pitch', mode: 'pitch', check: { sudden: true } },
      { down: 2, right: 1, hash: 'pitch+trips', mode: 'pitch', check: { sudden: false } },
      { down: 3, right: 0, hash: 'arena', mode: 'arena', check: { rift: true } },
    ];
    const seen = [];
    for (const c of cases) {
      const got = await choose(c.down, c.right).catch((err) => {
        throw new Error(`menu row ${c.down}, right x${c.right} (want #${c.hash}): ${err.message.split('\n')[0]}`);
      });
      expect(got.hash === c.hash && got.mode === c.mode && !got.menu, `menu row ${c.down}, right x${c.right}: wrote #${got.hash} and booted ${got.mode} (menu ${got.menu}); want #${c.hash}, ${c.mode}`);
      if (c.check) {
        const T = await tuningFor(c.hash);
        expect(T.mode === c.mode, `#${c.hash} on a check page booted ${T.mode}`);
        for (const [k, v] of Object.entries(c.check)) expect(T[k] === v, `#${c.hash}: ${k} is ${T[k]}, want ${v}`);
      }
      seen.push('#' + got.hash);
    }
    // (WO23) #down still boots the shelved Downward.
    await visit(base + '#down');
    const downMode = await page.evaluate(() => document.documentElement.dataset.mode);
    expect(downMode === 'down', `#down booted ${downMode}, want down`);
    seen.push('#down');

    // An option: movement to grip (row 4, right), then up to the sandbox and start it.
    await visit(base + '#menu');
    await page.waitForFunction(() => !document.getElementById('frontEnd')?.hidden, null, { timeout: BOOT_MS });
    for (let i = 0; i < 4; i++) await tap('ArrowDown');
    await tap('ArrowRight');
    for (let i = 0; i < 4; i++) await tap('ArrowUp');
    await pressAndReload('Enter');
    const hash = await page.evaluate(() => globalThis.location.hash.slice(1));
    expect(hash === 'sandbox+grip', `movement set to grip, then the sandbox: wrote #${hash}, want #sandbox+grip`);
    expect((await tuningFor(hash)).move === 'grip', '#sandbox+grip did not boot with grip movement');
    seen.push('#' + hash);

    // ?check skips the menu.
    await page.goto('about:blank');
    const g = await openGame(game, {});
    try {
      const shown = await g.page.evaluate(() => !document.getElementById('frontEnd')?.hidden);
      expect(!shown, 'a ?check page showed the front end');
    } finally {
      await g.page.close();
    }

    // The pause menu's "Front end": pause, down to it, confirm.
    await visit(base + '#run');
    expect(!(await menuOpen()), '#run showed the front end');
    await tap('Escape');
    await page.waitForFunction(() => getComputedStyle(document.getElementById('pauseMenu')).display !== 'none', null, { timeout: BOOT_MS });
    // Down until "Front end" is selected (a slow step can take two presses as one), then confirm.
    for (let i = 0; i < 10; i++) {
      const on = await page.evaluate(() => document.querySelector('#pauseMenu [data-item="pause.frontEnd"]').classList.contains('sel'));
      if (on) break;
      await tap('ArrowDown');
      await page.waitForTimeout(150);
    }
    await pressAndReload('Enter');
    await page.waitForFunction(() => !document.getElementById('frontEnd')?.hidden, null, { timeout: BOOT_MS });
    const back = await page.evaluate(() => ({ hash: globalThis.location.hash, search: globalThis.location.search }));
    expect(back.hash === '' && back.search === '', `the pause menu's Front end left hash "${back.hash}" and query "${back.search}"`);
    expect(errors.length === 0, `page error: ${errors[0]}`);
    return `no hash shows the menu; wrote ${seen.join(', ')}; ?check skips it; the pause menu returns to it`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, frontend);

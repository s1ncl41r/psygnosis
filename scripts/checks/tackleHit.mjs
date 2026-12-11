// A tackle through a defender leaves it dizzy and counts one hit, not several.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';

export default async function tackleHit(game) {
  const { page, errors } = await openGame(game);
  try {
    const r = await page.evaluate(() => {
      const psy = globalThis.__psy;
      const p = psy.state().player;
      psy.command({ type: 'addDefender', kind: 'bumper', at: [p.x + 2.6, p.y] });
      psy.advance(1);
      const id = psy.state().defenders[0].id;
      psy.clearEvents();
      psy.feed({ stick: [1, 0], tackle: true }, 1);
      psy.advance(1);
      // (WO13) The tackle aims when the wind-up ends: hold the stick right until then.
      psy.feed({ stick: [1, 0] }, Math.ceil(psy.tuning().feel.dashWindup.time * psy.stepsPerSecond) + 1);
      let dizzyAfterHit = null;
      for (let i = 0; i < 60; i++) {
        const s = psy.advance(1);
        const d = s.defenders.find((q) => q.id === id);
        if (dizzyAfterHit === null && psy.events().some((e) => e.type === 'tackleHit')) dizzyAfterHit = d.dizzy;
      }
      const ev = psy.events();
      return {
        hits: ev.filter((e) => e.type === 'tackleHit' && e.id === id).length,
        landed: psy.state().stats.tacklesLanded,
        tackles: ev.filter((e) => e.type === 'tackle').length,
        dizzyAfterHit,
        dizzyWord: ev.some((e) => e.type === 'dizzy' && e.id === id && e.word === 'tackled'),
      };
    });

    expect(errors.length === 0, `page error: ${errors[0]}`);
    expect(r.tackles === 1, `${r.tackles} tackles started, want 1`);
    expect(r.hits === 1, `the tackle hit the defender ${r.hits} times, want 1`);
    expect(r.landed === 1, `tackles landed counts ${r.landed}, want 1`);
    expect(r.dizzyAfterHit > 0 && r.dizzyWord, `the defender was not left dizzy (dizzy ${r.dizzyAfterHit})`);
    return `one hit, dizzy ${r.dizzyAfterHit.toFixed(2)} s`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, tackleHit);

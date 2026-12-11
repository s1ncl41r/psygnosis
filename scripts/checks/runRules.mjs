// The old run rules, shelved as mode 'endless' in WO8 (?mode=endless): health shows, a charge hit costs 1, the
// run ends at 0 with the run-over screen and its stats, "Copy run stats" copies, and "Start new run" starts
// again at full health.
import { catchClipboard, expect, openGame, runIfMain, settle, text } from '../lib/harness.mjs';

const PIPS = () => [...document.querySelectorAll('#hudPips i')].map((i) => i.classList.contains('on'));

export default async function runRules(game) {
  const { page, errors } = await openGame(game, { mode: 'endless' });
  try {
    const copied = await catchClipboard(page);
    await page.evaluate(() => globalThis.__psy.advance(1));
    await settle(page);
    const start = await page.evaluate((PIPS) => ({
      s: globalThis.__psy.state(),
      pips: eval(`(${PIPS})`)(),
      pipsShown: getComputedStyle(document.getElementById('hudPips')).visibility === 'visible',
      health: globalThis.__psy.tuning().rules.health,
      damage: globalThis.__psy.tuning().rules.hitDamage,
    }), PIPS.toString());

    // Stand still with bumpers about until hit, then until the run ends.
    // (WO18) Under Rift rules a bumper on a post winds up only when the player comes within rift.laneGuard of its
    // post: so the player keeps going back to stand 2 from the nearest post (once a second, when knocked away).
    const r = await page.evaluate(() => {
      const psy = globalThis.__psy;
      for (let i = 0; i < 3; i++) psy.command({ type: 'addDefender', kind: 'bumper' });
      psy.advance(60);
      psy.clearEvents();
      const hits = [];
      let s = psy.state();
      const guard = psy.tuning().rules.rift.laneGuard;
      for (let i = 0; i < 240 * psy.stepsPerSecond && !s.over; i++) {
        const hp = s.hp;
        if (i % psy.stepsPerSecond === 0) {
          const posts = s.defenders.map((d) => d.post).filter(Boolean);
          const near = posts.sort((a, b) => Math.hypot(a.x - s.player.x, a.y - s.player.y) - Math.hypot(b.x - s.player.x, b.y - s.player.y))[0];
          if (near && Math.hypot(near.x - s.player.x, near.y - s.player.y) > guard - 0.5 && s.player.grounded) {
            const m = Math.hypot(near.x, near.y) || 1;
            psy.command({ type: 'teleport', x: near.x - (near.x / m) * 2, y: near.y - (near.y / m) * 2 });
          }
        }
        s = psy.advance(1);
        for (const e of psy.events()) if (e.type === 'hit') hits.push({ before: hp, after: s.hp });
        psy.clearEvents();
      }
      return { hits, over: s.over, hp: s.hp, endedBy: s.stats.endedBy, seconds: s.stats.time };
    });
    await settle(page);
    const screen = await page.evaluate(() => {
      const box = document.getElementById('over');
      return { shown: !box.hidden, rows: box.querySelectorAll('tr').length, title: box.querySelector('h1').textContent };
    });
    await page.click(`#over button:text-is("${text('over.copy')}")`);
    const clips = await copied();
    await page.click(`#over button:text-is("${text('over.again')}")`);
    await page.evaluate(() => globalThis.__psy.advance(1));
    await settle(page);
    const again = await page.evaluate((PIPS) => ({
      s: globalThis.__psy.state(),
      pips: eval(`(${PIPS})`)(),
      overShown: !document.getElementById('over').hidden,
    }), PIPS.toString());

    expect(errors.length === 0, `page error: ${errors[0]}`);
    expect(start.s.mode === 'endless' && start.s.hp === start.health, `endless started in ${start.s.mode} with ${start.s.hp} health`);
    expect(start.pipsShown && start.pips.length === start.health && start.pips.every(Boolean), `health pips: ${JSON.stringify(start.pips)}`);
    expect(r.hits.length > 0, 'nothing hit the player');
    for (const h of r.hits) {
      expect(h.before - h.after === start.damage || (h.after === 0 && h.before <= start.damage), `a hit took health from ${h.before} to ${h.after}`);
    }
    expect(r.over && r.hp === 0, `after ${r.seconds.toFixed(0)} s the run is ${r.over ? 'over' : 'not over'} at ${r.hp} health`);
    expect(r.hits.length === start.health / start.damage, `${r.hits.length} hits ended the run, want ${start.health / start.damage}`);
    expect(screen.shown && screen.title === text('over.title') && screen.rows > 10, `run-over screen: shown ${screen.shown}, ${screen.rows} rows`);
    expect(clips.length === 1 && clips[0].includes(text('stats.hits')), 'Copy run stats did not copy the stats');
    expect(!again.overShown && again.s.mode === 'endless' && again.s.hp === start.health && !again.s.over, 'Start new run did not start again at full health');
    expect(again.pips.every(Boolean), 'health pips did not refill');
    return `${r.hits.length} hits at -${start.damage} each ended the run after ${r.seconds.toFixed(1)} s; run-over screen showed ${screen.rows} stat rows, copied, restarted`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, runRules);

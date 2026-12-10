// Pillar 3, "chaos you can read": over a long seeded run with the player standing still, every charge hit on
// the player comes from a bumper that spent at least rules.bumperWindup in its wind-up first.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';

const SECONDS = 90;

export default async function tell(game) {
  const { page, errors, seed } = await openGame(game, { scene: 'default' });
  try {
    const r = await page.evaluate((seconds) => {
      const psy = globalThis.__psy;
      const windup = psy.tuning().rules.bumperWindup;
      // The default sandbox (one of each defender, props, loot) plus two more bumpers.
      psy.command({ type: 'addDefender', kind: 'bumper' });
      psy.command({ type: 'addDefender', kind: 'bumper' });
      psy.feed({});
      psy.clearEvents();
      for (let i = 0; i < seconds; i++) psy.advance(psy.stepsPerSecond);
      const ev = psy.events();
      return {
        windup,
        hits: ev.filter((e) => e.type === 'hit').map((e) => ({ by: e.by, windup: e.windup, tick: e.tick })),
        charges: ev.filter((e) => e.type === 'charge').length,
        windups: ev.filter((e) => e.type === 'windup').length,
      };
    }, SECONDS);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    expect(r.hits.length > 0, `no charge hit the player in ${SECONDS} s (${r.charges} charges), so nothing was tested`);
    for (const h of r.hits) {
      expect(
        h.windup >= r.windup - 1e-9,
        `hit at tick ${h.tick} came from bumper ${h.by} after only ${h.windup.toFixed(3)} s of wind-up, want ${r.windup} (seed ${seed})`,
      );
    }
    return `${r.hits.length} hits in ${SECONDS} s, all after a full ${r.windup} s wind-up (${r.windups} wind-ups, ${r.charges} charges)`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, tell);

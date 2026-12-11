// Pillar 3, "chaos you can read": over a long seeded run with the player standing still, every charge hit on
// the player comes from a bumper that spent at least rules.bumperWindup in its wind-up first.
// (WO14) The giant may slam the still player too (he gets bored, then furious): each of his hits must come from a
// slam whose scheme (shifty eyes) came first, and whose fist landed rules.giant.slamAt after its act began.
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
      const pick = (type) => ev.filter((e) => e.type === type);
      return {
        windup,
        slamAt: psy.tuning().rules.giant.slamAt,
        sps: psy.stepsPerSecond,
        hits: pick('hit').map((e) => ({ by: e.by, windup: e.windup, tick: e.tick })),
        charges: pick('charge').length,
        windups: pick('windup').length,
        schemes: pick('giantScheme').map((e) => ({ kind: e.kind, tick: e.tick })),
        acts: pick('giantAct').map((e) => ({ kind: e.kind, tick: e.tick })),
        slams: pick('giantSlam').map((e) => ({ tick: e.tick, hit: e.hit })),
      };
    }, SECONDS);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    const charged = r.hits.filter((h) => h.by !== 'giant');
    const giant = r.hits.filter((h) => h.by === 'giant');
    expect(charged.length > 0, `no charge hit the player in ${SECONDS} s (${r.charges} charges), so nothing was tested`);
    for (const h of charged) {
      expect(
        h.windup >= r.windup - 1e-9,
        `hit at tick ${h.tick} came from bumper ${h.by} after only ${h.windup.toFixed(3)} s of wind-up, want ${r.windup} (seed ${seed})`,
      );
    }
    for (const h of giant) {
      const act = r.acts.filter((a) => a.kind === 'slam' && a.tick <= h.tick).pop();
      const scheme = r.schemes.filter((s) => s.kind === 'slam' && s.tick <= (act?.tick ?? -1)).pop();
      expect(act && scheme, `the giant hit the player at tick ${h.tick} with no slam scheme and act before it (seed ${seed})`);
      expect((h.tick - act.tick) / r.sps >= r.slamAt - 1e-9, `the giant's fist hit ${((h.tick - act.tick) / r.sps).toFixed(3)} s after its act, want ${r.slamAt} (seed ${seed})`);
    }
    return `${charged.length} charge hits in ${SECONDS} s, all after a full ${r.windup} s wind-up (${r.windups} wind-ups, ${r.charges} charges); ` +
      `giant: ${r.acts.length} acts, ${r.slams.length} slams, ${giant.length} hits, each after its scheme and ${r.slamAt} s`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, tell);

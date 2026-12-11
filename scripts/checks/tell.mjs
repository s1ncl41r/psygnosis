// Pillar 3, "chaos you can read": over a long seeded run with the player standing still, every charge hit on
// the player comes from a bumper that spent at least rules.bumperWindup in its wind-up first.
// (WO14) The giant may slam the still player too (he gets bored, then furious): each of his hits must come from a
// slam whose scheme (shifty eyes) came first, and whose fist landed rules.giant.slamAt after its act began.
// (WO15) He is shelved, so the bumper run is the game as played (no giant), and his part runs the same 90 s on a
// second page opened with #giant, as a player would bring him back.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';

const SECONDS = 90;

// The default sandbox plus two bumpers, the player still for `seconds`: every hit, charge, wind-up and giant act.
const STILL_RUN = (seconds) => {
  const psy = globalThis.__psy;
  psy.command({ type: 'addDefender', kind: 'bumper' });
  psy.command({ type: 'addDefender', kind: 'bumper' });
  psy.feed({});
  psy.clearEvents();
  for (let i = 0; i < seconds; i++) psy.advance(psy.stepsPerSecond);
  const ev = psy.events();
  const pick = (type) => ev.filter((e) => e.type === type);
  return {
    windup: psy.tuning().rules.bumperWindup,
    slamAt: psy.tuning().rules.giant.slamAt,
    shelved: psy.tuning().rules.giant.shelved,
    sps: psy.stepsPerSecond,
    hits: pick('hit').map((e) => ({ by: e.by, windup: e.windup, tick: e.tick })),
    charges: pick('charge').length,
    windups: pick('windup').length,
    schemes: pick('giantScheme').map((e) => ({ kind: e.kind, tick: e.tick })),
    acts: pick('giantAct').map((e) => ({ kind: e.kind, tick: e.tick })),
    slams: pick('giantSlam').map((e) => ({ tick: e.tick, hit: e.hit })),
  };
};

async function stillRun(game, hash) {
  const { page, errors, seed } = await openGame(game, { scene: 'default', hash });
  try {
    const r = await page.evaluate(STILL_RUN, SECONDS);
    expect(errors.length === 0, `page error${hash ? ' (#' + hash + ')' : ''}: ${errors[0]}`);
    return { ...r, seed };
  } finally {
    await page.close();
  }
}

export default async function tell(game) {
  // The game as played: the giant shelved.
  const r = await stillRun(game, '');
  const seed = r.seed;
  const charged = r.hits.filter((h) => h.by !== 'giant');
  expect(r.shelved, 'the giant is not shelved');
  expect(r.acts.length === 0 && r.hits.length === charged.length, `the shelved giant acted ${r.acts.length} times`);
  expect(charged.length > 0, `no charge hit the player in ${SECONDS} s (${r.charges} charges), so nothing was tested`);
  for (const h of charged) {
    expect(
      h.windup >= r.windup - 1e-9,
      `hit at tick ${h.tick} came from bumper ${h.by} after only ${h.windup.toFixed(3)} s of wind-up, want ${r.windup} (seed ${seed})`,
    );
  }

  // #giant: his hits, each after its scheme and the full slamAt.
  const g = await stillRun(game, 'giant');
  const giant = g.hits.filter((h) => h.by === 'giant');
  expect(!g.shelved, '#giant did not unshelve the giant');
  for (const h of giant) {
    const act = g.acts.filter((a) => a.kind === 'slam' && a.tick <= h.tick).pop();
    const scheme = g.schemes.filter((s) => s.kind === 'slam' && s.tick <= (act?.tick ?? -1)).pop();
    expect(act && scheme, `the giant hit the player at tick ${h.tick} with no slam scheme and act before it (seed ${seed})`);
    expect((h.tick - act.tick) / g.sps >= g.slamAt - 1e-9, `the giant's fist hit ${((h.tick - act.tick) / g.sps).toFixed(3)} s after its act, want ${g.slamAt} (seed ${seed})`);
  }
  for (const h of g.hits.filter((q) => q.by !== 'giant')) {
    expect(h.windup >= g.windup - 1e-9, `#giant run: hit at tick ${h.tick} from bumper ${h.by} after only ${h.windup.toFixed(3)} s of wind-up (seed ${seed})`);
  }
  return `${charged.length} charge hits in ${SECONDS} s, all after a full ${r.windup} s wind-up (${r.windups} wind-ups, ${r.charges} charges), giant shelved; ` +
    `#giant: ${g.acts.length} acts, ${g.slams.length} slams, ${giant.length} hits, each after its scheme and ${g.slamAt} s`;
}

runIfMain(import.meta.url, tell);

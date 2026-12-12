// Pillar 3, "chaos you can read": over a long seeded run with the player standing still, every charge hit on
// the player comes from a bumper that spent at least rules.bumperWindup in its wind-up first.
// (WO14) The giant may slam the still player too (he gets bored, then furious): each of his hits must come from a
// slam whose scheme (shifty eyes) came first, and whose fist landed rules.giant.slamAt after its act began.
// (WO15) He is shelved, so the bumper run is the game as played (no giant), and his part runs the same 90 s on a
// second page opened with #giant, as a player would bring him back.
// (WO24) The default sandbox has a spitter too: every direct hit from its blobs comes after its full wind-up.
// (WO25) And the arena, where touch hurts and bumpers hunt: every charge hit after its full wind-up.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';

const SECONDS = 90;

// The default sandbox plus two bumpers, the player still for `seconds`: every hit, charge, wind-up and giant act.
// (WO24) Without Rift posts: the shielder now holds the zone's slot facing the player, which leaves every bumper's
// post out of lane-guard reach of a player standing still, so posted bumpers would never charge here. The posted
// bumper's tell is covered by the pitch run below.
const STILL_RUN = (seconds) => {
  const psy = globalThis.__psy;
  psy.setTuning('rules', 'rift.on', false);
  psy.command({ type: 'addDefender', kind: 'bumper' });
  psy.command({ type: 'addDefender', kind: 'bumper' });
  psy.feed({});
  psy.clearEvents();
  for (let i = 0; i < seconds; i++) psy.advance(psy.stepsPerSecond);
  const ev = psy.events();
  const pick = (type) => ev.filter((e) => e.type === type);
  return {
    windup: psy.tuning().rules.bumperWindup,
    spitWindup: psy.tuning().rules.spitter.windup,
    slamAt: psy.tuning().rules.giant.slamAt,
    shelved: psy.tuning().rules.giant.shelved,
    sps: psy.stepsPerSecond,
    hits: pick('hit').map((e) => ({ by: e.by, kind: e.kind, windup: e.windup, tick: e.tick, charge: e.charge })),
    spits: pick('spit').length,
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

// (WO20) The pitch's three touches: the player stands still beside a bumper's home (within its lane guard, not
// touching), put back there after every out. Every touch from a charge must come after the full wind-up; a touch
// from your own walk into an idle bumper (charge: false) isn't a charge.
const PITCH_RUN = (seconds) => {
  const psy = globalThis.__psy;
  psy.restart('pitch', 'bouncers');
  psy.feed({ confirm: true }, 1);
  psy.advance(1);
  psy.feed({});
  psy.advance(1);
  const R = psy.tuning().rules;
  // Beside the first bumper's home, within its lane guard; put back there whenever knocked (or retried) away.
  const home = () => psy.state().defenders.find((d) => d.type === 'bumper' && d.home)?.home;
  const spot = () => {
    const h = home();
    if (h) psy.command({ type: 'teleport', x: h.x - (R.rift.laneGuard - 0.5), y: h.y });
  };
  spot();
  psy.clearEvents();
  for (let i = 0; i < seconds; i++) {
    psy.advance(psy.stepsPerSecond);
    const h = home();
    const p = psy.state().player;
    if (h && Math.hypot(p.x - h.x, p.y - h.y) > R.rift.laneGuard) spot();
  }
  const ev = psy.events();
  return {
    windup: R.bumperWindup,
    hits: ev.filter((e) => e.type === 'hit').map((e) => ({ by: e.by, kind: e.kind, windup: e.windup, tick: e.tick, charge: e.charge })),
    outs: ev.filter((e) => e.type === 'out').length,
  };
};

export default async function tell(game) {
  // The game as played: the giant shelved.
  const r = await stillRun(game, '');
  const seed = r.seed;
  const charged = r.hits.filter((h) => h.by !== 'giant' && h.charge !== false);
  // (WO24) The default sandbox has a spitter: its direct hits (not charges) each after its full wind-up.
  const spat = r.hits.filter((h) => h.kind === 'spitter');
  expect(r.shelved, 'the giant is not shelved');
  expect(r.acts.length === 0 && r.hits.length === charged.length + spat.length, `the shelved giant acted ${r.acts.length} times, or a hit came from neither a charge nor a spit`);
  expect(spat.length > 0, `no spitter hit the still player in ${SECONDS} s (${r.spits} spits), so nothing was tested`);
  for (const h of spat) {
    expect(h.windup >= r.spitWindup - 1e-9, `spit hit at tick ${h.tick} came from spitter ${h.by} after only ${h.windup?.toFixed(3)} s of wind-up, want ${r.spitWindup} (seed ${seed})`);
  }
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
  for (const h of g.hits.filter((q) => q.kind === 'spitter')) {
    expect(h.windup >= g.spitWindup - 1e-9, `#giant run: spit hit at tick ${h.tick} after only ${h.windup?.toFixed(3)} s of wind-up (seed ${seed})`);
  }
  for (const h of g.hits.filter((q) => q.by !== 'giant' && q.charge !== false)) {
    expect(h.windup >= g.windup - 1e-9, `#giant run: hit at tick ${h.tick} from bumper ${h.by} after only ${h.windup.toFixed(3)} s of wind-up (seed ${seed})`);
  }

  // (WO20) The pitch: every charge's touch after the full wind-up.
  const { page, errors } = await openGame(game, { mode: 'pitch', scene: 'default' });
  let p;
  try {
    p = await page.evaluate(PITCH_RUN, SECONDS);
    expect(errors.length === 0, `page error (pitch): ${errors[0]}`);
  } finally {
    await page.close();
  }
  const pc = p.hits.filter((h) => h.charge);
  expect(pc.length > 0, `on the pitch no charge touched the player in ${SECONDS} s (${p.hits.length} touches), so nothing was tested`);
  for (const h of pc) {
    expect(h.kind === 'bumper' && h.windup >= p.windup - 1e-9, `pitch: a charge touch at tick ${h.tick} from ${h.kind} ${h.by} after only ${h.windup?.toFixed(3)} s of wind-up (seed ${seed})`);
  }
  // (WO25) The arena, touch hurting and bumpers hunting: the player still, health held high, bumpers only. Every
  // charge that hurts comes after the full wind-up; idle touches (charge: false) aren't charges.
  const { page: ap, errors: ae } = await openGame(game, { mode: 'arena', scene: 'default' });
  let a;
  try {
    a = await ap.evaluate((seconds) => {
      const psy = globalThis.__psy;
      const R = psy.tuning().rules;
      R.arena.roster.forEach((e, i) => psy.setTuning('rules', `arena.roster.${i}.on`, e.type === 'bumper'));
      psy.restart('arena');
      psy.command({ type: 'set', hp: 999, maxHp: 999, arenaT: 60 });
      psy.feed({});
      psy.clearEvents();
      for (let i = 0; i < seconds; i++) psy.advance(psy.stepsPerSecond);
      const ev = psy.events();
      return {
        windup: R.bumperWindup,
        hits: ev.filter((e) => e.type === 'hit').map((e) => ({ by: e.by, kind: e.kind, windup: e.windup, tick: e.tick, charge: e.charge })),
      };
    }, SECONDS);
    expect(ae.length === 0, `page error (arena): ${ae[0]}`);
  } finally {
    await ap.close();
  }
  const ac = a.hits.filter((h) => h.charge);
  expect(ac.length > 0, `in the arena no charge hit the still player in ${SECONDS} s (${a.hits.length} hits), so nothing was tested`);
  for (const h of ac) {
    expect(h.kind === 'bumper' && h.windup >= a.windup - 1e-9, `arena: a charge hit at tick ${h.tick} from ${h.kind} ${h.by} after only ${h.windup?.toFixed(3)} s of wind-up (seed ${seed})`);
  }
  return `${charged.length} charge hits in ${SECONDS} s, all after a full ${r.windup} s wind-up (${r.windups} wind-ups, ${r.charges} charges), giant shelved; ` +
    `arena: ${ac.length} charge hits (of ${a.hits.length}), all after the full wind-up; ` +
    `${spat.length} spit hits (${r.spits} spits), all after a full ${r.spitWindup} s wind-up; ` +
    `#giant: ${g.acts.length} acts, ${g.slams.length} slams, ${giant.length} hits, each after its scheme and ${g.slamAt} s; ` +
    `pitch: ${pc.length} charge touches (of ${p.hits.length}, ${p.outs} outs), all after the full wind-up`;
}

runIfMain(import.meta.url, tell);

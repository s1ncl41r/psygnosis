// Rift rules (WO17):
// - Disarmed: carrying 1, a ground dash through a grabber doesn't daze it; a slam press in the air is denied with
//   why 'carrying'; a stomp onto a bumper bounces the player and doesn't daze it. Empty-handed, all three work.
// - Posts: carrying at (9, 0), standing still: within 2.5 s the Leaper is within 1 of its rim post; each bumper
//   comes within 1 of its lane post, between the hole and the player (0.3 to 0.8 of the way); the hugger closes in
//   from the far side of the player.
// - Zone: empty-handed, bumpers settle within 1 of the ring; a grabber nearer a ground sphere takes it first.
// - Scoring: a walk-in of 4 adds 1.0; a dunk of 6 adds 10.5; round 1's target is 16.
// - Wave: a dunk of 3 dazes a defender 8 from the hole and not one 10 away; a dunk of 10 dazes one 16 away.
// - #classic is the WO16 game (a tackle while carrying dazes; target 20). Same seed and inputs, same run.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

// Carry `carry` spheres, then dash through a grabber, slam in the air, and stomp a bumper. Run in the page.
const ARMS = `(carry) => {
  const psy = globalThis.__psy;
  const { pickUpRow, evs } = eval(DRIVE);
  const out = {};
  psy.command({ type: 'set', hp: 99, maxHp: 99 });
  psy.command({ type: 'teleport', x: -6, y: 4 });
  psy.advance(20);
  if (carry) pickUpRow(carry);
  psy.advance(30);
  const carried = () => psy.state().chain.length;

  // A dash through a grabber 2.5 to the right (its first cooldown keeps it from stealing this soon).
  let p = psy.state().player;
  psy.command({ type: 'addDefender', kind: 'grabber', at: [p.x + 2.5, p.y] });
  psy.advance(2);
  psy.clearEvents();
  psy.feed({ stick: [1, 0], tackle: true }, 1);
  psy.advance(1);
  psy.feed({ stick: [1, 0] });
  let s = psy.state();
  let dizzy = 0;
  for (let i = 0; i < 30; i++) {
    s = psy.advance(1);
    dizzy = Math.max(dizzy, s.defenders[0]?.dizzy ?? 0);
  }
  psy.feed({});
  out.dash = { carried: s.chain.length, dizzy, hits: evs('tackleHit').length, tackles: evs('tackle').length };
  psy.command({ type: 'clearDefenders' });
  psy.advance(60);

  // A slam: a full jump to the top, then press jump again (WO23: the slam is on the jump button).
  psy.clearEvents();
  const hold = Math.ceil(psy.tuning().feel.chargeJump.tapTime * psy.stepsPerSecond) + 2;
  psy.feed({ jump: true }, hold);
  for (let i = 0; i < 22 + hold; i++) psy.advance(1);
  psy.feed({ jump: true }, 1);
  psy.advance(1);
  psy.feed({});
  for (let i = 0; i < 90 && !psy.state().player.grounded; i++) psy.advance(1);
  out.slam = { slams: evs('slam').length, denied: evs('denied').filter((e) => e.action === 'slam').map((e) => e.why ?? null), carried: carried() };
  psy.advance(60);

  // A stomp: dropped onto a bumper's head from above.
  p = psy.state().player;
  psy.command({ type: 'addDefender', kind: 'bumper', at: [p.x + 3, p.y] });
  psy.advance(30);
  const b = psy.state().defenders[0];
  psy.clearEvents();
  psy.command({ type: 'teleport', x: b.x, y: b.y, z: 1.7 });
  let st = psy.state();
  let bd = 0;
  for (let i = 0; i < 40; i++) {
    st = psy.advance(1);
    bd = Math.max(bd, st.defenders[0]?.dizzy ?? 0);
  }
  out.stomp = { stomps: evs('stomp').length, bounces: evs('bounce').length, dizzy: bd, carried: st.chain.length, statStomps: st.stats.stomps, statBounces: st.stats.bounces };
  psy.command({ type: 'clearDefenders' });
  return out;
}`;

async function arms(game, carry, hash) {
  const { page, errors } = await openGame(game, { mode: 'sandbox', hash });
  try {
    // ARMS is evaluated where DRIVE is in scope (a direct eval), so its own eval(DRIVE) finds it.
    const r = await page.evaluate(([DRIVE, src, carry]) => eval(src)(carry), [DRIVE, ARMS, carry]);
    expect(errors.length === 0, `page error: ${errors[0]}`);
    return r;
  } finally {
    await page.close();
  }
}

// Steps in the page, returning the state; the posts by defender id.
const POSTS = `(id) => (globalThis.__psy.state().defence.posts.find((q) => q.id === id) ?? null)`;

export default async function rift(game) {
  // --- Disarmed, and armed ---
  const held = await arms(game, 1, undefined);
  const empty = await arms(game, 0, undefined);
  const classic = await arms(game, 1, 'classic');
  expect(held.dash.carried === 1 && held.dash.tackles === 1 && held.dash.hits === 0 && held.dash.dizzy === 0,
    `carrying, a dash through a grabber: ${JSON.stringify(held.dash)}; want 1 carried, 1 dash, no hit, not dazed`);
  expect(empty.dash.tackles === 1 && empty.dash.hits === 1 && empty.dash.dizzy > 0, `empty-handed, a dash through a grabber: ${JSON.stringify(empty.dash)}; want it dazed`);
  expect(classic.dash.carried === 1 && classic.dash.hits === 1 && classic.dash.dizzy > 0, `#classic, carrying, a dash through a grabber: ${JSON.stringify(classic.dash)}; want it dazed`);
  expect(held.slam.slams === 0 && held.slam.denied.includes('carrying'), `carrying, a slam press: ${JSON.stringify(held.slam)}; want denied, why carrying`);
  expect(empty.slam.slams === 1, `empty-handed, a slam press: ${JSON.stringify(empty.slam)}; want a slam`);
  expect(held.stomp.bounces === 1 && held.stomp.stomps === 0 && held.stomp.dizzy === 0 && held.stomp.statStomps === 0 && held.stomp.statBounces === 1,
    `carrying, onto a bumper: ${JSON.stringify(held.stomp)}; want a bounce, not a stomp, not dazed`);
  expect(empty.stomp.stomps === 1 && empty.stomp.dizzy > 0, `empty-handed, onto a bumper: ${JSON.stringify(empty.stomp)}; want a stomp that dazes`);

  // --- Posts: carrying, standing at (9, 0). The Leaper and bumpers in one run; the hugger in its own (the
  // bumpers' charges would knock the sphere loose before it arrives). ---
  const postRun = async (SPAWN) => {
  const P = await openGame(game, { mode: 'sandbox' });
  try {
    const out = await P.page.evaluate(([DRIVE, POSTS, SPAWN]) => {
      const psy = globalThis.__psy;
      const { evs } = eval(DRIVE);
      const postOf = eval(POSTS);
      const R = psy.tuning().rules.rift;
      psy.command({ type: 'set', hp: 99, maxHp: 99 });
      psy.command({ type: 'addBlocks', at: [9.6, 0, psy.tuning().rules.lootRadius + 0.01] });
      psy.advance(30);
      psy.clearEvents();
      psy.command({ type: 'teleport', x: 9, y: 0 });
      psy.advance(40);
      const carrying = psy.state().chain.length;
      for (const [kind, at] of SPAWN) psy.command({ type: 'addDefender', kind, at });
      let s = psy.advance(1);
      const ids = { hugger: s.defenders.find((d) => d.type === 'hugger')?.id };
      const bumpers = s.defenders.filter((d) => d.type === 'bumper').map((d) => d.id);
      const best = Object.fromEntries(bumpers.map((id) => [id, { dist: Infinity, along: null }]));
      let leaperDist = Infinity;
      let hugAt = null;
      let hugEarly = false;
      let hugPost = Infinity;
      let carrySteps = 0;
      for (let i = 0; i < 2.5 * psy.stepsPerSecond; i++) {
        psy.command({ type: 'teleport', x: 9, y: 0 });
        s = psy.advance(1);
        const p = s.player;
        // Measured only while the carrying stance holds (a hugger's cling or a charge can shake the sphere loose).
        if (s.defence.stance !== 'carry' || s.chain.length === 0) continue;
        carrySteps++;
        for (const d of s.defenders) {
          const q = postOf(d.id);
          if (!q) continue;
          const dist = Math.hypot(d.x - q.x, d.y - q.y);
          if (d.type === 'leaper') leaperDist = Math.min(leaperDist, dist);
          if (d.type === 'bumper' && d.st === 'stalk' && dist < best[d.id].dist) best[d.id] = { dist, along: d.x / p.x };
          // (WO18) trapBack 5 is outside trapClose: while the player stands still, the hugger waits behind.
          if (d.id === ids.hugger && Math.hypot(d.x - p.x, d.y - p.y) <= R.trapClose) hugEarly = true;
          if (d.id === ids.hugger) hugPost = Math.min(hugPost, dist);
        }
      }
      // (WO18) Then the player backs up toward it: it closes in.
      if (ids.hugger !== undefined) {
        for (let i = 0; i < 1.5 * psy.stepsPerSecond && hugAt === null; i++) {
          psy.feed({ stick: [1, 0] });
          s = psy.advance(1);
          const d = s.defenders.find((q) => q.id === ids.hugger);
          if (d && Math.hypot(d.x - s.player.x, d.y - s.player.y) <= R.trapClose) hugAt = { x: d.x, y: d.y, px: s.player.x };
        }
        psy.feed({});
      }
      return { carrying, carrySteps, sets: evs('defenceSet').length, leaperDist, bumpers: Object.values(best), hugAt, hugEarly, hugPost };
    }, [DRIVE, POSTS, SPAWN]);
    expect(P.errors.length === 0, `page error: ${P.errors[0]}`);
    return out;
  } finally {
    await P.page.close();
  }
  };
  const posts = await postRun([['leaper', [2, 4]], ['bumper', [4.5, -1]], ['bumper', [4.5, 3.5]]]);
  const hug = await postRun([['hugger', [13, 6]]]);
  posts.hugAt = hug.hugAt;
  expect(!hug.hugEarly && hug.hugPost < 1, `(WO18) the hugger should wait on its post behind a still player: closed early ${hug.hugEarly}, nearest its post ${hug.hugPost.toFixed(2)}`);
  expect(posts.carrying === 1 && posts.carrySteps > 0 && posts.sets >= 1, `posts: carrying ${posts.carrying}, ${posts.carrySteps} steps in the carry stance, ${posts.sets} defence sets`);
  expect(posts.leaperDist < 1, `the Leaper came no nearer than ${posts.leaperDist.toFixed(2)} to its rim post in 2.5 s`);
  for (const b of posts.bumpers) {
    expect(b.dist < 1 && b.along >= 0.3 && b.along <= 0.8, `a bumper came within ${b.dist.toFixed(2)} of its lane post, ${b.along?.toFixed(2)} of the way to the player`);
  }
  expect(posts.hugAt && posts.hugAt.x > posts.hugAt.px, `the hugger closed in from ${JSON.stringify(posts.hugAt)} as the player backed up: want the far side of the player from the hole`);

  // --- (WO18) A bumper holds its lane: no wind-up with the player 6 from its post; one once within laneGuard ---
  const G = await openGame(game, { mode: 'sandbox' });
  let guard;
  try {
    guard = await G.page.evaluate(([DRIVE, POSTS]) => {
      const psy = globalThis.__psy;
      const { evs } = eval(DRIVE);
      const postOf = eval(POSTS);
      const R = psy.tuning().rules.rift;
      psy.command({ type: 'set', hp: 99, maxHp: 99 });
      // The post sits laneAt of the way from the hole to the player, so the player is (1 - laneAt) * L from it.
      const far = 6 / (1 - R.laneAt);
      psy.command({ type: 'addBlocks', at: [far + 0.6, 0, psy.tuning().rules.lootRadius + 0.01] });
      psy.advance(30);
      psy.command({ type: 'teleport', x: far, y: 0 });
      psy.advance(40);
      psy.command({ type: 'addDefender', kind: 'bumper', at: [far * R.laneAt, 2] });
      let s = psy.advance(1);
      const id = s.defenders.find((d) => d.type === 'bumper').id;
      psy.clearEvents();
      let farGap = Infinity;
      let onPost = Infinity;
      for (let i = 0; i < 3 * psy.stepsPerSecond; i++) {
        psy.command({ type: 'teleport', x: far, y: 0 });
        s = psy.advance(1);
        const q = postOf(id);
        const d = s.defenders.find((x) => x.id === id);
        if (q && d) { farGap = Math.min(farGap, Math.hypot(s.player.x - q.x, s.player.y - q.y)); onPost = Math.min(onPost, Math.hypot(d.x - q.x, d.y - q.y)); }
      }
      const farWinds = evs('windup').filter((e) => e.id === id).length;
      const carryingFar = s.chain.length;
      // Now close: the player stands where the post is within laneGuard (cooldowns long over).
      const near = (R.laneGuard - 0.3) / (1 - R.laneAt);
      psy.clearEvents();
      let nearWinds = 0;
      for (let i = 0; i < 1.5 * psy.stepsPerSecond && nearWinds === 0; i++) {
        psy.command({ type: 'teleport', x: near, y: 0 });
        psy.advance(1);
        nearWinds = evs('windup').filter((e) => e.id === id).length;
      }
      return { farWinds, farGap, onPost, carryingFar, nearWinds, near };
    }, [DRIVE, POSTS]);
    expect(G.errors.length === 0, `page error: ${G.errors[0]}`);
  } finally {
    await G.page.close();
  }
  expect(guard.carryingFar === 1 && guard.onPost < 1 && guard.farWinds === 0,
    `(WO18) a bumper on its post, player ${guard.farGap.toFixed(2)} from the post: ${guard.farWinds} wind-ups (want 0), nearest its post ${guard.onPost.toFixed(2)}, carrying ${guard.carryingFar}`);
  expect(guard.nearWinds >= 1, `(WO18) the player within laneGuard of the post (standing at ${guard.near.toFixed(2)}): no wind-up`);

  // --- The zone: empty-handed ---
  const Z = await openGame(game, { mode: 'sandbox' });
  let zone;
  try {
    zone = await Z.page.evaluate(([DRIVE, POSTS]) => {
      const psy = globalThis.__psy;
      const { walkTo, restZ, evs } = eval(DRIVE);
      const postOf = eval(POSTS);
      const R = psy.tuning().rules.rift;
      psy.command({ type: 'set', hp: 99, maxHp: 99 });
      psy.command({ type: 'teleport', x: 0, y: -13.5 });
      psy.command({ type: 'addDefender', kind: 'bumper', at: [3, -3] });
      psy.command({ type: 'addDefender', kind: 'bumper', at: [-3, 4] });
      let s = psy.advance(1);
      for (let i = 0; i < 3 * psy.stepsPerSecond; i++) {
        psy.command({ type: 'teleport', x: 0, y: -13.5 });
        s = psy.advance(1);
      }
      const ring = s.defenders.map((d) => {
        const q = postOf(d.id);
        return { fromHole: Math.hypot(d.x, d.y), toPost: Math.hypot(d.x - q.x, d.y - q.y), st: d.st };
      });
      psy.command({ type: 'clearDefenders' });
      // The race: a grabber past its first cooldown (up to firstCooldown[1]); then a sphere 2 beyond it, on the far
      // side from the player, and the player walks for it.
      psy.command({ type: 'teleport', x: 0, y: -6 });
      psy.command({ type: 'addDefender', kind: 'grabber', at: [6, -6] });
      psy.advance(Math.ceil(psy.tuning().rules.firstCooldown[1] * psy.stepsPerSecond) + 5);
      const g = psy.state().defenders[0];
      const me = psy.state().player;
      const gd = Math.hypot(g.x - me.x, g.y - me.y);
      const sx = g.x + ((g.x - me.x) / gd) * 2;
      const sy = g.y + ((g.y - me.y) / gd) * 2;
      psy.command({ type: 'addBlocks', at: [sx, sy, restZ() + 0.01] });
      psy.advance(1);
      psy.clearEvents();
      walkTo(sx, sy, 0.3, 240, (q) => q.chain.length > 0 || evs('grab').length > 0);
      psy.advance(10);
      return { ring, ringR: R.zoneRing, grabs: evs('grab').length, carried: psy.state().chain.length, stance: psy.state().defence.stance };
    }, [DRIVE, POSTS]);
    expect(Z.errors.length === 0, `page error: ${Z.errors[0]}`);
  } finally {
    await Z.page.close();
  }
  for (const b of zone.ring) {
    expect(Math.abs(b.fromHole - zone.ringR) < 1 && b.toPost < 1, `zone: a bumper settled ${b.fromHole.toFixed(2)} from the hole (ring ${zone.ringR}), ${b.toPost.toFixed(2)} from its post (${b.st})`);
  }
  expect(zone.grabs === 1 && zone.carried === 0, `the race: ${zone.grabs} grabs, the player carrying ${zone.carried}; want the grabber to take it`);

  // --- Scoring and the target ---
  const S = await openGame(game, { mode: 'run', scene: 'empty' });
  let score;
  try {
    score = await S.page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { walkTo, pickUpRow, evs } = eval(DRIVE);
      const target = psy.state().run.target;
      pickUpRow(4);
      psy.clearEvents();
      walkTo(0, 0, 0.1, 900, () => evs('bank').length > 0);
      psy.advance(5);
      const walk = { banked: psy.state().run.banked, ev: evs('bank')[0] ?? null };
      psy.advance(120);
      // Away from the hole first, so the row isn't walked through it.
      psy.command({ type: 'teleport', x: -6, y: 5 });
      psy.advance(20);
      pickUpRow(6);
      psy.clearEvents();
      psy.command({ type: 'teleport', x: 0, y: 0, z: 1.6 });
      psy.advance(3);
      const dunk = { banked: psy.state().run.banked, ev: evs('dunk')[0] ?? null };
      return { target, walk, dunk };
    }, DRIVE);
    expect(S.errors.length === 0, `page error: ${S.errors[0]}`);
  } finally {
    await S.page.close();
  }
  expect(score.target === 16, `round 1's target is ${score.target}, want 16`);
  expect(score.walk.ev?.n === 4 && score.walk.banked === 1, `a walk-in of ${score.walk.ev?.n} took the target to ${score.walk.banked}, want 4 and 1.0`);
  expect(score.dunk.ev?.n === 6 && score.dunk.ev.value === 10.5 && Math.abs(score.dunk.banked - 11.5) < 1e-9,
    `a dunk of ${score.dunk.ev?.n} was worth ${score.dunk.ev?.value} (target at ${score.dunk.banked}), want 6, 10.5 and 11.5`);

  // --- The wave grows with the load ---
  const wave = async (n, near, far) => {
    const g = await openGame(game, { mode: 'sandbox', scene: 'empty' });
    try {
      return await g.page.evaluate(([DRIVE, n, near, far]) => {
        const psy = globalThis.__psy;
        const { pickUpRow } = eval(DRIVE);
        psy.command({ type: 'teleport', x: -6, y: 5 });
        psy.advance(20);
        pickUpRow(n);
        psy.command({ type: 'teleport', x: 0, y: -4 });
        psy.advance(20);
        const at = [near, far].filter(Boolean).map((r, k) => [r * Math.cos(k ? 3.9 : 0.8), r * Math.sin(k ? 3.9 : 0.8)]);
        for (const q of at) psy.command({ type: 'addDefender', kind: 'leaper', at: q });
        psy.advance(1);
        const before = psy.state().defenders.map((d) => Math.hypot(d.x, d.y));
        const carried = psy.state().chain.length;
        psy.command({ type: 'teleport', x: 0, y: 0, z: 1.6 });
        const s = psy.advance(3);
        const dunk = psy.events().filter((e) => e.type === 'dunk').pop();
        return { carried, n: dunk?.n, reach: dunk?.reach, dist: before, dizzy: s.defenders.map((d) => d.dizzy), types: psy.events().map((e) => e.type).slice(-12).join(',') };
      }, [DRIVE, n, near, far]);
    } finally {
      await g.page.close();
    }
  };
  const w3 = await wave(3, 8, 10);
  const w10 = await wave(10, 16, 0);
  expect(w3.n === 3 && w3.dizzy[0] > 0 && w3.dizzy[1] === 0,
    `carrying ${w3.carried} [${w3.types}], a dunk of ${w3.n} (reach ${w3.reach}): defenders ${w3.dist.map((d) => d.toFixed(1)).join(', ')} away dizzy ${w3.dizzy.map((d) => d.toFixed(2)).join(', ')}; want the first dazed, the second not`);
  expect(w10.n === 10 && w10.dizzy[0] > 0, `a dunk of ${w10.n} (reach ${w10.reach}): a defender ${w10.dist[0].toFixed(1)} away dizzy ${w10.dizzy[0]}; want dazed`);

  // --- #classic: target 20 ---
  const C = await openGame(game, { mode: 'run', hash: 'classic' });
  let classicTarget;
  try {
    classicTarget = await C.page.evaluate(() => globalThis.__psy.state().run.target);
  } finally {
    await C.page.close();
  }
  expect(classicTarget === 20, `#classic round 1 target ${classicTarget}, want 20`);

  // --- Same seed, same inputs, same run (the default sandbox, carrying and the defence included) ---
  const runOnce = async () => {
    const g = await openGame(game, { scene: 'default' });
    try {
      return await g.page.evaluate(() => {
        const psy = globalThis.__psy;
        const dirs = [[1, 0], [0.7, 0.7], [0, 1], [-1, 0.2], [0, -1], [-0.6, -0.8]];
        let sets = 0;
        for (let i = 0; i < 900; i++) {
          psy.feed({ stick: dirs[Math.floor(i / 70) % dirs.length], jump: i % 90 < 25, tackle: i % 131 === 60, slam: i % 97 === 20 }, 1);
          psy.advance(1);
        }
        sets = psy.events().filter((e) => e.type === 'defenceSet').length;
        return { json: JSON.stringify(psy.state()), events: psy.events().length, sets };
      });
    } finally {
      await g.page.close();
    }
  };
  const a = await runOnce();
  const b = await runOnce();
  expect(a.json === b.json && a.events === b.events, 'the same seed and inputs gave different runs');

  return `carrying: dash dodges (no hit), slam denied (carrying), stomp bounces (not dazed); empty-handed and #classic hit; ` +
    `posts: Leaper ${posts.leaperDist.toFixed(2)} from its rim post, bumpers ${posts.bumpers.map((b) => `${b.dist.toFixed(2)} at ${b.along.toFixed(2)}`).join(' / ')}, ` +
    `hugger closed from x ${posts.hugAt.x.toFixed(1)}; zone ring ${zone.ring.map((b) => b.fromHole.toFixed(2)).join('/')}; grabber won the race; ` +
    `target 16: walk-in 4 = 1.0, dunk 6 = 10.5; wave 3 reach ${w3.reach.toFixed(1)}, 10 reach ${w10.reach.toFixed(1)}; #classic target 20; ` +
    `900 steps twice identical (${a.events} events, ${a.sets} defence sets)`;
}

runIfMain(import.meta.url, rift);

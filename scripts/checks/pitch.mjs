// The pitch (WO19): a one-way attack against a ladder of creature teams.
// - The court is 72 x 20; the player starts at (-32, 0); the only hole is the goal at (31, 0). The team card holds
//   the world still until confirm starts the match.
// - A dunk of 6 at the goal adds 10.5 and ends the trip; after tripPause the player is back at the start with 24
//   fresh spheres and every line defender at its home. Running back left while carrying doesn't end a trip.
// - The clock ending, and health reaching 0, each end the match with matchOver and the right why.
// - Medals: scores at 0.99, 1.0, 1.3 and 1.6 x target give none, bronze, silver, gold.
// - Formation: at a trip's start every line defender is within 1 of its home; a carrier 4 past a line turns that
//   line's bumpers into lane posts round the goal within 1.5 s; empty-handed, they go back home. A grabber leaves
//   its home to press a carrier within pressRange and goes back after.
// - No pick and no mutations ever; pickups appear. Same seed and inputs, same match.
// - Render: the camera's focus leads the player toward the goal by pitchCam.lead; the goal is inside the fog from
//   the start line.
// - The ladder: beating team 1 unlocks team 2; losing keeps you on team 1; progress survives a reload; a storage
//   failure doesn't crash (progress lasts for the session).
// (WO20) This is the WO19 match (trips, a clock, five health), shelved behind #trips: every page opens with it.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

// Open the pitch (#trips) on a known ladder (pages share storage) and a given team, its card up.
async function pitchPage(game, team = 'bouncers', scene = 'default') {
  const g = await openGame(game, { mode: 'pitch', scene, hash: 'trips' });
  await g.page.evaluate((team) => {
    globalThis.__psy.ladder.reset();
    globalThis.__psy.restart('pitch', team);
  }, team);
  return g;
}

// In-page: start the match through the card (confirm, as a pad would).
const START = `() => {
  const psy = globalThis.__psy;
  psy.feed({ confirm: true }, 1);
  psy.advance(1);
  psy.feed({});
  return psy.advance(1);
}`;

async function sim(game) {
  const g = await pitchPage(game);
  try {
    const r = await g.page.evaluate(([DRIVE, START]) => {
      const psy = globalThis.__psy;
      const { walkTo, pickUpRow, evs } = eval(DRIVE);
      const sps = psy.stepsPerSecond;
      const T = psy.tuning();
      const P = T.rules.pitch;
      const out = {};
      const homeDist = (d) => Math.hypot(d.x - d.home.x, d.y - d.home.y);
      // --- The pitch, and the card holding the world still ---
      let s = psy.state();
      out.geo = { court: s.court, start: { x: s.player.x, y: s.player.y }, holes: s.holes.map((h) => ({ x: h.x, y: h.y, r: h.r })), phase: s.match.phase, card: psy.pitchScreens().view, run: s.run };
      psy.feed({ stick: [1, 0] });
      s = psy.advance(30);
      psy.feed({});
      out.intro = { x: s.player.x, timeLeft: s.match.timeLeft, phase: s.match.phase };
      out.homes0 = s.defenders.filter((d) => d.home).map(homeDist);
      out.goalDefs = s.defenders.filter((d) => d.goal).length;
      psy.clearEvents();
      s = eval(START)();
      out.started = { phase: s.match.phase, card: psy.pitchScreens().view, ev: evs('matchStart').length, jumps: evs('jump').length };
      psy.command({ type: 'set', hp: 99, maxHp: 99 });
      psy.advance(1);

      // --- Running back left while carrying doesn't end the trip ---
      psy.command({ type: 'teleport', x: -24, y: 8 });
      psy.advance(10);
      pickUpRow(2);
      const back = walkTo(-30, 8, 0.3, 120);
      out.back = { carried: back.chain.length, trip: back.match.trip, phase: back.match.phase, x: back.player.x };

      // --- A dunk of 6 ends the trip, and the next starts fresh ---
      psy.command({ type: 'scatterAll' });
      psy.command({ type: 'teleport', x: -24, y: -8 });
      psy.advance(40);
      pickUpRow(6);
      psy.clearEvents();
      const carried = psy.state().chain.length;
      psy.command({ type: 'teleport', x: P.goal.x, y: P.goal.y, z: 1.6 });
      s = psy.advance(3);
      const te = evs('tripEnd')[0] ?? null;
      out.dunk = { carried, dunks: evs('dunk').length, tripEnd: te, score: s.match.score, phase: s.match.phase };
      // The pause runs after the dunk's hit-stop (frozen steps don't count down).
      let waited = 0;
      while (s.match.phase === 'reset' && waited < 3 * sps) {
        s = psy.advance(1);
        waited++;
      }
      out.next = {
        waited: waited / sps,
        phase: s.match.phase, trip: s.match.trip, x: s.player.x, y: s.player.y,
        blocks: s.blocks.filter((b) => b.state === 'ground').length, all: s.blocks.length,
        homes: s.defenders.filter((d) => d.home).map(homeDist), tripStart: evs('tripStart').length, popIn: evs('popIn').length,
      };

      // --- Formation: a carrier 4 past the line; then empty-handed ---
      const lineX = T.teams[0].trips.lines[0].x;
      psy.command({ type: 'teleport', x: -30, y: 8 });
      psy.advance(10);
      pickUpRow(1);
      psy.clearEvents();
      psy.command({ type: 'teleport', x: lineX + 4, y: 0 });
      let beatenAt = null;
      let lanes = null;
      for (let i = 0; i < Math.round(1.5 * sps); i++) {
        s = psy.advance(1);
        const line = s.defenders.filter((d) => d.line === 0);
        if (line.every((d) => d.beaten && d.post && d.post.x > s.player.x)) {
          beatenAt = i / sps;
          lanes = line.map((d) => ({ post: d.post, home: d.home }));
          break;
        }
      }
      // Hold there 1.5 s: the beaten line runs toward its lane posts round the goal.
      const x0 = s.defenders.filter((d) => d.line === 0).map((d) => d.x);
      for (let i = 0; i < Math.round(1.5 * sps); i++) s = psy.advance(1);
      const moved = s.defenders.filter((d) => d.line === 0).map((d, k) => d.x - x0[k]);
      const toPost = s.defenders.filter((d) => d.line === 0).map((d) => (d.post ? Math.hypot(d.x - d.post.x, d.y - d.post.y) : null));
      out.beaten = { at: beatenAt, lanes, carried: s.chain.length, lineBeaten: evs('lineBeaten').length, moved, toPost };
      psy.command({ type: 'scatterAll' });
      psy.command({ type: 'teleport', x: -30, y: -8 });
      let homeBy = null;
      for (let i = 0; i < 6 * sps; i++) {
        s = psy.advance(1);
        const line = s.defenders.filter((d) => d.line === 0);
        if (line.every((d) => !d.beaten && homeDist(d) < 1)) {
          homeBy = i / sps;
          break;
        }
      }
      out.home = { by: homeBy, dist: s.defenders.filter((d) => d.line === 0).map(homeDist) };

      // --- No pick or mutations; pickups appear (a minute of play) ---
      psy.clearEvents();
      psy.command({ type: 'set', timeLeft: 200 });
      psy.advance(60 * sps);
      s = psy.state();
      out.extras = { run: s.run, orbs: evs('orbsAppear').length, picked: evs('picked').length, pickups: evs('pickupSpawn').length };

      // --- The clock ends the match ---
      psy.clearEvents();
      psy.command({ type: 'set', timeLeft: 0.5 / sps });
      s = psy.advance(2);
      const mo = evs('matchOver')[0] ?? null;
      out.clock = { why: mo?.why, over: s.over, buzzer: evs('buzzer').length, view: psy.pitchScreens().view, endedStat: s.stats.matchEnd };
      return out;
    }, [DRIVE, START]);
    expect(g.errors.length === 0, `page error: ${g.errors[0]}`);
    return r;
  } finally {
    await g.page.close();
  }
}

// Health running out: stand near a bumper's home with 1 health; its charge ends the match.
async function health(game) {
  const g = await pitchPage(game);
  try {
    return await g.page.evaluate((START) => {
      const psy = globalThis.__psy;
      eval(START)();
      psy.command({ type: 'set', hp: 1 });
      const b = psy.state().defenders.find((d) => d.type === 'bumper' && d.home);
      psy.command({ type: 'teleport', x: b.home.x - 2, y: b.home.y });
      psy.clearEvents();
      let s = psy.state();
      for (let i = 0; i < 10 * psy.stepsPerSecond && !s.over; i++) s = psy.advance(1);
      const mo = psy.events().find((e) => e.type === 'matchOver');
      return { over: s.over, why: mo?.why, hp: s.hp, view: psy.pitchScreens().view };
    }, START);
  } finally {
    await g.page.close();
  }
}

// A match ended by the clock at a given score: the medal, and the medal chimes.
async function medals(game) {
  const g = await pitchPage(game, 'bouncers', 'empty');
  try {
    return await g.page.evaluate((START) => {
      const psy = globalThis.__psy;
      const target = psy.tuning().teams[0].target;
      const out = [];
      for (const k of [0.99, 1.0, 1.3, 1.6]) {
        psy.ladder.reset();
        psy.restart('pitch', 'bouncers');
        eval(START)();
        psy.clearEvents();
        psy.command({ type: 'set', matchScore: Math.round(k * target * 10) / 10, timeLeft: 0.5 / psy.stepsPerSecond });
        const s = psy.advance(2);
        const ev = psy.events();
        out.push({ k, medal: s.stats.medal, beaten: ev.find((e) => e.type === 'matchOver')?.beaten, chimes: ev.filter((e) => e.type === 'medal').length });
      }
      return out;
    }, START);
  } finally {
    await g.page.close();
  }
}

// A grabber presses a carrier who comes within pressRange of its home, and goes back when the carrier leaves.
async function press(game) {
  const g = await pitchPage(game, 'stickyFingers');
  try {
    return await g.page.evaluate(([DRIVE, START]) => {
      const psy = globalThis.__psy;
      const { pickUpRow } = eval(DRIVE);
      const sps = psy.stepsPerSecond;
      eval(START)();
      psy.command({ type: 'set', hp: 99, maxHp: 99 });
      psy.command({ type: 'teleport', x: -32, y: -8 });
      psy.advance(10);
      pickUpRow(2);
      const gr = psy.state().defenders.find((d) => d.type === 'grabber' && d.home && d.home.y > 0);
      const dist = (d) => Math.hypot(d.x - d.home.x, d.y - d.home.y);
      const range = psy.tuning().rules.pitch.pressRange;
      // It starts at home (empty-handed, it may have gone for a sphere near it: wait for it to settle back).
      let s0 = psy.state();
      for (let i = 0; i < 5 * sps && dist(s0.defenders.find((q) => q.id === gr.id) ?? gr) > 0.5; i++) s0 = psy.advance(1);
      const before = s0.defenders.find((q) => q.id === gr.id);
      if (!before) return { gone: true };
      const startDist = dist(before);
      psy.command({ type: 'teleport', x: gr.home.x - (range - 2), y: gr.home.y });
      let left = null;
      let s;
      for (let i = 0; i < 2 * sps; i++) {
        s = psy.advance(1);
        const d = s.defenders.find((q) => q.id === gr.id);
        if (dist(d) > 1) {
          left = i / sps;
          break;
        }
      }
      psy.command({ type: 'teleport', x: -32, y: -8 });
      let back = null;
      for (let i = 0; i < 6 * sps; i++) {
        s = psy.advance(1);
        const d = s.defenders.find((q) => q.id === gr.id);
        if (d && dist(d) < 1) {
          back = i / sps;
          break;
        }
      }
      const d = s.defenders.find((q) => q.id === gr.id);
      return { startDist, left, back, loot: d?.loot ?? null, carried: s.chain.length };
    }, [DRIVE, START]);
  } finally {
    await g.page.close();
  }
}

// The same scripted match twice.
async function replay(game) {
  const g = await pitchPage(game);
  try {
    return await g.page.evaluate((START) => {
      const psy = globalThis.__psy;
      eval(START)();
      const sticks = [[1, 0], [1, -0.6], [0.4, 1], [1, 0.3], [-1, 0], [1, 0]];
      const path = [];
      sticks.forEach((stick, k) => {
        psy.feed({ stick, jump: k % 2 === 1 });
        for (let i = 0; i < 50; i++) psy.advance(1);
        const s = psy.state();
        path.push([s.player.x, s.player.y, s.match.timeLeft, s.chain.length, ...s.defenders.map((d) => d.x + d.y)].map((v) => Math.round(v * 1e4)));
      });
      return JSON.stringify(path);
    }, START);
  } finally {
    await g.page.close();
  }
}

// The camera: its focus leads toward the goal; the goal is inside the fog from the start line.
async function render(game) {
  const g = await pitchPage(game);
  try {
    return await g.page.evaluate((START) => {
      const psy = globalThis.__psy;
      eval(START)();
      psy.animate(4);
      const s = psy.state();
      const cam = psy.camera();
      const fog = psy.creatures?.fog() ?? null;
      const G = psy.tuning().rules.pitch.goal;
      const toGoal = Math.hypot(G.x - cam.position.x, G.y - cam.position.y, cam.position.z);
      return { focusX: cam.focus.x, playerX: s.player.x, lead: psy.tuning().looks.pitchCam.lead, fog, toGoal, far: cam.far };
    }, START);
  } finally {
    await g.page.close();
  }
}

// The ladder: a win unlocks team 2, a loss keeps team 1, progress survives a reload.
async function ladder(game) {
  const g = await pitchPage(game, 'bouncers', 'empty');
  try {
    const out = await g.page.evaluate((START) => {
      const psy = globalThis.__psy;
      const target = psy.tuning().teams[0].target;
      const finish = (score) => {
        eval(START)();
        psy.command({ type: 'set', matchScore: score, timeLeft: 0.5 / psy.stepsPerSecond });
        psy.advance(2);
      };
      finish(target * 0.5);
      const lost = { next: psy.ladder.nextIndex(), s0: psy.ladder.status(0), s1: psy.ladder.status(1), view: psy.pitchScreens().view, again: psy.pitchScreens().selected };
      // Confirm on the result: try again, back on team 1's card.
      psy.feed({ confirm: true }, 1);
      psy.advance(1);
      psy.feed({});
      psy.advance(1);
      const retry = { team: psy.state().match.team, view: psy.pitchScreens().view };
      finish(target);
      const won = { next: psy.ladder.nextIndex(), s0: psy.ladder.status(0), s1: psy.ladder.status(1), s2: psy.ladder.status(2), medal: psy.ladder.state().teams.bouncers?.medal };
      // Confirm: the next team's card.
      psy.feed({ confirm: true }, 1);
      psy.advance(1);
      psy.feed({});
      psy.advance(1);
      const next = { team: psy.state().match.team, view: psy.pitchScreens().view };
      // Back from the card: the ladder.
      psy.feed({ back: true }, 1);
      psy.advance(1);
      psy.feed({});
      psy.advance(1);
      const lad = { view: psy.pitchScreens().view, rows: psy.pitchScreens().rows };
      return { lost, retry, won, next, lad };
    }, START);
    await g.page.reload();
    await g.page.waitForFunction(() => globalThis.__psy);
    out.reloaded = await g.page.evaluate(() => ({ next: globalThis.__psy.ladder.nextIndex(), s0: globalThis.__psy.ladder.status(0), team: globalThis.__psy.state().match?.team }));
    await g.page.evaluate(() => globalThis.__psy.ladder.reset());
    expect(g.errors.length === 0, `page error: ${g.errors[0]}`);
    return out;
  } finally {
    await g.page.close();
  }
}

// Storage that throws on every call: the game boots, and a win still unlocks team 2 for the session.
async function noStorage(game) {
  const page = await game.browser.newPage({ viewport: { width: 960, height: 600 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.addInitScript(() => {
      const bad = () => { throw new Error('storage off'); };
      Object.defineProperty(globalThis, 'localStorage', { get: bad, configurable: true });
    });
    await page.goto(`${game.url}?check&scene=empty&mode=pitch#trips`);
    await page.waitForFunction(() => globalThis.__psy);
    const r = await page.evaluate((START) => {
      const psy = globalThis.__psy;
      psy.hold();
      const target = psy.tuning().teams[0].target;
      eval(START)();
      psy.command({ type: 'set', matchScore: target, timeLeft: 0.5 / psy.stepsPerSecond });
      psy.advance(2);
      return { next: psy.ladder.nextIndex(), view: psy.pitchScreens().view };
    }, START);
    return { ...r, errors };
  } finally {
    await page.close();
  }
}

export default async function check(game) {
  const r = await sim(game);
  const g = r.geo;
  expect(g.court.halfW * 2 === 72 && g.court.halfD * 2 === 20 && g.court.shape === 'rect', `the pitch is ${g.court.halfW * 2} x ${g.court.halfD * 2} (${g.court.shape}), want 72 x 20 rect`);
  expect(g.start.x === -32 && g.start.y === 0, `the player starts at (${g.start.x}, ${g.start.y}), want (-32, 0)`);
  expect(g.holes.length === 1 && g.holes[0].x === 31 && g.holes[0].y === 0, `holes ${JSON.stringify(g.holes)}, want one at (31, 0)`);
  expect(g.phase === 'intro' && g.card === 'card' && g.run === null, `boot: phase ${g.phase}, screen ${g.card}, run ${JSON.stringify(g.run)}; want the intro, the card, no run`);
  expect(r.intro.x === -32 && r.intro.timeLeft === 150 && r.intro.phase === 'intro', `the card held the world: x ${r.intro.x}, clock ${r.intro.timeLeft}, ${r.intro.phase}`);
  expect(r.homes0.length === 2 && r.homes0.every((d) => d < 1) && r.goalDefs === 1, `trip 1: line defenders ${r.homes0.map((d) => d.toFixed(2))} from home, ${r.goalDefs} at the goal; want 2 within 1 and 1`);
  expect(r.started.phase === 'play' && r.started.card === null && r.started.ev === 1 && r.started.jumps === 0,
    `confirm: phase ${r.started.phase}, screen ${r.started.card}, ${r.started.ev} matchStart, ${r.started.jumps} jumps; want play, none, 1, 0`);
  expect(r.back.carried === 2 && r.back.trip === 1 && r.back.phase === 'play' && r.back.x < -28, `running back left carrying ${r.back.carried}: trip ${r.back.trip}, ${r.back.phase} at x ${r.back.x.toFixed(1)}`);
  const d = r.dunk;
  expect(d.carried === 6 && d.dunks === 1 && d.tripEnd?.value === 10.5 && d.tripEnd.dunk && d.score === 10.5 && d.phase === 'reset',
    `a dunk of ${d.carried}: ${d.dunks} dunks, trip value ${d.tripEnd?.value}, score ${d.score}, ${d.phase}; want 10.5 and a reset`);
  const n = r.next;
  expect(n.phase === 'play' && n.trip === 2 && n.x === -32 && n.y === 0 && n.tripStart === 1 && n.waited >= 1.2 && n.waited < 1.6,
    `after ${n.waited} s: ${n.phase}, trip ${n.trip}, player at (${n.x}, ${n.y}), ${n.tripStart} tripStart; want trip 2 at the start after the 1.2 s pause (plus hit-stop)`);
  expect(n.all === 24, `trip 2 has ${n.all} spheres (${n.blocks} on the ground), want 24`);
  expect(n.homes.length === 2 && n.homes.every((q) => q < 1) && n.popIn === 3, `trip 2's line defenders ${n.homes.map((q) => q.toFixed(2))} from home, ${n.popIn} popped in`);
  expect(r.beaten.at !== null && r.beaten.lineBeaten === 1, `a carrier 4 past the line: beaten after ${r.beaten.at} s (want within 1.5), ${r.beaten.lineBeaten} "Through!"`);
  expect(r.beaten.moved.every((dx) => dx > 3), `the beaten line moved ${r.beaten.moved.map((q) => q.toFixed(1))} toward the goal in 1.5 s, want over 3 each`);
  expect(r.home.by !== null, `empty-handed, the line went home? ${r.home.dist.map((q) => q.toFixed(2))} from home after 6 s`);
  expect(r.extras.run === null && r.extras.orbs === 0 && r.extras.picked === 0, `no pick: run ${JSON.stringify(r.extras.run)}, ${r.extras.orbs} orb sets, ${r.extras.picked} picks`);
  expect(r.extras.pickups > 0, `a minute of play dropped ${r.extras.pickups} pickups, want some`);
  expect(r.clock.why === 'clock' && r.clock.over && r.clock.buzzer === 1 && r.clock.view === 'over' && r.clock.endedStat === 'clock',
    `the clock ran out: why ${r.clock.why}, over ${r.clock.over}, ${r.clock.buzzer} buzzer, screen ${r.clock.view}`);

  const h = await health(game);
  expect(h.over && h.why === 'health' && h.hp <= 0 && h.view === 'over', `health ran out: over ${h.over}, why ${h.why}, hp ${h.hp}, screen ${h.view}`);

  const m = await medals(game);
  const want = [null, 'bronze', 'silver', 'gold'];
  m.forEach((q, i) => expect(q.medal === want[i] && q.beaten === (i > 0) && q.chimes === i, `${q.k} x target: medal ${q.medal}, beaten ${q.beaten}, ${q.chimes} chimes; want ${want[i]}`));

  const p = await press(game);
  expect(!p.gone && p.startDist <= 0.5, `the grabber wasn't settled at home before the press (${JSON.stringify(p)})`);
  expect(p.left !== null, 'a grabber never left its home to press a carrier within range');
  expect(p.back !== null && p.loot === null, `the grabber didn't go home after (back ${p.back}, holding ${p.loot})`);

  const a = await replay(game);
  const b = await replay(game);
  expect(a === b, 'the same seed and inputs gave two different matches');

  const v = await render(game);
  expect(Math.abs(v.focusX - (v.playerX + v.lead)) < 0.5, `camera focus x ${v.focusX.toFixed(2)}, player ${v.playerX.toFixed(2)} + lead ${v.lead}`);
  expect(v.fog && v.fog.near > v.toGoal && v.far > v.toGoal, `the goal ${v.toGoal.toFixed(1)} from the camera; fog starts at ${v.fog?.near?.toFixed(1)}, far plane ${v.far}`);

  const L = await ladder(game);
  expect(L.lost.next === 0 && L.lost.s0 === 'next' && L.lost.s1 === 'locked' && L.lost.view === 'over' && L.lost.again === 'again', `a loss: ${JSON.stringify(L.lost)}`);
  expect(L.retry.team === 'bouncers' && L.retry.view === 'card', `retry: ${JSON.stringify(L.retry)}`);
  expect(L.won.next === 1 && L.won.s0 === 'beaten' && L.won.s1 === 'next' && L.won.s2 === 'locked' && L.won.medal === 'bronze', `a win: ${JSON.stringify(L.won)}`);
  expect(L.next.team === 'rimRats' && L.next.view === 'card', `next team: ${JSON.stringify(L.next)}`);
  expect(L.lad.view === 'ladder' && L.lad.rows.length === 5, `back: ${JSON.stringify(L.lad)}`);
  expect(L.reloaded.next === 1 && L.reloaded.s0 === 'beaten', `after a reload: ${JSON.stringify(L.reloaded)}`);
  const ns = await noStorage(game);
  expect(ns.errors.length === 0 && ns.next === 1 && ns.view === 'over', `storage off: ${JSON.stringify(ns)}`);

  return `dunk 6 = 10.5; line beaten in ${r.beaten.at.toFixed(2)} s, home in ${r.home.by.toFixed(2)} s; grabber out ${p.left.toFixed(2)} s, back ${p.back.toFixed(2)} s; ` +
    `${r.extras.pickups} pickups a minute; boot of the reload kept team 2`;
}

runIfMain(import.meta.url, check);

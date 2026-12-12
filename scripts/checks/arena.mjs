// The arena (WO24): one big round court, creatures joining over time, points by style.
// - The court's radius is rules.arena.courtRadius (20).
// - The roster: no creature arrives before its `at`; a creature switched off never arrives; each kind's first arrival
//   says newCreature once.
// - The base count: base.start at first, one more every base.every seconds, up to base.max (bumpers only, health
//   held high, nothing carried, so heat adds none).
// - Points: n x (1 + stylePer x style value) x streak (a walk-in and a dunk, the dunk inside the streak window).
// - Health 0 ends the run, and the result is saved (psy.arena).
// - The same seed and inputs give the same run.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

export default async function arena(game) {
  const { page, errors } = await openGame(game, { mode: 'arena', scene: 'empty' });
  try {
    const r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { walkTo, pickUpRow, evs, jumper, jumpHold } = eval(DRIVE);
      const sps = psy.stepsPerSecond;
      const rules = psy.tuning().rules;
      const A = rules.arena;
      const out = { A, sps };
      out.inside = [psy.insideBy(A.courtRadius - 0.5, 0), psy.insideBy(A.courtRadius + 0.5, 0)];

      // Points. A walk-in of 4, then a dunk of 3 inside the streak window.
      psy.restart('arena');
      const load = (n, x, y) => {
        psy.command({ type: 'teleport', x: -8, y: 8 });
        psy.advance(10);
        const got = pickUpRow(n).chain.length;
        psy.command({ type: 'teleport', x, y });
        psy.advance(10);
        return got;
      };
      const until = (stepFeed) => {
        let s = psy.state();
        let hit = -1;
        for (let i = 0; i < 500; i++) {
          if (hit < 0) psy.feed(stepFeed(i, s));
          s = psy.advance(1);
          if (hit < 0 && (evs('bank').length || evs('dunk').length)) {
            hit = i;
            psy.feed({});
          }
          if (hit >= 0 && evs('style').length) break;
        }
        psy.feed({});
        const bank = evs('bank')[0] ?? evs('dunk')[0] ?? null;
        const style = evs('style')[0] ?? null;
        return { kind: bank?.type ?? null, n: bank?.n ?? 0, streak: bank?.streak ?? null, style };
      };
      psy.clearEvents();
      const n1 = load(4, 0, 5);
      psy.clearEvents();
      const score0 = psy.state().score;
      out.walk = { got: n1, ...until(() => ({ stick: [0, -1] })) };
      out.walk.scored = psy.state().score - score0;
      const n2 = load(3, 0, 8);
      psy.clearEvents();
      const score1 = psy.state().score;
      const lead = (jumpHold() / sps) * psy.tuning().feel.playerSpeed;
      const jump = jumper();
      out.dunk = { got: n2, ...until((i, s) => ({ stick: [0, -1], jump: jump(Math.hypot(s.player.x, s.player.y) < rules.bankRadius + 2.6 + lead) })) };
      out.dunk.scored = psy.state().score - score1;

      // Health 0 ends the run; the result is saved.
      psy.restart('arena');
      localStorage.removeItem('psy.arena');
      psy.command({ type: 'set', hp: 1, arenaT: 42 });
      psy.advance(2);
      psy.command({ type: 'hurt' });
      let s = psy.advance(5);
      out.ended = { over: s.over, runOver: evs('runOver').length };
      try { out.saved = JSON.parse(localStorage.getItem('psy.arena')); } catch { out.saved = null; }
      return out;
    }, DRIVE);

    // (WO25) Touch hurts; grabbers scavenge; a swarm is one hit; bumpers hunt. No arrivals: each case adds its own.
    const t = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { pickUpRow, evs } = eval(DRIVE);
      const sps = psy.stepsPerSecond;
      const rules = psy.tuning().rules;
      const out = { safe: rules.hitSafe, scatter: rules.hitScatter };
      psy.setTuning('rules', 'arena.base.start', 0);
      psy.setTuning('rules', 'arena.base.max', 0);
      psy.setTuning('rules', 'blocksPerDefender', 1000);
      const fresh = (carry = 0) => {
        psy.feed({});
        psy.restart('arena');
        psy.command({ type: 'set', hp: 5 });
        psy.command({ type: 'teleport', x: -10, y: -6 });
        psy.advance(10);
        if (carry) pickUpRow(carry);
        psy.command({ type: 'teleport', x: -8, y: 8 });
        psy.advance(10);
        psy.clearEvents();
        return psy.state();
      };
      // Add kind 2.5 to the player's right and walk into it for up to 2 s (stopping at the first hit), then keep
      // pressing into it for hitSafe minus a little: the hits and the health lost over both.
      // wait: seconds to stand still first (a shielder turning its shield to face you).
      const touch = (kind, carry = 0, wait = 0) => {
        let s = fresh(carry);
        const hp0 = s.hp;
        const carried0 = s.chain.length;
        psy.command({ type: 'addDefender', kind, at: [s.player.x + (wait ? 4 : 2.5), s.player.y] });
        s = psy.advance(1 + Math.round(wait * sps));
        const spawned = s.defenders.filter((q) => q.type === kind || (kind === 'swarm' && q.type === 'mite')).map((q) => [q.x.toFixed(1), q.y.toFixed(1)].join(':'));
        let first = -1;
        for (let i = 0; i < 2 * sps && first < 0; i++) {
          const d = s.defenders.find((q) => q.type === kind || (kind === 'swarm' && q.type === 'mite'));
          const dx = d ? d.x - s.player.x : 1;
          const dy = d ? d.y - s.player.y : 0;
          const m = Math.hypot(dx, dy) || 1;
          psy.feed({ stick: [dx / m, dy / m] });
          s = psy.advance(1);
          if (evs('hit').length) first = i;
        }
        const hpFirst = s.hp;
        for (let i = 0; i < Math.floor((rules.hitSafe - 0.1) * sps); i++) {
          const d = s.defenders.find((q) => q.type === kind || (kind === 'swarm' && q.type === 'mite'));
          if (d) {
            const dx = d.x - s.player.x;
            const dy = d.y - s.player.y;
            const m = Math.hypot(dx, dy) || 1;
            psy.feed({ stick: [dx / m, dy / m] });
          }
          s = psy.advance(1);
        }
        psy.feed({});
        return {
          hits: evs('hit').length, touchHits: evs('hit').filter((e) => !e.charge).length, lost: hp0 - hpFirst, lostAfterSafe: hpFirst - s.hp, carried: [carried0, s.chain.length],
          steals: evs('steal').length, shove: evs('shove').length, mitePop: evs('mitePop').length, flees: evs('swarmFlees').length,
          state: s, spawned, at: [s.player.x.toFixed(1), s.player.y.toFixed(1)].join(':'),
        };
      };
      for (const kind of ['bumper', 'splitter', 'shielder', 'swarm']) {
        const r = touch(kind, 0, kind === 'shielder' ? 2 : 0);
        delete r.state;
        out[kind] = r;
      }
      // A grabber's touch: no health, no steal.
      { const r = touch('grabber', 3); delete r.state; out.grabber = r; }

      // A hit scatters 4; a grabber then takes a scattered sphere.
      {
        let s = fresh(6);
        const c0 = s.chain.length;
        psy.command({ type: 'hurt' });
        s = psy.advance(2);
        out.scatterHit = { before: c0, after: s.chain.length };
        psy.command({ type: 'addDefender', kind: 'grabber', at: [s.player.x - 6, s.player.y - 3] });
        psy.clearEvents();
        for (let i = 0; i < 8 * sps && !evs('grab').length; i++) psy.advance(1);
        out.scatterHit.grabs = evs('grab').length;
        out.scatterHit.steals = evs('steal').length;
      }

      // A mite's touch: it pops, and the rest of its swarm leaves by an exit.
      {
        const r = touch('swarm');
        let s = r.state;
        const left = s.defenders.filter((d) => d.type === 'mite');
        out.swarmFlee = { popped: r.mitePop, flees: r.flees, leaving: left.filter((d) => d.leaving).length, of: left.length };
        psy.clearEvents();
        for (let i = 0; i < 20 * sps && s.defenders.some((d) => d.type === 'mite'); i++) s = psy.advance(1);
        out.swarmFlee.remaining = s.defenders.filter((d) => d.type === 'mite').length;
        out.swarmFlee.leaves = evs('leave').length;
        out.swarmFlee.hitsWhileFleeing = evs('hit').length;
      }

      // Bumpers hunt: one 7 away from a still player winds up, with no post.
      const bumper7 = () => {
        let s = fresh(0);
        psy.command({ type: 'addDefender', kind: 'bumper', at: [s.player.x + 7, s.player.y] });
        psy.clearEvents();
        let posted = false;
        for (let i = 0; i < 3 * sps && !evs('windup').length; i++) {
          s = psy.advance(1);
          posted = posted || s.defenders.some((d) => d.type === 'bumper' && d.post);
        }
        return { windups: evs('windup').length, posted };
      };
      out.hunt = bumper7();

      // The three switches off: WO24's arena.
      psy.setTuning('rules', 'arena.touchHurts', false);
      psy.setTuning('rules', 'arena.grabberSteals', true);
      psy.setTuning('rules', 'arena.bumpersHunt', false);
      { const r = touch('bumper'); delete r.state; out.offBumper = r; }
      { const r = touch('grabber', 3); delete r.state; out.offGrabber = r; }
      out.offHunt = bumper7();
      psy.setTuning('rules', 'arena.touchHurts', true);
      psy.setTuning('rules', 'arena.grabberSteals', false);
      psy.setTuning('rules', 'arena.bumpersHunt', true);
      return out;
    }, DRIVE);

    // The roster and the count need arrivals: the default scene.
    const { page: page2, errors: errors2 } = await openGame(game, { mode: 'arena', scene: 'default' });
    let q;
    try {
      q = await page2.evaluate(() => {
        const psy = globalThis.__psy;
        const sps = psy.stepsPerSecond;
        const rules = psy.tuning().rules;
        const A = rules.arena;
        const out = {};
        // A swarm's mites each enter as 'mite'.
        // (WO25) Splitlings are born from a split, not the roster: not arrivals.
        const kinds = () => psy.events().filter((e) => e.type === 'enter' && e.kind !== 'splitling').map((e) => (e.kind === 'mite' ? 'swarm' : e.kind));
        // Early on (t 0..20 s): only what has joined by then.
        psy.restart('arena');
        psy.command({ type: 'set', hp: 999, maxHp: 999 });
        psy.clearEvents();
        psy.advance(20 * sps);
        out.early = { kinds: [...new Set(kinds())], met: psy.state().arena.met, news: psy.events().filter((e) => e.type === 'newCreature').map((e) => e.kind) };
        // Late (t 200..230 s), with the spitter switched off.
        const spit = A.roster.findIndex((e) => e.type === 'spitter');
        psy.setTuning('rules', `arena.roster.${spit}.on`, false);
        psy.restart('arena');
        psy.command({ type: 'set', hp: 999, maxHp: 999, arenaT: 200 });
        psy.clearEvents();
        psy.advance(30 * sps);
        const news = psy.events().filter((e) => e.type === 'newCreature').map((e) => e.kind);
        out.late = { kinds: [...new Set(kinds())], news, met: psy.state().arena.met };
        psy.setTuning('rules', `arena.roster.${spit}.on`, true);

        // The base count: bumpers only.
        A.roster.forEach((e, i) => psy.setTuning('rules', `arena.roster.${i}.on`, e.type === 'bumper'));
        psy.restart('arena');
        psy.command({ type: 'set', hp: 999, maxHp: 999 });
        const counts = [];
        const stages = [0, 25, 50, 75, 100, 125, 150, 175, 200, 225, 250, 300];
        for (const t of stages) {
          psy.command({ type: 'set', arenaT: t + 0.01 });
          const s = psy.advance(Math.round(4 * sps));
          counts.push([t, s.defenders.filter((d) => d.type === 'bumper').length, s.defenders.length]);
        }
        out.counts = counts;
        A.roster.forEach((e, i) => psy.setTuning('rules', `arena.roster.${i}.on`, true));

        // Same seed, same inputs, same run (arrivals, a walk about).
        const run = () => {
          psy.restart('arena');
          psy.command({ type: 'set', hp: 999, maxHp: 999, arenaT: 170 });
          const path = [];
          for (let i = 0; i < 600; i++) {
            const a = i * 0.02;
            psy.feed({ stick: [Math.cos(a), Math.sin(a)] });
            const st = psy.advance(1);
            if (i % 20 === 0) path.push([st.player.x, st.player.y, st.score, ...st.defenders.map((d) => [d.id, d.type, d.x, d.y].join(':'))].join(','));
          }
          psy.feed({});
          return path;
        };
        out.same = JSON.stringify(run()) === JSON.stringify(run());
        return out;
      });
    } finally {
      await page2.close();
    }

    expect(errors.length === 0, `page error: ${errors[0]}`);
    expect(errors2.length === 0, `page error: ${errors2[0]}`);
    const { A } = r;
    const at = Object.fromEntries(A.roster.map((e) => [e.type, e.at]));
    expect(r.inside[0] > 0 && r.inside[1] < 0, `the court's edge is not at radius ${A.courtRadius}: insideBy ${r.inside.map((v) => v.toFixed(2)).join(', ')}`);

    // The roster.
    const early = q.early.kinds.filter((k) => at[k] > 20);
    expect(early.length === 0, `in the first 20 s ${early.join(', ')} arrived before joining`);
    expect(q.early.kinds.length > 0, 'nothing arrived in the first 20 s');
    expect(q.late.kinds.every((k) => at[k] <= 230), `a creature arrived before its time late on: ${q.late.kinds.join(', ')}`);
    expect(!q.late.kinds.includes('spitter'), 'a switched-off spitter arrived');
    expect(new Set(q.late.news).size === q.late.news.length && q.late.news.every((k) => q.late.kinds.includes(k)), `newCreature said ${q.late.news.join(', ')} for arrivals ${q.late.kinds.join(', ')}`);
    expect(q.late.kinds.length >= 4, `late on only ${q.late.kinds.join(', ')} arrived`);

    // The base count.
    for (const [t, bumpers, all] of q.counts) {
      const want = Math.min(A.base.max, A.base.start + Math.floor(t / A.base.every));
      expect(bumpers === want && all === want, `at ${t} s: ${bumpers} bumpers (${all} defenders), want ${want}`);
    }

    // Points.
    const pts = (m) => Math.round(m.n * (1 + A.stylePer * m.style.value) * m.streak);
    expect(r.walk.kind === 'bank' && r.walk.n === 4 && r.walk.style?.move === 'walkIn', `the walk-in: ${r.walk.kind} of ${r.walk.n}, style ${r.walk.style?.move}`);
    expect(r.walk.scored === pts(r.walk) && r.walk.scored === 4, `a walk-in of 4 scored ${r.walk.scored}, want ${pts(r.walk)}`);
    expect(r.dunk.kind === 'dunk' && r.dunk.n === 3, `the dunk: ${r.dunk.kind} of ${r.dunk.n}`);
    expect(r.dunk.streak === 2, `the dunk's streak was ${r.dunk.streak}, want 2`);
    expect(r.dunk.scored === pts(r.dunk), `a ${r.dunk.style?.move} of 3 at streak 2 scored ${r.dunk.scored}, want ${pts(r.dunk)}`);

    // The end.
    expect(r.ended.over && r.ended.runOver === 1, `health 0: over ${r.ended.over}, ${r.ended.runOver} runOver events`);
    expect(r.saved && r.saved.runs >= 1 && r.saved.bestTime >= 42, `the arena's result wasn't saved (time survived from 42 s): ${JSON.stringify(r.saved)}`);
    expect(q.same, 'the same seed and inputs gave different arena runs');

    // (WO25) Touches.
    for (const kind of ['bumper', 'splitter', 'shielder', 'swarm']) {
      const k = t[kind];
      expect(k.hits === 1 && k.lost === 1 && k.lostAfterSafe === 0,
        `touching a ${kind}: ${k.hits} hits, ${k.lost} health lost, then ${k.lostAfterSafe} more inside hitSafe; want 1, 1, 0 (spawned ${k.spawned.join(' ')}, player ended at ${k.at})`);
    }
    expect(t.shielder.shove === 1, `the shielder's front: ${t.shielder.shove} shoves`);
    expect(t.grabber.hits === 0 && t.grabber.lost === 0 && t.grabber.steals === 0 && t.grabber.carried[1] === t.grabber.carried[0],
      `a grabber's touch: ${t.grabber.hits} hits, ${t.grabber.steals} steals, carried ${t.grabber.carried.join(' -> ')}`);
    expect(t.scatterHit.before - t.scatterHit.after === t.scatter, `a hit carrying ${t.scatterHit.before}: ${t.scatterHit.after} left, want ${t.scatter} scattered`);
    expect(t.scatterHit.grabs >= 1, `a grabber took no scattered sphere in 8 s (${t.scatterHit.grabs} grabs)`);
    expect(t.swarmFlee.popped === 1 && t.swarmFlee.flees === 1 && t.swarmFlee.leaving === t.swarmFlee.of && t.swarmFlee.of > 0,
      `a mite's touch: ${t.swarmFlee.popped} pops, ${t.swarmFlee.flees} swarmFlees, ${t.swarmFlee.leaving} of ${t.swarmFlee.of} mites leaving`);
    expect(t.swarmFlee.remaining === 0 && t.swarmFlee.hitsWhileFleeing === 0,
      `the fleeing swarm: ${t.swarmFlee.remaining} mites still on court after 20 s, ${t.swarmFlee.hitsWhileFleeing} hits on the way`);
    expect(t.hunt.windups >= 1 && !t.hunt.posted, `a bumper 7 away: ${t.hunt.windups} wind-ups, posted ${t.hunt.posted}; want a wind-up and no post`);
    // (Its charge still hurts, as in WO24: only a touch that isn't a charge must cost nothing.)
    expect(t.offBumper.touchHits === 0, `switches off: ${t.offBumper.touchHits} hits from touching a bumper (not its charge), want 0`);
    expect(t.offGrabber.steals >= 1, `switches off: a grabber's touch stole ${t.offGrabber.steals}, want a steal`);
    expect(t.offHunt.posted, 'switches off: the bumper took no post');
    return `radius ${A.courtRadius}; first 20 s: ${q.early.kinds.join(', ')}; late (spitter off): ${q.late.kinds.join(', ')}; ` +
      `counts ${q.counts.map(([t, n]) => `${t}s:${n}`).join(' ')}; walk-in 4 -> ${r.walk.scored}, ${r.dunk.style.move} 3 at x2 -> ${r.dunk.scored}; ` +
      `saved ${JSON.stringify(r.saved)}; same run twice`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, arena);

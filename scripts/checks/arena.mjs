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
        const kinds = () => psy.events().filter((e) => e.type === 'enter').map((e) => (e.kind === 'mite' ? 'swarm' : e.kind));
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
    expect(q.late.kinds.every((k) => at[k] <= 230), 'a creature arrived before its time late on');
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
    return `radius ${A.courtRadius}; first 20 s: ${q.early.kinds.join(', ')}; late (spitter off): ${q.late.kinds.join(', ')}; ` +
      `counts ${q.counts.map(([t, n]) => `${t}s:${n}`).join(' ')}; walk-in 4 -> ${r.walk.scored}, ${r.dunk.style.move} 3 at x2 -> ${r.dunk.scored}; ` +
      `saved ${JSON.stringify(r.saved)}; same run twice`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, arena);

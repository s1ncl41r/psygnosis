// The giant (WO14): his mood, his acts and their tells, and where his eyes sit on screen.
// - Mood: each of three dunks lowers his temper (and resets his boredom); 15 s with no bank raises it and sets bored.
// - Forced delighted: a giantScheme, then a giantAct gift; the blocks appear at least 1.5 s after the act starts,
//   within 6 units of the player.
// - Forced furious, in the run: the slam lands at least 1.2 s after its act starts; a player inside slamRadius
//   loses slamDamage health, a player outside is unhurt; temper falls after.
// - Meddle (bored): one more defender, dropped after its tell.
// - The same seed and inputs twice give the same acts at the same ticks.
// - Render: his eye shader patches all applied; at his camera (looks.camGiant, 35°) his eyes project inside the top half of the
//   screen with the player anywhere on the court.
// Empty court (he doesn't act on his own there until setGiant turns auto on).
// (WO15) He is shelved: the page opens with #giant, as a player would, which unshelves him and sets his camera
// (looks.camGiant) at boot, so he is built and drawn.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

export default async function giant(game) {
  const { page, errors } = await openGame(game, { mode: 'run', hash: 'giant' });
  try {
    const r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { pickUpRow, evs, jumper, jumpHold } = eval(DRIVE);
      const sps = psy.stepsPerSecond;
      const rules = psy.tuning().rules;
      const G = rules.giant;
      const temper = () => psy.state().giant.temper;

      // --- Mood: three dunks, each from below the hole with 2 blocks ---
      psy.restart('run');
      psy.command({ type: 'setGiant', temper: 0 });
      psy.advance(1);
      const dunks = [];
      for (let k = 0; k < 3; k++) {
        psy.command({ type: 'teleport', x: -4, y: 8 });
        psy.advance(20);
        pickUpRow(2);
        psy.command({ type: 'teleport', x: 0, y: 8 });
        psy.advance(20);
        psy.clearEvents();
        let s = psy.state();
        let jumped = false;
        let before = s.giant.temper;
        let after = null;
        // (WO23) A full jump on the jump button, pressed that much further out for its tap window.
        const jump = jumper();
        const lead = (jumpHold() / sps) * psy.tuning().feel.playerSpeed;
        for (let i = 0; i < 300 && after === null; i++) {
          if (!jumped && Math.hypot(s.player.x, s.player.y) < rules.bankRadius + 2.6 + lead) jumped = true;
          psy.feed({ stick: [0, -1], jump: jump(jumped) });
          before = s.giant.temper;
          s = psy.advance(1);
          if (evs('dunk').length) after = s.giant.temper;
        }
        // The style move is claimed a little after its dunk (a slam press could still make it a slam-dunk):
        // the lowest temper until then.
        psy.feed({});
        let low = after ?? Infinity;
        const dull = s.giant.dull;
        for (let i = 0; i < sps && !evs('style').length; i++) s = psy.advance(1);
        low = Math.min(low, s.giant.temper);
        dunks.push({ before, after: low, dunked: evs('dunk').length, dull, react: evs('giantReact').map((e) => e.react) });
        psy.advance(30);
      }

      // --- 15 s with no bank ---
      psy.restart('run');
      psy.command({ type: 'setGiant', temper: 0, dull: 0 });
      psy.advance(1);
      const t0 = temper();
      const quiet = psy.advance(15 * sps).giant;

      // --- One forced act from a mood, on a fresh sandbox (no round clock): its scheme, act and result ticks ---
      const actFrom = (mood) => {
        psy.restart('sandbox');
        psy.command({ type: 'teleport', x: 2, y: 3 });
        psy.advance(30);
        psy.command({ type: 'setGiant', ...mood, cooldown: 0, auto: true });
        psy.clearEvents();
        const s0 = psy.state();
        let s = s0;
        for (let i = 0; i < 6 * sps && !evs('giantGift').length && !evs('giantDrop').length; i++) s = psy.advance(1);
        s = psy.advance(sps);
        return {
          scheme: evs('giantScheme')[0] ?? null,
          act: evs('giantAct')[0] ?? null,
          gift: evs('giantGift')[0] ?? null,
          drop: evs('giantDrop')[0] ?? null,
          blocks: [s0.blocks.length, s.blocks.length],
          defenders: [s0.defenders.length, s.defenders.length],
          player: [s.player.x, s.player.y],
          newBlocks: s.blocks.filter((b) => !s0.blocks.some((q) => q.id === b.id)).map((b) => [b.x, b.y]),
          temper: s.giant.temper,
          stats: { gifts: s.stats.giantGifts, meddles: s.stats.giantMeddles },
        };
      };
      const gift = actFrom({ temper: -0.9 });
      const meddle = actFrom({ temper: 0, dull: G.dullAfter + 5 });
      const giftAgain = actFrom({ temper: -0.9 });
      const meddleAgain = actFrom({ temper: 0, dull: G.dullAfter + 5 });

      // --- The slam, in the run: furious, past firstActAfter ---
      psy.restart('run');
      psy.command({ type: 'teleport', x: 3, y: 4 });
      psy.advance(Math.ceil(G.firstActAfter * sps) + 5);
      psy.command({ type: 'setGiant', temper: 0.95, cooldown: 0, auto: true });
      psy.clearEvents();
      let s = psy.state();
      const hp0 = s.hp;
      let prevTemper = s.giant.temper;
      for (let i = 0; i < 6 * sps && !evs('giantSlam').length; i++) {
        prevTemper = s.giant.temper;
        s = psy.advance(1);
      }
      // Temper the step before the fist landed, and the step it did.
      const slamIn = { act: evs('giantAct')[0] ?? null, slam: evs('giantSlam')[0] ?? null, hp: [hp0, s.hp], temperBefore: prevTemper, temperAfter: s.giant.temper, hits: evs('hit').map((e) => e.by) };
      // A second, forced, with the player stepping out of the ring once the aim locks.
      psy.advance(3 * sps);
      psy.command({ type: 'setGiant', auto: false });
      psy.command({ type: 'giantAct', kind: 'slam' });
      psy.clearEvents();
      s = psy.state();
      const hp1 = s.hp;
      let moved = false;
      for (let i = 0; i < 6 * sps && !evs('giantSlam').length; i++) {
        s = psy.advance(1);
        const a = s.giant.act;
        if (!moved && a && a.phase === 'act' && a.t >= G.slamAt - G.slamLockBefore + 2 / sps) {
          psy.command({ type: 'teleport', x: a.x + G.slamRadius + 3, y: a.y });
          moved = true;
        }
      }
      const slamOut = { slam: evs('giantSlam')[0] ?? null, hp: [hp1, s.hp], moved, dist: s.giant.act ? Math.hypot(s.player.x - s.giant.act.x, s.player.y - s.giant.act.y) : null };

      // --- Render: patches, and the eyes on screen with the player all over the court ---
      psy.restart('sandbox');
      const R = rules.courtRadius - 1;
      const spots = [[0, 0], [0, -R], [0, R], [-R, 0], [R, 0], [-R * 0.7, -R * 0.7], [R * 0.7, -R * 0.7], [-R * 0.7, R * 0.7], [R * 0.7, R * 0.7]];
      const screen = spots.map(([x, y]) => {
        psy.command({ type: 'teleport', x, y });
        psy.advance(10);
        return { at: [x, y], ...psy.giant.settle(3) };
      });
      const L = psy.tuning().looks;
      return {
        camera: { tilt: L.camTiltDeg, distance: L.camDistance, giant: L.camGiant },
        sps, G, dunks, t0, quiet, gift, meddle, giftAgain, meddleAgain, slamIn, slamOut, screen,
        patches: psy.giant.patches(), perCompile: psy.giant.patchesPerCompile,
      };
    }, DRIVE);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    const { sps, G } = r;
    expect(G.shelved === false && r.camera.tilt === r.camera.giant.tiltDeg && r.camera.distance === r.camera.giant.distance,
      `#giant did not unshelve him (shelved ${G.shelved}) or set his camera (tilt ${r.camera.tilt}, distance ${r.camera.distance})`);
    const secs = (ticks) => (ticks / sps).toFixed(2);

    // Mood.
    for (const [k, d] of r.dunks.entries()) {
      expect(d.dunked === 1, `dunk ${k + 1} did not happen`);
      expect(d.after < d.before - G.bankDelight / 2, `dunk ${k + 1} moved temper ${d.before.toFixed(3)} -> ${d.after.toFixed(3)}, want lower`);
      expect(d.dull < 0.2, `dunk ${k + 1} left his boredom clock at ${d.dull.toFixed(2)} s, want reset`);
    }
    expect(r.quiet.temper > r.t0 && r.quiet.bored, `15 s with no bank: temper ${r.t0.toFixed(3)} -> ${r.quiet.temper.toFixed(3)}, bored ${r.quiet.bored}; want higher and bored`);

    // Gift.
    const g = r.gift;
    expect(g.scheme?.kind === 'gift' && g.act?.kind === 'gift', `delighted: scheme ${g.scheme?.kind}, act ${g.act?.kind}; want gift`);
    expect(g.scheme.tick < g.act.tick, 'the gift act came before its scheme');
    expect(g.gift, 'no gift landed');
    expect((g.gift.tick - g.act.tick) / sps >= 1.5, `the gift landed ${secs(g.gift.tick - g.act.tick)} s after the act, want at least 1.5`);
    expect(g.blocks[1] - g.blocks[0] === G.giftBlocks, `the gift added ${g.blocks[1] - g.blocks[0]} blocks, want ${G.giftBlocks}`);
    const far = Math.max(...g.newBlocks.map(([x, y]) => Math.hypot(x - g.player[0], y - g.player[1])));
    expect(far <= 6, `a gift block came to rest ${far.toFixed(2)} from the player, want within 6`);

    // Meddle.
    const m = r.meddle;
    expect(m.scheme?.kind === 'meddle' && m.act?.kind === 'meddle' && m.drop, `bored: scheme ${m.scheme?.kind}, act ${m.act?.kind}, drop ${!!m.drop}`);
    expect(m.defenders[1] - m.defenders[0] === 1, `a meddle added ${m.defenders[1] - m.defenders[0]} defenders, want 1`);
    expect(m.scheme.tick < m.act.tick && m.act.tick < m.drop.tick, 'the meddle did not go scheme, act, drop');

    // Slam.
    const a = r.slamIn;
    expect(a.act?.kind === 'slam' && a.slam, `furious: act ${a.act?.kind}, slam ${!!a.slam}`);
    expect((a.slam.tick - a.act.tick) / sps >= 1.2, `the fist landed ${secs(a.slam.tick - a.act.tick)} s after the act, want at least 1.2`);
    expect(a.slam.hit && a.hp[0] - a.hp[1] === G.slamDamage, `inside the ring: hit ${a.slam.hit}, health ${a.hp[0]} -> ${a.hp[1]}, want -${G.slamDamage}`);
    expect(a.hits.includes('giant'), 'the hit was not his');
    expect(a.temperAfter < a.temperBefore, `temper ${a.temperBefore.toFixed(2)} -> ${a.temperAfter.toFixed(2)} after the slam, want lower`);
    const o = r.slamOut;
    expect(o.moved && o.slam, `the second slam: moved ${o.moved}, landed ${!!o.slam}`);
    expect(!o.slam.hit && o.hp[0] === o.hp[1], `outside the ring: hit ${o.slam.hit}, health ${o.hp[0]} -> ${o.hp[1]}, want unhurt`);

    // Replays.
    const ticks = (q) => [q.act?.tick - q.scheme?.tick, (q.gift ?? q.drop)?.tick - q.scheme?.tick, q.act?.x, q.act?.y];
    expect(JSON.stringify(ticks(r.gift)) === JSON.stringify(ticks(r.giftAgain)), 'the same gift twice gave different ticks or spots');
    expect(JSON.stringify(ticks(r.meddle)) === JSON.stringify(ticks(r.meddleAgain)), 'the same meddle twice gave different ticks or spots');
    expect(JSON.stringify(r.gift.newBlocks) === JSON.stringify(r.giftAgain.newBlocks), 'the same gift twice dropped blocks in different places');

    // Render.
    const p = r.patches;
    expect(p.missing.length === 0, `giant shader patches missing: ${p.missing.join(', ')}`);
    expect(p.compiles > 0 && p.applied === p.compiles * r.perCompile, `giant patches: ${p.applied} applied over ${p.compiles} compiles, want ${r.perCompile} each`);
    let lowest = 1;
    for (const s of r.screen) {
      expect(s.shown, `the giant was hidden with the player at (${s.at})`);
      for (const e of s.eyes) {
        lowest = Math.min(lowest, e.y);
        expect(e.y > 0 && e.y < 1 && Math.abs(e.x) < 1, `with the player at (${s.at}) an eye is at screen (${e.x.toFixed(2)}, ${e.y.toFixed(2)}), want in the top half`);
      }
    }
    return `three dunks lowered temper (${r.dunks.map((d) => `${d.before.toFixed(2)}->${d.after.toFixed(2)}`).join(', ')}); 15 s quiet ${r.t0.toFixed(2)}->${r.quiet.temper.toFixed(2)}, bored; ` +
      `gift ${secs(g.gift.tick - g.act.tick)} s after its act, ${G.giftBlocks} blocks within ${far.toFixed(1)}; meddle +1 defender; ` +
      `slam ${secs(a.slam.tick - a.act.tick)} s after its act, -${G.slamDamage} inside, unhurt outside; replays match; ` +
      `${p.applied} patches; eyes no lower than ${(((1 - lowest) / 2) * 100).toFixed(0)}% down the screen`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, giant);

// Downward (WO21): dunk through the floor, go deeper.
// - A slam in the eye with power >= strength breaks the tiles within the break radius, spends the spheres, and the
//   player lands on the next floor; the old floor is removed and the one after built.
// - A slam outside the eye carrying spheres is a bomb: spheres spent, nothing broken, the wave's reach follows n.
// - A slam in the eye under strength is a bomb.
// - A creature knocked off the edge is a knockout; the player off the edge is put back and loses 1.
// - Power follows n and the peak; floor 3's strength is 10.
// - Same seed, same floors.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';

// Runs in the page: helpers to carry n spheres at a spot and slam from a height there.
const HELPERS = `({
  carryAt(psy, n, x, y) {
    psy.command({ type: 'teleport', x, y });
    psy.advance(3);
    psy.command({ type: 'addBlocks', n, at: [x, y, 0.3] });
    for (let i = 0; i < 90 && psy.state().chain.length < n; i++) psy.advance(1);
    return psy.state().chain.length;
  },
  slamFrom(psy, x, y, z) {
    psy.command({ type: 'teleport', x, y, z });
    // (WO23) The slam is the jump button in the air: wait out coyote time first, or the press is a late jump.
    psy.advance(Math.ceil(psy.tuning().feel.coyoteTime * psy.stepsPerSecond) + 2);
    psy.clearEvents();
    psy.feed({ jump: true }, 1);
    psy.advance(1);
    psy.feed({});
    const done = () => psy.events().find((e) => e.type === 'breakthrough' || e.type === 'bomb' || e.type === 'slamLand');
    for (let i = 0; i < 180 && !done(); i++) psy.advance(1);
    psy.advance(1);
    return psy.events().find((e) => e.type === 'breakthrough' || e.type === 'bomb') ?? null;
  },
})`;

export default async function down(game) {
  const { page, errors } = await openGame(game, { mode: 'down', scene: 'empty' });
  try {
    const r = await page.evaluate((HELPERS) => {
      const psy = globalThis.__psy;
      const H = eval(HELPERS);
      const sps = psy.stepsPerSecond;
      const T = psy.tuning().rules;
      const D = T.down;
      const out = { D, R: T.rift };
      let s = psy.state();
      const eye = s.down.floors[0].eye;
      out.start = { floor: s.down.floor, strength: s.down.floors[0].strength, tiles: s.down.floors[0].tiles.length, hp: s.hp };
      // A spot well away from the eye, on the floor.
      const away = [-eye.x * 0.3 - Math.sign(eye.x || 1) * 6, -eye.y * 0.3 - Math.sign(eye.y || 1) * 6];

      // A bomb outside the eye with 2, then with 6: spheres spent, nothing broken, the reach grows with n.
      out.bombs = [2, 6].map((n) => {
        const carried = H.carryAt(psy, n, away[0], away[1]);
        const e = H.slamFrom(psy, away[0], away[1], 3);
        const st = psy.state();
        psy.advance(sps);
        return { n, carried, type: e?.type, reach: e?.reach, chain: st.chain.length, blocks: st.blocks.length, tiles: st.down.floors[0].tiles.length };
      });

      // Under strength in the eye: 1 sphere from a low hop is a bomb.
      H.carryAt(psy, 1, eye.x, eye.y);
      const weak = H.slamFrom(psy, eye.x, eye.y, 1);
      out.weak = { type: weak?.type, inEye: weak?.inEye, power: weak?.power, strength: weak?.strength };
      psy.advance(sps);

      // Knockout: a creature dropped just off the edge.
      psy.command({ type: 'addDefender', kind: 'bumper', at: [D.radius + 2, 0] });
      psy.advance(1);
      psy.clearEvents();
      const score0 = psy.state().score;
      for (let i = 0; i < 3 * sps && !psy.events().some((e) => e.type === 'knockout'); i++) psy.advance(1);
      s = psy.state();
      out.knockout = { events: psy.events().filter((e) => e.type === 'knockout').length, defenders: s.defenders.length, score: s.score - score0, stat: s.stats?.knockouts };

      // The player off the edge: back at the centre, 1 health lost.
      const hp0 = psy.state().hp;
      psy.command({ type: 'teleport', x: D.radius + 3, y: 0, z: 1 });
      let back = false;
      for (let i = 0; i < 4 * sps && !back; i++) {
        s = psy.advance(1);
        back = Math.hypot(s.player.x, s.player.y) < 0.5 && s.hp < hp0;
      }
      out.fell = { back, hp: s.hp, hp0, floor: s.down.floor };
      psy.advance(2 * sps);

      // The breakthrough: 6 from a height of 4 in the eye.
      const n = H.carryAt(psy, 6, eye.x, eye.y);
      const blocksBefore = psy.state().blocks.length;
      const e = H.slamFrom(psy, eye.x, eye.y, 4);
      s = psy.state();
      out.through = {
        n, type: e?.type, power: e?.power, peak: e?.peak, radius: e?.radius, broken: e?.broken?.length, x: e?.x, y: e?.y,
        chain: s.chain.length, blocksSpent: blocksBefore - s.blocks.length, tilesLeft: s.down.floors[0].tiles,
      };
      // The tiles within the radius are gone, the ones beyond it stay.
      const near = s.down.floors[0].tiles.filter(([x, y]) => Math.hypot(x - e.x, y - e.y) <= e.radius).length;
      const far = s.down.floors[0].tiles.length;
      out.through.near = near;
      out.through.far = far;
      // Fall to floor 2.
      for (let i = 0; i < 4 * sps && psy.state().down.floor === 1; i++) psy.advance(1);
      s = psy.advance(sps);
      out.after = {
        floor: s.down.floor, z: s.player.z, grounded: s.player.grounded, floors: s.down.floors.map((F) => ({ k: F.k, z: F.z, tiles: F.tiles.length, strength: F.strength })),
        reached: psy.events().filter((q) => q.type === 'floorReached').length, blocks: s.blocks.length, defenders: s.defenders.length,
      };
      return out;
    }, HELPERS);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    const f = (v) => (v ?? NaN).toFixed(2);
    const { D, R } = r;
    expect(r.start.floor === 1 && r.start.strength === D.strength.first, `start: floor ${r.start.floor}, strength ${r.start.strength}`);
    const reachOf = (n) => Math.min(R.waveMax, R.waveBase + R.wavePer * n);
    for (const b of r.bombs) {
      expect(b.carried === b.n && b.type === 'bomb', `a slam outside the eye carrying ${b.n} (carried ${b.carried}): ${b.type ?? 'nothing'}, want a bomb`);
      expect(b.chain === 0, `the bomb with ${b.n} left ${b.chain} carried`);
      expect(b.tiles === r.start.tiles, `the bomb with ${b.n} broke tiles (${b.tiles} of ${r.start.tiles} left)`);
      expect(Math.abs(b.reach - reachOf(b.n)) < 1e-9, `the bomb with ${b.n} reached ${f(b.reach)}, want ${f(reachOf(b.n))}`);
    }
    expect(r.bombs[1].reach > r.bombs[0].reach, 'a bigger load did not reach further');
    expect(r.weak.type === 'bomb' && r.weak.inEye && r.weak.power < r.weak.strength, `a weak slam in the eye: ${r.weak.type} (in the eye ${r.weak.inEye}, power ${r.weak.power} of ${r.weak.strength}), want a bomb`);
    expect(r.knockout.events === 1 && r.knockout.defenders === 0 && r.knockout.score === D.knockoutScore,
      `a creature off the edge: ${r.knockout.events} knockouts, ${r.knockout.defenders} left, score +${r.knockout.score}`);
    expect(r.fell.back && r.fell.hp === r.fell.hp0 - 1 && r.fell.floor === 1, `the player off the edge: back ${r.fell.back}, health ${r.fell.hp0} -> ${r.fell.hp}, floor ${r.fell.floor}`);
    const t = r.through;
    const power = t.n * (1 + D.heightPer * t.peak);
    expect(t.type === 'breakthrough', `6 from height 4 in the eye: ${t.type ?? 'nothing'}, want a breakthrough`);
    expect(Math.abs(t.power - Math.round(power * 10) / 10) < 1e-9, `power ${t.power}, want ${f(power)} (n ${t.n}, peak ${f(t.peak)})`);
    expect(Math.abs(t.radius - (D.breakBase + D.breakPer * power)) < 1e-6, `break radius ${f(t.radius)}, want ${f(D.breakBase + D.breakPer * power)}`);
    expect(t.broken > 0 && t.near === 0 && t.far === r.start.tiles - t.broken, `tiles: ${t.broken} broken, ${t.near} left inside the radius, ${t.far} left of ${r.start.tiles}`);
    expect(t.chain === 0 && t.blocksSpent === t.n, `spheres after the breakthrough: ${t.chain} carried, ${t.blocksSpent} of ${t.n} spent`);
    const a = r.after;
    expect(a.floor === 2 && a.reached === 1 && a.grounded && Math.abs(a.z) < 0.1, `after the fall: floor ${a.floor}, ${a.reached} floorReached, grounded ${a.grounded} at z ${f(a.z)}`);
    expect(a.floors.length === 2 && a.floors[0].k === 2 && a.floors[0].z === 0 && a.floors[1].k === 3 && a.floors[1].z === -D.gap,
      `floors after the fall: ${JSON.stringify(a.floors)}; want floor 2 at 0 and floor 3 at -${D.gap}`);
    expect(a.floors[1].strength === 10, `floor 3's strength is ${a.floors[1].strength}, want 10`);
    expect(a.blocks >= D.loot.first + D.loot.per && a.defenders === D.creatures.first + D.creatures.per,
      `floor 2 has ${a.blocks} spheres and ${a.defenders} creatures, want ${D.loot.first + D.loot.per} and ${D.creatures.first + D.creatures.per}`);

    // Same seed, same floors: two fresh pages give the same eyes and spheres (this one closed first).
    await page.close();
    const floors = [];
    for (let k = 0; k < 2; k++) {
      const g = await openGame(game, { mode: 'down', scene: 'default', seed: 7 });
      try {
        floors.push(await g.page.evaluate(() => {
          const s = globalThis.__psy.state();
          return JSON.stringify({ eyes: s.down.floors.map((F) => F.eye), blocks: s.blocks.map((b) => [b.x, b.y]), defenders: s.defenders.map((d) => [d.type, d.x, d.y]) });
        }));
      } finally {
        await g.page.close();
      }
    }
    expect(floors[0] === floors[1], 'the same seed gave different floors');

    return `bombs reach ${f(r.bombs[0].reach)} (2) and ${f(r.bombs[1].reach)} (6); weak slam ${r.weak.power} of ${r.weak.strength} is a bomb; ` +
      `breakthrough power ${t.power} (6 from peak ${f(t.peak)}) broke ${t.broken} tiles within ${f(t.radius)}; floor 2 reached, floor 3 strength 10; knockout +${r.knockout.score}; off the edge -1`;
  } finally {
    await page.close().catch(() => {});
  }
}

runIfMain(import.meta.url, down);

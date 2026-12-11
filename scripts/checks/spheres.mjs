// Glass sphere loot (WO16): spheres knocked loose by a hit come out of the player's centre (carried spheres are
// inside the player); a sphere set rolling on flat ground stops within 3 s.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

export default async function spheres(game) {
  const { page, errors } = await openGame(game, { mode: 'sandbox' });
  let r;
  try {
    r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { pickUpRow, restZ } = eval(DRIVE);
      psy.command({ type: 'set', hp: 99, maxHp: 99 });
      const carried = pickUpRow(5).chain.length;
      // A bumper beside the player charges it: on the step of the hit, where are the spheres that came out?
      // (WO18) A posted bumper winds up only when the player is within rift.laneGuard of its lane post, which
      // sits rift.laneAt of the way from the hole to the carrier: stand 4 from the hole so the post is in reach.
      psy.command({ type: 'teleport', x: 0, y: 4 });
      psy.advance(10);
      let s = psy.state();
      psy.command({ type: 'addDefender', kind: 'bumper', at: [s.player.x - 5, s.player.y] });
      psy.clearEvents();
      let out = null;
      for (let i = 0; i < 8 * psy.stepsPerSecond && !out; i++) {
        const prev = s;
        s = psy.advance(1);
        if (psy.events().some((e) => e.type === 'hit')) {
          const c = { x: prev.player.x, y: prev.player.y, z: prev.player.z + prev.player.radius };
          const loose = s.blocks.filter((b) => prev.chain.includes(b.id) && !s.chain.includes(b.id));
          out = { n: loose.length, far: Math.max(...loose.map((b) => Math.hypot(b.x - c.x, b.y - c.y, b.z - c.z))) };
        }
      }
      psy.command({ type: 'clearDefenders' });
      // One sphere on open ground, thrown sideways at 6 u/s: how long until it stops?
      psy.command({ type: 'teleport', x: 0, y: 8 });
      psy.advance(30);
      psy.command({ type: 'addBlocks', at: [-6, -8, restZ() + 0.01] });
      s = psy.advance(30);
      const ball = s.blocks[s.blocks.length - 1];
      psy.command({ type: 'throwBlock', id: ball.id, v: [6, 0, 0] });
      psy.advance(1);
      let last = psy.state().blocks.find((b) => b.id === ball.id);
      let stoppedAt = null;
      for (let i = 0; i < 5 * psy.stepsPerSecond; i++) {
        const b = psy.advance(1).blocks.find((q) => q.id === ball.id);
        const v = Math.hypot(b.x - last.x, b.y - last.y) * psy.stepsPerSecond;
        last = b;
        if (v < 0.05) {
          stoppedAt = (i + 1) / psy.stepsPerSecond;
          break;
        }
      }
      return { carried, out, stoppedAt, radius: psy.tuning().rules.lootRadius };
    }, DRIVE);
    expect(errors.length === 0, `page error: ${errors[0]}`);
  } finally {
    await page.close();
  }
  expect(r.carried === 5, `carrying ${r.carried} spheres, want 5`);
  expect(r.out && r.out.n > 0, 'the bumper never knocked spheres loose');
  // One step of travel from the centre at scatter speeds, plus the sphere's own radius.
  expect(r.out.far < 1, `a sphere came out ${r.out.far.toFixed(2)} from the player's centre, want under 1`);
  expect(r.stoppedAt !== null && r.stoppedAt <= 3, `a thrown sphere was still rolling after ${r.stoppedAt ?? '5+'} s, want 3 at most`);
  return `${r.out.n} spheres came out within ${r.out.far.toFixed(2)} of the player's centre; a sphere thrown at 6 u/s stopped in ${r.stoppedAt.toFixed(2)} s`;
}

runIfMain(import.meta.url, spheres);

// For 8 stick directions, run 4 seconds each from the centre: the player always ends inside the court.
// Then throw a block outward at speed: it stays inside. "Inside" asks the game's court helper.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';

const SECONDS = 4;
const THROW = 30; // units per second, straight at the wall

export default async function court(game) {
  const { page, errors } = await openGame(game);
  try {
    const r = await page.evaluate(({ seconds, speed }) => {
      const psy = globalThis.__psy;
      const runs = [];
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        psy.command({ type: 'teleport', x: 0, y: 0 });
        psy.advance(2);
        psy.feed({ stick: [Math.cos(a), Math.sin(a)] });
        let worst = Infinity;
        let s;
        for (let i = 0; i < seconds * psy.stepsPerSecond; i++) {
          s = psy.advance(1);
          worst = Math.min(worst, psy.insideBy(s.player.x, s.player.y) - s.player.radius);
        }
        psy.feed({});
        runs.push({ deg: k * 45, x: s.player.x, y: s.player.y, end: psy.insideBy(s.player.x, s.player.y) - s.player.radius, worst });
      }

      // A block thrown outward at speed from near the centre, on a diagonal (between two wall pieces' centres).
      psy.command({ type: 'teleport', x: 0, y: 6 });
      psy.advance(2);
      const half = psy.tuning().rules.lootRadius; // (WO16) spheres
      psy.command({ type: 'addBlocks', at: [1, 1, half + 0.3] });
      psy.advance(1);
      const id = psy.state().blocks[0].id;
      psy.command({ type: 'throwBlock', id, v: [speed * Math.SQRT1_2, speed * Math.SQRT1_2, 2] });
      let blockWorst = Infinity;
      let maxDist = 0;
      for (let i = 0; i < 3 * psy.stepsPerSecond; i++) {
        const b = psy.advance(1).blocks.find((q) => q.id === id);
        blockWorst = Math.min(blockWorst, psy.insideBy(b.x, b.y));
        maxDist = Math.max(maxDist, Math.hypot(b.x, b.y));
      }
      // One step's travel at top speed: hitting the wall, the player can overlap it for the impact step.
      const t = psy.tuning();
      const stepTravel = t.feel.playerSpeed / t.feel.simHz;
      return { runs, blockWorst, maxDist, stepTravel, shape: psy.state().court.shape };
    }, { seconds: SECONDS, speed: THROW });

    expect(errors.length === 0, `page error: ${errors[0]}`);
    // (WO12) The physics lets the player overlap the wall for the step it hits it at full speed (on the bigger
    // court that step lands 0.055 in; at radius 14 it happened to land within 0.01). It must never go further
    // than one step's travel, and must end inside.
    for (const run of r.runs) {
      expect(run.worst >= -r.stepTravel, `pushing at ${run.deg} degrees the player went ${(-run.worst).toFixed(3)} past the ${r.shape} edge (allowed: one step, ${r.stepTravel.toFixed(3)})`);
      expect(run.end >= -0.01, `pushing at ${run.deg} degrees the player ended ${(-run.end).toFixed(3)} past the ${r.shape} edge`);
    }
    // A block's centre can get within its half-size of the wall, never past it.
    expect(r.blockWorst > 0, `a block thrown at ${THROW} ended up ${(-r.blockWorst).toFixed(3)} outside the court`);
    const ends = r.runs.map((q) => q.end.toFixed(2)).join(' ');
    const worst = Math.min(...r.runs.map((q) => q.worst)).toFixed(3);
    return `${r.shape}: 8 directions all inside (gap to the edge at the end: ${ends}; deepest impact overlap ${worst}); thrown block came within ${r.blockWorst.toFixed(3)} of the edge`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, court);

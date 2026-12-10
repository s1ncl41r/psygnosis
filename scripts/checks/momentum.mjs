// Momentum movement (WO10), a test mode beside the default grip movement.
// - Grip (the default): a full-stick reversal at top speed crosses zero speed within 0.1 s, and never plants.
// - Momentum: the same reversal plants exactly once, crosses zero in 0.15 to 0.35 s, and skids 0.7 to 1.6
//   units before turning; a 90 degree stick turn at top speed takes at least 0.25 s to bring the direction
//   of travel within 10 degrees of the stick; carrying 10 blocks makes that turn take longer than carrying
//   none (feel.momentum.weightSlows); the same inputs twice give the same positions.
// - WO11, cutting costs speed: a 90 degree cut at top speed ends the turn (direction within 10 degrees of the
//   stick) at 0.5 to 0.8 of top speed; with turnSpeedLoss 0 and lineUpAngle 180 it ends at top speed.
// Each run: a fresh sandbox on the empty court, run right (+x) along y = -6 at full stick until at top speed,
// then the stick goes left (a reversal) or up (+y, a 90 degree turn).
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

export default async function momentum(game) {
  const { page, errors } = await openGame(game);
  try {
    const r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { pickUpRow, evs } = eval(DRIVE);
      const sps = psy.stepsPerSecond;
      // model: 'grip' | 'momentum'. blocks: carried. stick: after the run-up. Returns the measurements.
      const base = psy.tuning().feel.momentum;
      const setMom = (o) => Object.entries(o).forEach(([k, v]) => psy.setTuning('feel', `momentum.${k}`, v));
      // tune: momentum keys to change for this run only (put back afterwards).
      const run = (model, blocks, stick, tune = {}) => {
        const out = runWith(model, blocks, stick, tune);
        setMom(Object.fromEntries(Object.keys(tune).map((k) => [k, base[k]])));
        return out;
      };
      const runWith = (model, blocks, stick, tune) => {
        psy.restart('sandbox');
        psy.setTuning('feel', 'moveModel', 'grip');
        psy.command({ type: 'teleport', x: -11, y: 9 });
        psy.advance(10);
        if (blocks) pickUpRow(blocks);
        psy.command({ type: 'teleport', x: -11, y: -6 });
        psy.advance(20);
        psy.setTuning('feel', 'moveModel', model);
        setMom(tune);
        psy.clearEvents();
        psy.feed({ stick: [1, 0] });
        let s = psy.advance(Math.round(1.2 * sps));
        const runUp = { speed: Math.hypot(s.player.vx, s.player.vy), plants: evs('plant').length, carried: s.chain.length };
        psy.clearEvents();
        const x0 = s.player.x;
        const path = [];
        let zero = null;
        let skid = null;
        let within10 = null;
        let speedAtTurn = null;
        let planted = 0;
        psy.feed({ stick });
        for (let i = 1; i <= 2 * sps; i++) {
          s = psy.advance(1);
          const p = s.player;
          path.push([p.x, p.y]);
          if (p.planting) planted++;
          if (zero === null && p.vx <= 0) {
            zero = i / sps;
            skid = p.x - x0;
          }
          const off = Math.abs(Math.atan2(p.vx, p.vy)) * 180 / Math.PI; // angle from +y
          if (within10 === null && Math.hypot(p.vx, p.vy) > 0.5 && off < 10) {
            within10 = i / sps;
            speedAtTurn = Math.hypot(p.vx, p.vy);
          }
        }
        psy.feed({});
        return { runUp, zero, skid, within10, speedAtTurn, plants: evs('plant').length, planted: planted / sps, path };
      };
      return {
        grip: run('grip', 0, [-1, 0]),
        mom: run('momentum', 0, [-1, 0]),
        momAgain: run('momentum', 0, [-1, 0]),
        turn: run('momentum', 0, [0, 1]),
        turnLoaded: run('momentum', 10, [0, 1]),
        momLoaded: run('momentum', 10, [-1, 0]),
        turnFree: run('momentum', 0, [0, 1], { turnSpeedLoss: 0, lineUpAngle: 180 }),
        top: psy.tuning().feel.playerSpeed,
      };
    }, DRIVE);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    const f = (n) => (n === null ? 'never' : n.toFixed(3));
    const { grip, mom, momAgain, turn, turnLoaded, momLoaded, turnFree, top } = r;

    expect(grip.runUp.speed > 8.9 && mom.runUp.speed > 8.9, `run-up speed: grip ${f(grip.runUp.speed)}, momentum ${f(mom.runUp.speed)}; want top speed 9`);
    // Grip.
    expect(grip.zero !== null && grip.zero <= 0.1, `grip reversal crossed zero after ${f(grip.zero)} s, want within 0.1`);
    expect(grip.plants === 0 && grip.runUp.plants === 0, `grip planted ${grip.plants + grip.runUp.plants} times, want 0`);
    // Momentum reversal.
    expect(mom.runUp.plants === 0, `momentum planted ${mom.runUp.plants} times on the straight run-up, want 0`);
    expect(mom.plants === 1, `momentum reversal planted ${mom.plants} times, want 1`);
    expect(mom.zero !== null && mom.zero >= 0.15 && mom.zero <= 0.35, `momentum reversal crossed zero after ${f(mom.zero)} s, want 0.15 to 0.35`);
    expect(mom.skid >= 0.7 && mom.skid <= 1.6, `momentum reversal skidded ${f(mom.skid)} units, want 0.7 to 1.6`);
    // 90 degree turn.
    expect(turn.plants === 0, `a 90 degree turn planted ${turn.plants} times, want 0`);
    expect(turn.within10 !== null && turn.within10 >= 0.25, `a 90 degree turn came within 10 degrees after ${f(turn.within10)} s, want at least 0.25`);
    // Cutting costs speed (WO11).
    const cut = turn.speedAtTurn / top;
    const free = turnFree.speedAtTurn / top;
    expect(cut >= 0.5 && cut <= 0.8, `a 90 degree cut ended the turn at ${f(cut)} of top speed, want 0.5 to 0.8`);
    expect(free >= 0.99, `with no cut cost the 90 degree turn ended at ${f(free)} of top speed, want top speed`);
    // Carrying 10.
    expect(turnLoaded.runUp.carried === 10, `carried ${turnLoaded.runUp.carried} blocks, want 10`);
    expect(turnLoaded.within10 > turn.within10, `the 90 degree turn carrying 10 took ${f(turnLoaded.within10)} s, with none ${f(turn.within10)}: want longer`);
    // Determinism.
    expect(JSON.stringify(mom.path) === JSON.stringify(momAgain.path), 'the same momentum reversal twice gave different positions');

    return `grip reversal: zero at ${f(grip.zero)} s, no plant; momentum reversal: 1 plant, zero at ${f(mom.zero)} s, skid ${f(mom.skid)} ` +
      `(${f(mom.planted)} s planted); 90 degree turn: ${f(turn.within10)} s, ${f(turnLoaded.within10)} s carrying 10; ` +
      `cut ends at ${f(cut)} of top speed (${f(free)} with no cut cost); ` +
      `reversal carrying 10: run-up ${f(momLoaded.runUp.speed)} u/s, zero at ${f(momLoaded.zero)} s, skid ${f(momLoaded.skid)}; same inputs, same path`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, momentum);

// WO30 the generated player model's feet stay on the court. With looks.playerModel on, once the model is dressed, the
// player walks (half stick) across the court and back, then runs (full stick) across and back. Every frame:
//   - where the game's stepping has a foot planted, the model's matching foot is within 2 cm of the court;
//   - each model ankle is within 2 cm of its target (where the game's foot puts it);
//   - the page throws no errors.
// Frames run one sim step and animate the creatures for one step's time, without drawing (stepAndAnimate).
import { expect, openGame, runIfMain } from '../lib/harness.mjs';

const TOL = 0.02; // game units (metres): 2 cm

export default async function playerModel(game) {
  const { page, errors, consoleErrors } = await openGame(game);
  try {
    // Wait for the model to load and dress the player (frames keep the creature layer running meanwhile).
    await page.waitForFunction(() => {
      globalThis.__psy.animate(1 / 30, 30);
      return globalThis.__psy.creatures.model() !== null;
    }, null, { timeout: 20000, polling: 100 });
    const r = await page.evaluate((TOL) => {
      const psy = globalThis.__psy;
      const dt = 1 / psy.stepsPerSecond;
      const sps = psy.stepsPerSecond;
      const w = { frames: 0, planted: 0, worstSole: 0, worstAnkle: 0, sole: null, ankle: null, maxDrop: 0, knees: [], speeds: {} };
      const leg = (name, stick, seconds) => {
        let top = 0;
        for (let i = 0; i < Math.round(seconds * sps); i++) {
          psy.feed({ stick });
          psy.creatures.stepAndAnimate(dt);
          const s = psy.state();
          top = Math.max(top, Math.hypot(s.player.vx, s.player.vy));
          const m = psy.creatures.model();
          w.frames++;
          w.maxDrop = Math.max(w.maxDrop, m.drop);
          m.legs.forEach((l, k) => {
            if (l.ankleErr > w.worstAnkle) { w.worstAnkle = l.ankleErr; w.ankle = { name, frame: i, leg: k, ...l }; }
            if (!l.planted) return;
            w.planted++;
            const off = Math.abs(l.soleY - l.courtY);
            if (off > w.worstSole) { w.worstSole = off; w.sole = { name, frame: i, leg: k, ...l }; }
          });
        }
        w.speeds[name] = top;
      };
      psy.command({ type: 'teleport', x: -7, y: 0 });
      // Standing still first: where the knees' rest bend lands (on frames with both feet planted).
      for (let i = 0; i < sps; i++) {
        psy.feed({});
        psy.creatures.stepAndAnimate(dt);
        const legs = psy.creatures.model().legs;
        if (legs.every((l) => l.planted)) w.knees = legs.map((l) => l.knee);
      }
      leg('walk across', [0.5, 0], 3);
      leg('walk back', [-0.5, 0], 3);
      psy.command({ type: 'teleport', x: -8, y: 0 });
      leg('run across', [1, 0], 2);
      leg('run back', [-1, 0], 2);
      return w;
    }, TOL);
    const cm = (v) => `${(v * 100).toFixed(1)} cm`;
    const where = (o) => (o ? ` (${o.name}, frame ${o.frame}, leg ${o.leg})` : '');
    expect(errors.length === 0, `page error: ${errors[0]}`);
    expect(consoleErrors.length === 0, `console error: ${consoleErrors[0]}`);
    expect(r.planted > 0, 'the game never planted a foot');
    expect(r.worstSole <= TOL, `a planted model foot was ${cm(r.worstSole)} off the court${where(r.sole)}`);
    expect(r.worstAnkle <= TOL, `a model ankle was ${cm(r.worstAnkle)} from its target${where(r.ankle)}`);
    const speeds = Object.entries(r.speeds).map(([k, v]) => `${k} ${v.toFixed(1)}/s`).join(', ');
    return `${r.frames} frames (${speeds}), ${r.planted} planted foot-frames: feet at most ${cm(r.worstSole)} off the court, ankles at most ${cm(r.worstAnkle)} from target; the model sank at most ${cm(r.maxDrop)} to reach; knees at rest (both feet planted) bent ${r.knees.length ? r.knees.map((k) => k.toFixed(1)).join('° and ') + '°' : '(never both planted)'}`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, playerModel);

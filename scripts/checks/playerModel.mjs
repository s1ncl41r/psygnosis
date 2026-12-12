// WO30 the generated player model's feet stay on the court; WO32 standing feet stay still. With looks.playerModel on,
// once the model is dressed:
//   - standing (WO32): settle 1 s, then 3 s still: no foot leaves the planted state, and every planted model sole is
//     within 1 cm of the court;
//   - the player walks (half stick) across the court and back, then runs (full stick) across and back, then dashes
//     again and again (WO32: the wind-up, the dash and the slide). Every frame:
//       - where the game's stepping has a foot planted, the model's matching foot is within 2 cm of the court;
//       - each model ankle is within 2 cm of its target (where the game's foot puts it);
//   - then with looks.playerModel.on false (the gummy player), the same standing test: no foot leaves the planted state;
//   - the page throws no errors.
// Frames run one sim step and animate the creatures for one step's time, without drawing (stepAndAnimate).
import { expect, openGame, runIfMain } from '../lib/harness.mjs';

const TOL = 0.02; // game units (metres): 2 cm
const STAND_TOL = 0.01; // 1 cm, standing still (WO32)

export default async function playerModel(game) {
  const { page, errors, consoleErrors } = await openGame(game);
  try {
    // Wait for the model to load and dress the player (frames keep the creature layer running meanwhile).
    await page.waitForFunction(() => {
      globalThis.__psy.animate(1 / 30, 30);
      return globalThis.__psy.creatures.model() !== null;
    }, null, { timeout: 20000, polling: 100 });
    const r = await page.evaluate(([TOL, STAND_TOL]) => {
      const psy = globalThis.__psy;
      const dt = 1 / psy.stepsPerSecond;
      const sps = psy.stepsPerSecond;
      const w = { frames: 0, planted: 0, worstSole: 0, worstAnkle: 0, sole: null, ankle: null, maxDrop: 0, knees: [], speeds: {} };
      const check = (name, i) => {
        const m = psy.creatures.model();
        w.frames++;
        if (m.drop > w.maxDrop) { w.maxDrop = m.drop; w.dropAt = name; }
        m.legs.forEach((l, k) => {
          if (l.ankleErr > w.worstAnkle) { w.worstAnkle = l.ankleErr; w.ankle = { name, frame: i, leg: k, ...l }; }
          if (!l.planted) return;
          w.planted++;
          const off = Math.abs(l.soleY - l.courtY);
          if (off > w.worstSole) { w.worstSole = off; w.sole = { name, frame: i, leg: k, ...l }; }
        });
      };
      const leg = (name, stick, seconds) => {
        let top = 0;
        for (let i = 0; i < Math.round(seconds * sps); i++) {
          psy.feed({ stick });
          psy.creatures.stepAndAnimate(dt);
          const s = psy.state();
          top = Math.max(top, Math.hypot(s.player.vx, s.player.vy));
          check(name, i);
        }
        w.speeds[name] = top;
      };
      // Standing (WO32): settle, then count frames where a foot isn't planted; with the model, the soles' worst.
      const stand = (x, model) => {
        psy.command({ type: 'teleport', x, y: 0 });
        for (let i = 0; i < sps; i++) { psy.feed({}); psy.creatures.stepAndAnimate(dt); }
        const o = { unplanted: 0, worstSole: 0, knees: [] };
        for (let i = 0; i < 3 * sps; i++) {
          psy.feed({});
          psy.creatures.stepAndAnimate(dt);
          const legs = psy.creatures.legs().player;
          if (legs.some((l) => l.step !== -1 || l.mode !== 'step')) o.unplanted++;
          for (const l of legs) {
            o.stretch = [Math.min(o.stretch?.[0] ?? 9, l.stretch), Math.max(o.stretch?.[1] ?? 0, l.stretch)];
            if (l.lifted) o.lifted = (o.lifted ?? 0) + 1;
          }
          if (!model) continue;
          const m = psy.creatures.model();
          m.legs.forEach((l) => { if (l.planted) o.worstSole = Math.max(o.worstSole, Math.abs(l.soleY - l.courtY)); });
          o.knees = m.legs.map((l) => l.knee);
        }
        return o;
      };
      w.standOn = stand(-7, true);
      leg('walk across', [0.5, 0], 3);
      leg('walk back', [-0.5, 0], 3);
      psy.command({ type: 'teleport', x: -8, y: 0 });
      leg('run across', [1, 0], 2);
      leg('run back', [-1, 0], 2);
      // Dashes (WO32): back and forth, pressing the dash whenever it's ready; frames in the wind-up, dash or slide.
      psy.command({ type: 'teleport', x: -6, y: 0 });
      w.dash = { frames: 0, dashes: 0, phases: {} };
      let dir = 1;
      for (let i = 0; i < 6 * sps; i++) {
        const p = psy.state().player;
        if (p.x > 6) dir = -1;
        if (p.x < -6) dir = 1;
        const ready = p.phase === 'none' && p.tackleCooldown <= 0 && p.grounded;
        if (ready) w.dash.dashes++;
        psy.feed(ready ? { stick: [dir, 0], tackle: true } : { stick: [dir, 0] });
        psy.creatures.stepAndAnimate(dt);
        const ph = psy.state().player.phase;
        if (ph === 'windup' || ph === 'tackle' || ph === 'slide') {
          w.dash.frames++;
          w.dash.phases[ph] = (w.dash.phases[ph] ?? 0) + 1;
          check(`dash (${ph})`, i);
        }
      }
      // The gummy player standing still (WO32).
      psy.setTuning('looks', 'playerModel.on', false);
      w.standOff = stand(-7, false);
      w.offModel = psy.creatures.model();
      psy.setTuning('looks', 'playerModel.on', true);
      return w;
    }, [TOL, STAND_TOL]);
    const cm = (v) => `${(v * 100).toFixed(1)} cm`;
    const where = (o) => (o ? ` (${o.name}, frame ${o.frame}, leg ${o.leg})` : '');
    expect(errors.length === 0, `page error: ${errors[0]}`);
    expect(consoleErrors.length === 0, `console error: ${consoleErrors[0]}`);
    expect(r.standOn.unplanted === 0, `standing still with the model, a foot left the planted state on ${r.standOn.unplanted} of ${3 * 60} frames`);
    expect(r.standOn.worstSole <= STAND_TOL, `standing still, a planted model foot was ${cm(r.standOn.worstSole)} off the court`);
    expect(r.offModel === null, 'with looks.playerModel.on false, the player was still dressed');
    expect(r.standOff.unplanted === 0, `standing still, the gummy player's foot left the planted state on ${r.standOff.unplanted} frames`);
    expect(r.planted > 0, 'the game never planted a foot');
    expect(r.dash.dashes > 0 && r.dash.frames > 0, 'the player never dashed');
    expect(r.worstSole <= TOL, `a planted model foot was ${cm(r.worstSole)} off the court${where(r.sole)}`);
    expect(r.worstAnkle <= TOL, `a model ankle was ${cm(r.worstAnkle)} from its target${where(r.ankle)}`);
    const speeds = Object.entries(r.speeds).map(([k, v]) => `${k} ${v.toFixed(1)}/s`).join(', ');
    const phases = Object.entries(r.dash.phases).map(([k, v]) => `${k} ${v}`).join(', ');
    const knees = r.standOn.knees.map((k) => k.toFixed(1)).join('° and ');
    return `standing 3 s: model on, every foot planted throughout, soles at most ${cm(r.standOn.worstSole)} off the court, knees ${knees}°; gummy, every foot planted throughout; legs ${r.standOff.stretch.map((v) => v.toFixed(3)).join(' to ')} of reach, lifted on ${r.standOff.lifted ?? 0} leg-frames; `
      + `moving ${r.frames} frames (${speeds}; ${r.dash.dashes} dashes: ${phases} frames), ${r.planted} planted foot-frames: feet at most ${cm(r.worstSole)} off the court${where(r.sole)}, ankles at most ${cm(r.worstAnkle)} from target; the model sank at most ${cm(r.maxDrop)} to reach (${r.dropAt})`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, playerModel);

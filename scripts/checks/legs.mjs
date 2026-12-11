// WO7 legs stay under the body. For each creature, driven at its top walking speed and (player, bumper) at its
// fastest move for at least two seconds each, every frame, every leg:
//   - the foot is never farther than legs.maxStretchOfReach of the leg's reach from its hip, except on the one
//     frame a step starts;
//   - the foot is never more than legs.leadMaxOfReach of reach in front of its hip, along the heading, beyond
//     where it stands at rest. (Legs that fan forward, the bumper's and grabber's front pairs, stand 0.24 of
//     reach in front of their hips when still; the raw value is reported as "ahead of the hip".)
// Frames run one sim step and animate the creatures for one step's time, without drawing (stepAndAnimate).
// Frames where a creature tumbles (dizzy, under physics) are counted but not measured: its legs flail then.
import { creatures as C } from '../../src/tuning/creatures.js';
import { DRIVE } from '../lib/drive.mjs';
import { expect, openGame, runIfMain } from '../lib/harness.mjs';

// In-page: run frames, feeding input from drive(i, state), measuring the legs of entity `who` on frames where
// count(state) is true; stops once `want` counted frames have run (or after max frames).
const RUN = `(spec) => {
  const psy = globalThis.__psy;
  const dt = 1 / psy.stepsPerSecond;
  const w = { stretch: 0, stretchAtStart: 0, ahead: -Infinity, lead: -Infinity, frames: 0, counted: 0, modes: {}, tumbling: 0, worst: null };
  let s = psy.state();
  for (let i = 0; i < spec.max && w.counted < spec.want; i++) {
    spec.drive(i, s);
    psy.creatures.stepAndAnimate(dt);
    s = psy.state();
    w.frames++;
    if (!spec.count(s)) continue;
    w.counted++;
    const legs = psy.creatures.legs()[spec.who];
    if (!legs) continue;
    for (const l of legs) {
      w.modes[l.mode] = (w.modes[l.mode] ?? 0) + 1;
      if (l.mode === 'tumble') { w.tumbling++; continue; }
      if (l.starting) w.stretchAtStart = Math.max(w.stretchAtStart, l.stretch);
      else if (l.stretch > w.stretch) { w.stretch = l.stretch; w.worst = { ...l, frame: i }; }
      w.ahead = Math.max(w.ahead, l.ahead);
      w.lead = Math.max(w.lead, l.ahead - l.restAhead);
      if (l.lifted) { w.lifted = (w.lifted ?? 0) + 1; w.reached = Math.max(w.reached ?? 0, l.reached); }
    }
  }
  return w;
}`;

// In-page: the player runs a circle of about 10 round the bank, so nothing ever reaches a wall.
const CIRCLE = `(i, s, extra = {}) => {
  const p = s.player;
  const a = Math.atan2(p.y, p.x) + Math.PI / 2;
  const r = Math.hypot(p.x, p.y);
  const pull = (r - 10) * 0.15;
  globalThis.__psy.feed({ stick: [Math.cos(a) - (p.x / (r || 1)) * pull, Math.sin(a) - (p.y / (r || 1)) * pull], ...extra });
}`;

export default async function legs(game) {
  const L = C.legs;
  const results = {}; // name -> measurement
  const run = async (page, name, body) => {
    results[name] = await page.evaluate(([RUN, CIRCLE, DRIVE, body]) => {
      const run = eval(RUN);
      const circle = eval(CIRCLE);
      const drive = eval(DRIVE);
      return eval(`(${body})`)(globalThis.__psy, run, circle, drive);
    }, [RUN, CIRCLE, DRIVE, body.toString()]);
  };

  // --- The player: running, then tackling over and over ---
  {
    const { page, errors } = await openGame(game);
    try {
      await page.evaluate(() => { const psy = globalThis.__psy; psy.command({ type: 'teleport', x: 10, y: 0 }); for (let i = 0; i < 20; i++) psy.creatures.stepAndAnimate(1 / psy.stepsPerSecond); });
      await run(page, 'player running', (psy, run, circle) => run({ who: 'player', want: 120, max: 400, drive: circle, count: (s) => s.player.phase === 'none' && s.player.grounded }));
      await run(page, 'player tackle', (psy, run, circle) => run({
        who: 'player', want: 120, max: 1500,
        drive: (i, s) => {
          const p = s.player;
          const ready = p.phase === 'none' && p.tackleCooldown <= 0 && p.grounded;
          circle(i, s, ready ? { tackle: true } : {});
        },
        count: (s) => s.player.phase === 'tackle' || s.player.phase === 'slide',
      }));
      expect(errors.length === 0, `page error: ${errors[0]}`);
    } finally {
      await page.close();
    }
  }

  // --- The bumper: stalking a running player, then charging one that stands still ---
  {
    const { page, errors } = await openGame(game);
    try {
      const id = await page.evaluate(() => {
        const psy = globalThis.__psy;
        psy.command({ type: 'teleport', x: 10, y: 0 });
        psy.advance(2);
        psy.command({ type: 'addDefender', kind: 'bumper', at: [4, -4] });
        const s = psy.advance(1);
        return s.defenders[s.defenders.length - 1].id;
      });
      await run(page, 'bumper stalking', `(psy, run, circle) => run({ who: ${id}, want: 120, max: 1500, drive: circle,
        count: (s) => s.defenders.find((d) => d.id === ${id}).st === 'stalk' })`);
      // (WO18) A bumper on a post winds up only when the player is within rift.laneGuard of its post: the player
      // goes back to stand 2 inside the bumper's post whenever it ends up farther.
      await run(page, 'bumper charge', `(psy, run) => run({ who: ${id}, want: 120, max: 6000,
        drive: (i, s) => {
          psy.feed({});
          const d = s.defenders.find((q) => q.id === ${id});
          const q = d.post;
          if (s.player.safe > 0 || !s.player.grounded) return;
          if (q && Math.hypot(q.x - s.player.x, q.y - s.player.y) > psy.tuning().rules.rift.laneGuard - 0.5) {
            const m = Math.hypot(q.x, q.y) || 1;
            psy.command({ type: 'teleport', x: q.x - (q.x / m) * 2, y: q.y - (q.y / m) * 2 });
          } else if (!q && Math.hypot(s.player.x, s.player.y) > 6) psy.command({ type: 'teleport', x: 0, y: -3 });
        },
        count: (s) => s.defenders.find((d) => d.id === ${id}).st === 'charge' })`);
      expect(errors.length === 0, `page error: ${errors[0]}`);
    } finally {
      await page.close();
    }
  }

  // --- The grabber: going for a player with a stack, stealing, and running for an exit ---
  {
    const { page, errors } = await openGame(game);
    try {
      const id = await page.evaluate((DRIVE) => {
        const psy = globalThis.__psy;
        eval(DRIVE).pickUpRow(4);
        psy.command({ type: 'addDefender', kind: 'grabber', at: [-6, 3] });
        const s = psy.advance(1);
        return s.defenders[s.defenders.length - 1].id;
      }, DRIVE);
      await run(page, 'grabber', `(psy, run) => run({ who: ${id}, want: 150, max: 1500, drive: () => psy.feed({}),
        count: (s) => s.defenders.some((d) => d.id === ${id}) })`);
      expect(errors.length === 0, `page error: ${errors[0]}`);
    } finally {
      await page.close();
    }
  }

  // --- The hugger: walking after a player who keeps running (so it never latches) ---
  {
    const { page, errors } = await openGame(game);
    try {
      const id = await page.evaluate(() => {
        const psy = globalThis.__psy;
        psy.command({ type: 'teleport', x: 10, y: 0 });
        psy.advance(2);
        psy.command({ type: 'addDefender', kind: 'hugger', at: [3, -6] });
        const s = psy.advance(1);
        return s.defenders[s.defenders.length - 1].id;
      });
      await run(page, 'hugger walking', `(psy, run, circle) => run({ who: ${id}, want: 120, max: 1500, drive: circle,
        count: (s) => !s.defenders.find((d) => d.id === ${id}).latched })`);
      expect(errors.length === 0, `page error: ${errors[0]}`);
    } finally {
      await page.close();
    }
  }

  const fmt = (n) => n.toFixed(2);
  const notes = [];
  const wrong = [];
  for (const [name, w] of Object.entries(results)) {
    if (w.counted < 120) wrong.push(`${name}: only ${w.counted} frames in that state (want at least 120)`);
    if (w.stretch > L.maxStretchOfReach + 1e-6) wrong.push(`${name}: a foot reached ${fmt(w.stretch)} of reach from its hip (limit ${L.maxStretchOfReach})`);
    if (w.lead > L.leadMaxOfReach + 1e-6) wrong.push(`${name}: a foot was ${fmt(w.lead)} of reach further in front of its hip than it stands at rest (limit ${L.leadMaxOfReach})`);
    const modes = Object.entries(w.modes).map(([m, n]) => `${m} ${n}`).join(', ');
    const lift = w.lifted ? `, ${w.lifted} leg-frames lifted toward the hip (the leg would have reached ${fmt(w.reached)})` : '';
    notes.push(`${name}: stretch ${fmt(w.stretch)} (${fmt(w.stretchAtStart)} on a step's first frame)${lift}, lead ${fmt(w.lead)} (ahead of the hip ${fmt(w.ahead)}), ${w.counted} frames [${modes}]`);
  }
  expect(wrong.length === 0, `${wrong.join('; ')}. All: ${notes.join('; ')}`);
  return notes.join('; ');
}

runIfMain(import.meta.url, legs);

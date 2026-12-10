// A read-only debug hook for checks, installed as window.__psy only when the page URL has ?check.
// Checks drive the game through the real input layer (feed) and step the sim by exact counts (advance),
// or fake whole frames of any length (frame) to exercise the frame loop itself.
// ?scene=empty starts with nothing on the court (no loot, defenders or props, no replacements), so a check
// can add exactly what it needs with command().

import { snapshot } from './sim/world.js';

export function installCheckHook({ world, input, clock, simStep, runFrame, flushEvents, eventLog, redraw, restart, seed, tables }) {
  const hook = {
    seed,
    // A copy of every tuning table, so a check can say "rules.bumperWindup" instead of a number.
    tuning: () => JSON.parse(JSON.stringify(tables)),
    // Sim steps per second, so a check can ask for "one second" without knowing the tuning.
    stepsPerSecond: Math.round(1 / clock.stepTime),
    // A plain copy of sim state; changing it changes nothing.
    state: () => snapshot(world()),
    // Fake a controller through src/input.js: { stick: [x, y], jump, tackle, pause }.
    // reads: how many input reads it lasts before the fake pad goes neutral (default: until fed again).
    feed: (state, reads) => input.feed(state, reads),
    clearFeed: () => input.clearFeed(),
    // Queue a sim command, as the sandbox buttons do, plus check-only ones:
    //   { type: 'addDefender', kind, at: [x, y] }, { type: 'addBlocks', n, at: [x, y, z?] },
    //   { type: 'addProp', kind, at }, { type: 'clearDefenders' }, { type: 'clearProps' },
    //   { type: 'teleport', x, y, z? } (checks only).
    command: (c) => world().commands.push(JSON.parse(JSON.stringify(c))),
    // Stop real time from moving the sim; from then on only advance() and frame() step it.
    hold: () => clock.hold(),
    release: () => clock.release(),
    // Run exactly n sim steps, reading input once per step, then draw once. Returns the state after.
    // A step frozen by hit-stop counts as a step (and takes no input).
    advance(n) {
      for (let i = 0; i < n; i++) {
        input.poll();
        simStep();
      }
      flushEvents();
      redraw();
      return snapshot(world());
    },
    // Run one frame of the real frame loop as if dt seconds had passed (0 gives a frame with no sim step).
    frame(dt) {
      runFrame(dt);
      return snapshot(world());
    },
    // Every sim event since the page loaded (or since clearEvents), oldest first, as plain copies.
    events: () => eventLog.map((e) => ({ ...e })),
    clearEvents: () => {
      eventLog.length = 0;
    },
    // Start over in a mode ('sandbox' or 'run'), same seed and scene.
    restart: (mode) => restart(mode),
    // Milliseconds per sim step and per drawn frame, averaged over n of each (for perf reports).
    timeSteps(n) {
      const t0 = performance.now();
      for (let i = 0; i < n; i++) {
        input.poll();
        simStep();
      }
      flushEvents();
      const t1 = performance.now();
      for (let i = 0; i < n; i++) redraw();
      const t2 = performance.now();
      return { stepMs: (t1 - t0) / n, drawMs: (t2 - t1) / n };
    },
  };
  globalThis.__psy = Object.freeze(hook);
}

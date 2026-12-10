// A read-only debug hook for checks, installed as window.__psy only when the page URL has ?check.
// Checks drive the game through the real input layer (feed) and step the sim by exact counts (advance),
// or fake whole frames of any length (frame) to exercise the frame loop itself.

import { snapshot } from './sim/world.js';

export function installCheckHook({ world, input, clock, step, runFrame, flushEvents, eventLog, redraw, seed }) {
  const hook = {
    seed,
    // Sim steps per second, so a check can ask for "one second" without knowing the tuning.
    stepsPerSecond: Math.round(1 / clock.stepTime),
    // A plain copy of sim state; changing it changes nothing.
    state: () => snapshot(world),
    // Fake a controller through src/input.js: { stick: [x, y], jump, tackle, pause }.
    // reads: how many input reads it lasts before the fake pad goes neutral (default: until fed again).
    feed: (state, reads) => input.feed(state, reads),
    clearFeed: () => input.clearFeed(),
    // Stop real time from moving the sim; from then on only advance() and frame() step it.
    hold: () => clock.hold(),
    release: () => clock.release(),
    // Run exactly n sim steps, reading input once per step, then draw once. Returns the state after.
    advance(n) {
      for (let i = 0; i < n; i++) step(input.read());
      flushEvents();
      redraw();
      return snapshot(world);
    },
    // Run one frame of the real frame loop as if dt seconds had passed (0 gives a frame with no sim step).
    frame(dt) {
      runFrame(dt);
      return snapshot(world);
    },
    // Every sim event since the page loaded (or since clearEvents), oldest first, as plain copies.
    events: () => eventLog.map((e) => ({ ...e })),
    clearEvents: () => {
      eventLog.length = 0;
    },
  };
  globalThis.__psy = Object.freeze(hook);
}

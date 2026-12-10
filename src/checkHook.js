// A read-only debug hook for checks, installed as window.__psy only when the page URL has ?check.
// Checks drive the game through the real input layer (feed) and step the sim by exact counts (advance).

import { snapshot } from './sim/world.js';

export function installCheckHook({ world, input, clock, step, redraw, seed }) {
  const hook = {
    seed,
    // Sim steps per second, so a check can ask for "one second" without knowing the tuning.
    stepsPerSecond: Math.round(1 / clock.stepTime),
    // A plain copy of sim state; changing it changes nothing.
    state: () => snapshot(world),
    // Fake a controller through src/input.js: { stick: [x, y], act, pause }.
    feed: (state) => input.feed(state),
    clearFeed: () => input.clearFeed(),
    // Stop real time from moving the sim; from then on only advance() steps it.
    hold: () => clock.hold(),
    release: () => clock.release(),
    // Run exactly n sim steps, reading input once per step as the frame loop does, then draw once.
    advance(n) {
      for (let i = 0; i < n; i++) step(input.read());
      redraw();
      return snapshot(world);
    },
  };
  globalThis.__psy = Object.freeze(hook);
}

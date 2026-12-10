// Fixed-timestep clock: turns real frame time into whole sim steps, independent of frame rate.
// Checks can hold the clock and advance it by exact step counts instead.

export function createClock(feel) {
  const stepTime = 1 / feel.simHz;
  let acc = 0;
  let held = false;

  return {
    stepTime,
    // Returns how many steps to run for this frame, and leaves the remainder for blending.
    // The frame loop skips this while held; checks may call it directly to fake a frame of any length.
    frame(frameSeconds) {
      acc += frameSeconds;
      let steps = Math.floor(acc / stepTime);
      if (steps > feel.maxStepsPerFrame) {
        steps = feel.maxStepsPerFrame;
        acc = 0;
      } else {
        acc -= steps * stepTime;
      }
      return steps;
    },
    // 0..1: how far real time is between the last step and the next, for smooth drawing.
    alpha() {
      return held ? 1 : acc / stepTime;
    },
    hold() {
      held = true;
      acc = 0;
    },
    release() {
      held = false;
      acc = 0;
    },
    get held() {
      return held;
    },
  };
}

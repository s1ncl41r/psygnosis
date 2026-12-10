// The whole game state as plain data, stepped on a fixed timestep. Never imports from src/render/.

import { createPlayer, stepPlayer } from './player.js';

// tuning: { feel, looks }. rng: a stream from makeRng, kept for gameplay randomness to come.
export function createWorld({ feel, looks }, rng) {
  const [w, d] = looks.courtSize;
  return {
    tick: 0,
    dt: 1 / feel.simHz,
    paused: false,
    court: { halfW: w / 2, halfD: d / 2 },
    player: createPlayer(looks.playerRadius),
    rng,
  };
}

// actions: what src/input.js returned for this step.
export function stepWorld(world, actions, feel) {
  if (world.paused) return;
  stepPlayer(world.player, actions.move, world.court, feel, world.dt);
  world.tick += 1;
}

// A plain copy of the state for checks and debug tools; changing it changes nothing.
export function snapshot(world) {
  const p = world.player;
  return {
    tick: world.tick,
    paused: world.paused,
    court: { ...world.court },
    player: { x: p.x, y: p.y, vx: p.vx, vy: p.vy, facing: p.facing, radius: p.radius },
  };
}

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
    // Plain event objects added during steps, e.g. { type: 'land', speed }. The frame loop drains them.
    events: [],
    rng,
  };
}

// actions: what src/input.js handed this step.
export function stepWorld(world, actions, feel) {
  if (world.paused) return;
  const tick = world.tick;
  const emit = (e) => world.events.push({ ...e, tick });
  stepPlayer(world.player, actions, world.court, feel, world.dt, emit);
  world.tick += 1;
}

// Take every event added since the last drain.
export function drainEvents(world) {
  const out = world.events;
  world.events = [];
  return out;
}

// A plain copy of the state for checks and debug tools; changing it changes nothing.
export function snapshot(world) {
  const p = world.player;
  return {
    tick: world.tick,
    paused: world.paused,
    court: { ...world.court },
    player: {
      x: p.x,
      y: p.y,
      z: p.z,
      vx: p.vx,
      vy: p.vy,
      vz: p.vz,
      prevZ: p.prevZ,
      facing: p.facing,
      radius: p.radius,
      grounded: p.grounded,
      phase: p.phase,
      slamming: p.slamming,
      tackleCooldown: p.tackleCooldown,
      slamCooldown: p.slamCooldown,
    },
  };
}

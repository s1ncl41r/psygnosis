// Shared defender helpers: steering and exits. Defenders steer only while on the ground, with a loose grip,
// so they overshoot and slide.

import { exits } from '../loot.js';
import { effectOn } from '../owned.js';

// (WO16) The freeze pickup: every defender moves, charges and leaps at this share of its speed (1 otherwise).
export const freezeScale = (W) => (effectOn(W, 'freeze') ? W.rules.pickups.freeze.speed : 1);

// Steer toward (tx, ty) at speed with grip (per second, linear like the greybox). Returns the flat distance.
export function steer(W, d, tx, ty, speed, grip) {
  const dx = tx - d.x;
  const dy = ty - d.y;
  const m = Math.hypot(dx, dy) || 1;
  if (d.z < d.r + W.rules.groundSteerHeight) {
    const k = Math.min(1, grip * W.dt);
    d.vx += ((dx / m) * speed - d.vx) * k;
    d.vy += ((dy / m) * speed - d.vy) * k;
    W.physics.setVel(d.body, d.vx, d.vy, d.vz);
  }
  return m;
}

export function nearestExit(W, d) {
  let best = null;
  let bd = Infinity;
  for (const e of exits(W)) {
    const q = Math.hypot(d.x - e[0], d.y - e[1]);
    if (q < bd) {
      bd = q;
      best = e;
    }
  }
  return best;
}

// The defender's speed right now: base defender speed plus heat from what's carried; (WO16) slowed by freeze;
// (WO19) scaled by the pitch team's speed.
export function defenderSpeed(W) {
  return W.rules.defenderSpeed * (1 + W.chain.length * W.rules.heatPerBlock) * freezeScale(W) * (W.team?.speed ?? 1);
}

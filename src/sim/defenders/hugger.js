// Hugger (ball): walks at the player and, on touch, clings on (see contacts.js). While clinging it slows
// the player and shakes a block loose every rules.hugger.shakeEvery seconds; jumps shorten the cling.

import { daze, scatter, unlatch } from '../actions.js';
import { steer } from './common.js';
import { owns } from '../owned.js';
import { postOf, steerToPost } from './defence.js';

export function updateHugger(W, d, ctx) {
  const h = W.rules.hugger;
  // (WO17) Rift rules: it walks to its post (the trap behind the player, or the zone's ring) until the player
  // is within rift.trapClose, then goes for them as before.
  const post = postOf(W, d);
  if (post && Math.hypot(ctx.px - d.x, ctx.py - d.y) > W.rules.rift.trapClose) {
    steerToPost(W, d, post, ctx.speed * h.walkSpeed, h.grip);
  } else {
    steer(W, d, ctx.px + ctx.pvx * h.lead, ctx.py + ctx.pvy * h.lead, ctx.speed * h.walkSpeed, h.grip);
  }
  d.yaw = Math.atan2(ctx.py - d.y, ctx.px - d.x);
}

// While clinging: ride around the player, shake blocks loose, let go when the time is up.
export function updateClinging(W, d) {
  const h = W.rules.hugger;
  const p = W.player;
  const dt = W.dt;
  d.tm -= dt;
  d.popT -= dt;
  const a = d.wob * h.orbitSpin;
  const x = p.x + Math.cos(a) * h.orbit;
  const y = p.y + Math.sin(a) * h.orbit;
  const z = p.z + p.radius + h.orbitUp;
  W.physics.setPos(d.body, x, y, z);
  W.physics.setVel(d.body, p.vx, p.vy, p.vz);
  d.x = x; d.y = y; d.z = z;
  d.yaw = a + Math.PI;
  if (d.popT <= 0) {
    // Sticky stack (WO9): blocks shake loose half as often.
    d.popT = h.shakeEvery * (owns(W, 'stickyStack') ? W.rules.shop.stickyStack.shakeScale : 1);
    if (scatter(W, 1)) W.emit({ type: 'drop', x: p.x, y: p.y, reason: 'hug' });
  }
  if (d.tm <= 0) {
    unlatch(W, d);
    daze(W, d, h.letGoDizzy, null);
    const q = W.rngDefenders.range(0, Math.PI * 2);
    d.vx = Math.cos(q) * h.letGoThrow;
    d.vy = Math.sin(q) * h.letGoThrow;
    d.vz = h.letGoUp * W.feel.chaos;
    W.physics.setVel(d.body, d.vx, d.vy, d.vz);
    W.emit({ type: 'unhug', id: d.id, x: d.x, y: d.y });
  }
}

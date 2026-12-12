// (WO24) Swarm: hunts in a crowd. One spawn brings rules.swarm.count mites (each its own small body, type 'mite',
// sharing d.swarm). They flock: steered at the player, pulled toward their swarm's centre (cohesion) and pushed
// apart (separation). A mite touching a carrier nibbles a sphere loose (contacts.js). Any tackle, stomp, slam wave,
// bank or dunk wave, or bowling contact pops the mites it reaches (actions.js daze). A swarm with no mites is gone.

import { steer } from './common.js';

// The swarm's centre, per swarm id, worked out once per step (index.js calls this before the mites move).
export function swarmCentres(W) {
  const sum = new Map();
  for (const d of W.defenders) {
    if (d.type !== 'mite' || d.popped) continue;
    const s = sum.get(d.swarm) ?? { x: 0, y: 0, n: 0 };
    s.x += d.x;
    s.y += d.y;
    s.n++;
    sum.set(d.swarm, s);
  }
  for (const s of sum.values()) {
    s.x /= s.n;
    s.y /= s.n;
  }
  return sum;
}

export function updateMite(W, d, ctx, centres) {
  const S = W.rules.swarm;
  const M = W.rules.mite;
  const speed = ctx.speed * M.speed;
  // At the player, plus the pull to the centre, plus the push from close neighbours.
  const dx = ctx.px - d.x;
  const dy = ctx.py - d.y;
  const m = Math.hypot(dx, dy) || 1;
  let vx = (dx / m) * speed;
  let vy = (dy / m) * speed;
  const c = centres.get(d.swarm);
  if (c) {
    vx += (c.x - d.x) * S.cohesion;
    vy += (c.y - d.y) * S.cohesion;
  }
  for (const q of W.defenders) {
    if (q === d || q.type !== 'mite' || q.popped) continue;
    const ex = d.x - q.x;
    const ey = d.y - q.y;
    const e = Math.hypot(ex, ey);
    const need = d.r + q.r + S.separation;
    if (e >= need || e < 1e-6) continue;
    vx += (ex / e) * (need - e) * S.separationPush;
    vy += (ey / e) * (need - e) * S.separationPush;
  }
  d.yaw = Math.atan2(vy, vx);
  const v = Math.hypot(vx, vy);
  const k = v > speed ? speed / v : 1;
  steer(W, d, d.x + vx * k, d.y + vy * k, v * k, M.grip);
}

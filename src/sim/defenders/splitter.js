// (WO24) Splitter: hunts. It plods after the player; touching a carrier knocks spheres loose (contacts.js). Dazed by
// anything (actions.js daze), its seam glows and it shudders for splitDelay (the tell), then it pops into
// split.count splitlings: small, fast, the same touch, living split.life seconds. A splitling knocked down pops for
// good (no further split).
// d.splitT: seconds left before it splits (0: not splitting). d.life: a splitling's seconds left.

import { pop } from '../actions.js';
import { steer } from './common.js';

export function updateSplitter(W, d, ctx) {
  const S = W.rules[d.type];
  d.yaw = Math.atan2(ctx.py - d.y, ctx.px - d.x);
  steer(W, d, ctx.px, ctx.py, ctx.speed * S.speed, S.grip);
}

// Every step, before a dizzy splitter's daze is counted down: the split, and a splitling's life running out.
// spawn(W, kind, at): spawns a defender past the caps (index.js passes it in, so this file doesn't import it).
// Returns true when d is gone.
export function splitClock(W, d, spawn) {
  if (d.type === 'splitling') {
    d.life -= W.dt;
    if (d.life <= 0) pop(W, d);
    return false;
  }
  if (!(d.splitT > 0)) return false;
  d.splitT -= W.dt;
  if (d.splitT > 0) return false;
  const S = W.rules.splitter;
  const n = S.split.count;
  const a0 = W.rngDefenders.range(0, Math.PI * 2);
  for (let k = 0; k < n; k++) {
    const a = a0 + (k / n) * Math.PI * 2;
    const q = spawn(W, 'splitling', [d.x + Math.cos(a) * d.r, d.y + Math.sin(a) * d.r]);
    q.life = S.split.life;
    q.vx = Math.cos(a) * S.splitThrow;
    q.vy = Math.sin(a) * S.splitThrow;
    q.vz = S.splitUp;
    W.physics.setVel(q.body, q.vx, q.vy, q.vz);
  }
  W.stats.splits++;
  W.emit({ type: 'split', id: d.id, n, x: d.x, y: d.y, z: d.z });
  return true;
}

// Bank and dunk: a circle at the court centre. Walk in with a stack to bank it; enter it in the air above
// rules.dunkMinHeight to dunk (double points, driven straight down). Streaks multiply the score.

import { daze, fling, hitStop, peel } from './actions.js';
import { findBlock, removeBlock, spawnBlock } from './loot.js';
import { lootOnBank } from './round.js';
import { styleOnBank } from './style.js';

export function updateStreak(W) {
  if (W.streakLeft <= 0) return;
  W.streakLeft -= W.dt;
  if (W.streakLeft > 0) return;
  W.streakLeft = 0;
  if (W.mult > 1) W.emit({ type: 'streakLost', was: W.mult });
  W.mult = 1;
}

// Banks in whichever hole the player is in (WO9: there can be two, and the main one can move).
export function updateBank(W) {
  const p = W.player;
  const r = W.rules;
  if (!W.chain.length) return;
  const hole = W.holes.find((h) => Math.hypot(p.x - h.x, p.y - h.y) < h.r + p.radius);
  if (!hole) return;
  const centre = p.z + p.radius;
  if (centre > r.dunkMinHeight && !p.grounded) bank(W, true, hole);
  else if (centre < r.bankMaxHeight) bank(W, false, hole);
}

function bank(W, dunk, hole) {
  const r = W.rules;
  const p = W.player;
  const n = W.chain.length;
  // A bank ends a momentum plant (WO10) and an air dash (WO12: a dunk drives the player down).
  p.planting = false;
  p.airDashLeft = 0;
  W.mult = W.streakLeft > 0 ? W.mult + 1 : 1;
  W.streakLeft = r.streakWindow;
  const points = n * r.pointsPerBlock * W.mult * (dunk ? r.dunkMultiplier : 1);
  W.score += points;
  W.banked += n;
  const s = W.stats;
  s.banks++;
  s.blocksBanked += n;
  s.bestStreak = Math.max(s.bestStreak, W.mult);
  // The loop (WO8): loot into the wallet, and the bank's style move (read before the dunk changes the player).
  lootOnBank(W, n);
  styleOnBank(W, dunk, n);
  if (dunk) {
    s.dunks++;
    p.vx = 0;
    p.vy = 0;
    p.vz = -r.dunkDropSpeed;
    p.slamming = false;
    W.physics.setVel(p.body, 0, 0, p.vz);
  }
  for (const id of W.chain.slice()) removeBlock(W, findBlock(W, id));
  W.chain.length = 0;
  // A banked block is replaced at once.
  if (W.options.respawn) for (let i = 0; i < n; i++) spawnBlock(W);
  hitStop(W, dunk ? W.feel.hitStop.dunk : W.feel.hitStop.bank);
  // hx, hy: the hole's centre (where the rings and words go); main: the main hole or the second one.
  W.emit({ type: dunk ? 'dunk' : 'bank', n, points, streak: W.mult, total: W.banked, x: p.x, y: p.y, hx: hole.x, hy: hole.y, main: hole.main });

  // Throw back defenders near the hole, and anything clinging on.
  const reach = dunk ? r.dunkPulse : r.bankPulse;
  for (const d of W.defenders) {
    const m = Math.hypot(d.x - hole.x, d.y - hole.y);
    const clinging = d.latched;
    if (!clinging && m >= reach) continue;
    if (clinging) peel(W, d, p.x, p.y);
    daze(W, d, r.bankDizzy, null);
    const horiz = (clinging ? r.bankThrowLatched : r.bankThrow * (1 - m / reach) + r.bankThrowMin) * (dunk ? r.dunkThrowScale : 1);
    fling(W, d, hole.x, hole.y, horiz, dunk ? r.dunkUp : r.bankUp);
  }
}

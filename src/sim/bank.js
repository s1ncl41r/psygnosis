// Bank and dunk: a circle at the court centre. Walk in with a stack to bank it; enter it in the air above
// rules.dunkMinHeight to dunk (double points, driven straight down). Streaks multiply the score.

import { block, daze, fling, hitStop, peel, shieldFaces } from './actions.js';
import { findBlock, removeBlock, spawnBlock } from './loot.js';
import { lootOnBank } from './round.js';
import { styleOnBank } from './style.js';
import { bankValue, riftOn } from './owned.js';
import { matchOnBank } from './match.js';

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
  // (WO21) Downward: the eye only takes a slam (src/sim/down.js); walking in or dunking does nothing.
  if (W.mode === 'down') return;
  // (WO25) A shot in flight banks only if it's on target, caught by its hoop on the way down; a miss flies over.
  if (p.shot) {
    const s = p.shot;
    const h = W.holes[s.hole];
    if (s.on && h && p.vz <= 0 && Math.hypot(p.x - h.x, p.y - h.y) < h.r + p.radius) {
      p.shot = null;
      W.stats.shots++;
      if (s.long) W.stats.longShots++;
      bank(W, true, h, s.long ? 'longShot' : 'shot');
    }
    return;
  }
  const hole = W.holes.find((h) => Math.hypot(p.x - h.x, p.y - h.y) < h.r + p.radius);
  if (!hole) return;
  const centre = p.z + p.radius;
  if (centre > r.dunkMinHeight && !p.grounded) bank(W, true, hole);
  else if (centre < r.bankMaxHeight) bank(W, false, hole);
}

// shot: (WO25) 'shot' or 'longShot' when a shot was caught by the hoop (a dunk), else null.
function bank(W, dunk, hole, shot = null) {
  const r = W.rules;
  const p = W.player;
  const n = W.chain.length;
  // A bank ends a momentum plant (WO10) and an air dash (WO12: a dunk drives the player down).
  p.planting = false;
  p.airDashLeft = 0;
  W.mult = W.streakLeft > 0 ? W.mult + 1 : 1;
  W.streakLeft = r.streakWindow;
  // (WO17) Rift rules: the bank's value replaces its sphere count for points (no dunk x2: the value carries it).
  const rift = riftOn(W);
  const value = bankValue(W, n, dunk);
  // (WO24) The arena scores by style instead: the style award adds n x (1 + stylePer x value) x streak (style.js).
  const arena = W.mode === 'arena';
  const points = arena
    ? 0
    : rift
      ? Math.round(value * r.pointsPerBlock * W.mult)
      : n * r.pointsPerBlock * W.mult * (dunk ? r.dunkMultiplier : 1);
  W.score += points;
  W.banked += n;
  const s = W.stats;
  s.banks++;
  s.blocksBanked += n;
  s.bestStreak = Math.max(s.bestStreak, W.mult);
  if (rift) {
    if (dunk) s.dunkValue = Math.round((s.dunkValue + value) * 10) / 10;
    else s.walkValue = Math.round((s.walkValue + value) * 10) / 10;
  }
  // The loop (WO8): loot into the wallet, and the bank's style move (read before the dunk changes the player).
  lootOnBank(W, n, value);
  styleOnBank(W, dunk, n, hole, shot);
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
  // A banked block is replaced at once. (WO19) Not on the pitch: the bank ends the trip, and the next trip
  // scatters fresh spheres.
  if (W.options.respawn && !W.match) for (let i = 0; i < n; i++) spawnBlock(W);
  hitStop(W, dunk ? W.feel.hitStop.dunk : W.feel.hitStop.bank);
  // hx, hy: the hole's centre (where the rings and words go); main: the main hole or the second one.
  // (WO17) Under Rift rules a dunk's wave grows with the load: reach, daze and (through the reach) the throw.
  const R = r.rift;
  const reach = !dunk ? r.bankPulse : rift ? Math.min(R.waveMax, R.waveBase + R.wavePer * n) : r.dunkPulse;
  const dizzy = r.bankDizzy * (dunk && rift ? 1 + R.dazePer * n : 1);
  // value: toward the target (one decimal); reach: the wave's reach (the dunk ring grows to it).
  W.emit({
    type: dunk ? 'dunk' : 'bank', n, points, streak: W.mult, total: W.banked, x: p.x, y: p.y, hx: hole.x, hy: hole.y, main: hole.main,
    value: Math.round(value * 10) / 10, reach, rift, arena, shot,
    // (WO17) grow: how much the dunk's shake and rumble grow with the load; big: "MONSTER!" too.
    grow: dunk && rift ? 1 + R.feelPer * n : 1, big: dunk && rift && n >= R.bigDunk,
  });

  // Throw back defenders near the hole, and anything clinging on.
  for (const d of W.defenders) {
    const m = Math.hypot(d.x - hole.x, d.y - hole.y);
    const clinging = d.latched;
    if (!clinging && m >= reach) continue;
    // (WO24) A shielder facing the hole blocks the wave, unless it's a dunk of at least shielder.bigDunk spheres
    // (big blasts beat shields, from any side).
    if (shieldFaces(W, d, hole.x, hole.y) && !(dunk && n >= r.shielder.bigDunk)) {
      block(W, d, false);
      continue;
    }
    if (clinging) peel(W, d, p.x, p.y);
    daze(W, d, dizzy, null, true);
    const horiz = (clinging ? r.bankThrowLatched : r.bankThrow * (1 - m / reach) + r.bankThrowMin) * (dunk ? r.dunkThrowScale : 1);
    fling(W, d, hole.x, hole.y, horiz, dunk ? r.dunkUp : r.bankUp);
  }
  // (WO19) On the pitch the bank ends the trip (after the wave, so it still knocks everyone flat).
  matchOnBank(W, n, value, dunk);
}

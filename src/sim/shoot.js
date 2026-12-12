// (WO25) Shoot, after Pyre's charged throw: B (the old slam button / K, the 'x' layout).
// - A press needs spheres (else denied, why 'empty') and the ground (else denied, why 'air'), and at least
//   feel.stamina.shoot (else denied, winded). Downward has no hole to shoot at (denied, why 'noHole').
// - Held on the ground: aiming. The player stops dead (player.js: within feel.shoot.stopTime, any movement model,
//   not scaled by weight), can't move or jump, and turns to the nearest hole. The shot's distance grows from
//   shoot.min to shoot.max over shoot.fill (x (1 + loadSlow x spheres carried)), on the line to the hole.
// - Released: the stamina is paid and the body launches on a fixed arc to the point at that distance: apex
//   shoot.apex + apexPer x distance above the takeoff. The flight is committed: no steering, air dash, double jump
//   or slam until landing; a hit or a swat knocks you out of it (actions.js cancelShoot).
// - The arc's end within shoot.catch of the hole's centre: caught by the hoop on the way down, a dunk of everything
//   carried (bank.js), style 'shot' (or 'longShot' from shoot.longFrom). Otherwise you land at the arc's end, still
//   carrying ('shotMiss', side 'short' or 'long').
// p.aim: null, or { t, dist, hole, on } while aiming. p.shot: null, or the flight { vx, vy, ex, ey, hole, dist, on,
// long, side } from release to landing (or a hit).

import { effectOn, playerGravityScale } from './owned.js';

// The hole a shot aims at: the nearest.
export function shotHole(W, p) {
  let best = null;
  let bd = Infinity;
  for (const h of W.holes) {
    const q = Math.hypot(h.x - p.x, h.y - p.y);
    if (q < bd) {
      bd = q;
      best = h;
    }
  }
  return best;
}

// The aim's distance after t seconds held, carrying n.
export function aimDistance(S, t, n) {
  const f = Math.min(1, t / (S.fill * (1 + S.loadSlow * n)));
  return S.min + (S.max - S.min) * f;
}

// Where an aim of dist toward hole h lands, and whether that's within catch of its centre.
export function aimEnd(W, p, h, dist) {
  const dx = h.x - p.x;
  const dy = h.y - p.y;
  const m = Math.hypot(dx, dy) || 1;
  const ex = p.x + (dx / m) * dist;
  const ey = p.y + (dy / m) * dist;
  return { ux: dx / m, uy: dy / m, ex, ey, off: Math.hypot(ex - h.x, ey - h.y), toHole: m };
}

// A B press on the ground with spheres starts aiming (stamina is checked now, paid on release).
export function pressShoot(W, p) {
  const { feel } = W;
  if (!W.chain.length) {
    W.stats.emptyPresses++;
    W.emit({ type: 'denied', action: 'shoot', why: 'empty', x: p.x, y: p.y });
    return;
  }
  if (W.mode === 'down' || !W.holes.length) {
    W.emit({ type: 'denied', action: 'shoot', why: 'noHole', x: p.x, y: p.y });
    return;
  }
  if (!p.grounded || p.shot) {
    W.emit({ type: 'denied', action: 'shoot', why: 'air', x: p.x, y: p.y });
    return;
  }
  if (p.phase !== 'none' || p.slamming || p.charging || p.aim) {
    W.emit({ type: 'denied', action: 'shoot', x: p.x, y: p.y });
    return;
  }
  if (!effectOn(W, 'stamina') && p.stamina < feel.stamina.shoot) {
    W.stats.winded++;
    W.emit({ type: 'denied', action: 'shoot', winded: true, x: p.x, y: p.y });
    return;
  }
  const h = shotHole(W, p);
  p.aim = { t: 0, dist: feel.shoot.min, hole: W.holes.indexOf(h), on: false };
  p.planting = false;
  p.jumpBuffered = 0;
  W.emit({ type: 'aim', x: p.x, y: p.y });
}

// Each step while aiming (before steering): grow the aim while B is held, face the hole; let go to launch.
// held: B is down. spend(action, cost) as in player.js. Returns nothing.
export function updateAim(W, p, held, spend) {
  if (!p.aim) return;
  const S = W.feel.shoot;
  if (!p.grounded || p.phase !== 'none' || !W.chain.length) {
    cancelAim(W, p);
    return;
  }
  const h = W.holes[p.aim.hole] ?? shotHole(W, p);
  const end = aimEnd(W, p, h, p.aim.dist);
  p.facing = Math.atan2(end.uy, end.ux);
  if (held) {
    p.aim.t += W.dt;
    p.aim.dist = aimDistance(S, p.aim.t, W.chain.length);
    const on = aimEnd(W, p, h, p.aim.dist).off <= S.catch;
    if (on && !p.aim.on) W.emit({ type: 'onTarget', x: h.x, y: h.y });
    p.aim.on = on;
    return;
  }
  // Released: launch.
  const dist = p.aim.dist;
  p.aim = null;
  if (!spend('shoot', W.feel.stamina.shoot)) return;
  const g = W.feel.gravity * playerGravityScale(W);
  const apex = S.apex + S.apexPer * dist;
  const vz = Math.sqrt(2 * g * apex);
  const T = (2 * vz) / g;
  const on = end.off <= S.catch;
  const along = end.toHole;
  p.shot = {
    vx: (end.ux * dist) / T,
    vy: (end.uy * dist) / T,
    ex: end.ex,
    ey: end.ey,
    hole: W.holes.indexOf(h),
    dist,
    on,
    long: dist >= S.longFrom,
    side: dist < along ? 'short' : 'long',
  };
  p.vx = p.shot.vx;
  p.vy = p.shot.vy;
  p.vz = vz;
  p.grounded = false;
  p.jumping = false;
  p.airDashLeft = 0;
  W.emit({ type: 'shootRelease', x: p.x, y: p.y, ex: end.ex, ey: end.ey, dist, on, dirX: end.ux, dirY: end.uy });
}

// The aim is lost (a hit, a swat, a hugger latching on, the ground going): nothing spent.
export function cancelAim(W, p) {
  if (!p.aim) return;
  p.aim = null;
  W.emit({ type: 'shootLost', x: p.x, y: p.y });
}

// Landing from a shot that the hoop didn't catch: a miss.
export function shotLanded(W, p) {
  const s = p.shot;
  if (!s) return;
  p.shot = null;
  W.stats.misses++;
  W.emit({ type: 'shotMiss', side: s.side, x: p.x, y: p.y });
}

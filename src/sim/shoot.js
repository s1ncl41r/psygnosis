// (WO25) Shoot, after Pyre's charged throw: B (the old slam button / K, the 'x' layout).
// - A press needs spheres (else denied, why 'empty') and the ground (else denied, why 'air'), and at least
//   feel.stamina.shoot (else denied, winded). Downward has no hole to shoot at (denied, why 'noHole').
// - Held on the ground: aiming. The player stops dead (player.js: within feel.shoot.stopTime, any movement model,
//   not scaled by weight), can't move or jump, and turns to the nearest hole. (WO26) The hold builds the launch
//   speed over shoot.fill (x (1 + loadSlow x spheres carried)); the shot's distance is what that speed carries at
//   shoot.angle, from shoot.min (no hold) to shoot.max (a full one), on the line to the hole.
// - Released: the stamina is paid and the body is thrown at that speed and angle (gravity x shoot.gravityScale in
//   the flight; the first shoot.kick seconds ease in from kickFrom of the ground speed). A soft hold is a short,
//   quick hop; a full one a hard, fast launch. (WO25's fixed lob, apex + apexPer x distance, is shelved.) The flight
//   is committed: no steering, air dash, double jump or slam until landing; a hit or a swat knocks you out of it
//   (actions.js cancelShoot).
// - The arc's end within shoot.catch of the hole's centre: caught by the hoop on the way down, a dunk of everything
//   carried (bank.js), style 'shot' (or 'longShot' from shoot.longFrom). Otherwise you land at the arc's end, still
//   carrying ('shotMiss', side 'short' or 'long').
// p.aim: null, or { t, f, dist, hole, on } while aiming (f: the hold fraction). p.shot: null, or the flight { vx, vy
// (full ground speed), v (launch speed), f, age, kick, ex, ey, hole, dist, on, long, side } from release to landing
// (or a hit).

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

// (WO26) The shot is a throw: the hold sets the launch speed, and the distance is what that speed carries on the
// flat at shoot.angle. Gravity in the flight: the player's (the moon pickup) x shoot.gravityScale.
export const shotGravity = (W) => W.feel.gravity * playerGravityScale(W) * W.feel.shoot.gravityScale;
const DEG = Math.PI / 180;

// The hold fraction after t seconds held, carrying n (0..1).
export function aimFraction(S, t, n) {
  return Math.min(1, t / (S.fill * (1 + S.loadSlow * n)));
}

// The launch speed at hold fraction f: vMin..vMax, worked out from shoot.min and shoot.max (the distances at no hold
// and a full one), so those stay the sliders. g: shotGravity.
export function aimSpeed(S, f, g) {
  const s2 = Math.sin(2 * S.angle * DEG);
  const vMin = Math.sqrt((S.min * g) / s2);
  const vMax = Math.sqrt((S.max * g) / s2);
  return vMin + (vMax - vMin) * f;
}

// The distance a launch at speed v carries on the flat.
export function shotRange(S, v, g) {
  return (v * v * Math.sin(2 * S.angle * DEG)) / g;
}

// The arc's apex above the takeoff for a shot of distance d (the ballistic path is d tan(angle) s (1 - s) along it).
export function shotApex(S, d) {
  return (d * Math.tan(S.angle * DEG)) / 4;
}

// The aim's distance after t seconds held, carrying n. (WO25's linear distance is replaced by the throw.)
export function aimDistance(W, t, n) {
  const S = W.feel.shoot;
  const g = shotGravity(W);
  return shotRange(S, aimSpeed(S, aimFraction(S, t, n), g), g);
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
  p.aim = { t: 0, f: 0, dist: feel.shoot.min, hole: W.holes.indexOf(h), on: false };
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
    p.aim.f = aimFraction(S, p.aim.t, W.chain.length);
    p.aim.dist = aimDistance(W, p.aim.t, W.chain.length);
    const on = aimEnd(W, p, h, p.aim.dist).off <= S.catch;
    if (on && !p.aim.on) W.emit({ type: 'onTarget', x: h.x, y: h.y });
    p.aim.on = on;
    return;
  }
  // Released: launch at the hold's speed, shoot.angle above the ground, toward the hole.
  const dist = p.aim.dist;
  const f = p.aim.f;
  p.aim = null;
  if (!spend('shoot', W.feel.stamina.shoot)) return;
  const g = shotGravity(W);
  const v = aimSpeed(S, f, g);
  const vz = v * Math.sin(S.angle * DEG);
  const T = (2 * vz) / g;
  // (WO26) The launch kick: the first `kick` seconds ease the ground speed in from kickFrom to full. The full speed
  // is raised a touch to make up what the ease loses (kickFrom..1 averages (1 + kickFrom) / 2 over the kick), so the
  // shot still lands at dist.
  const kick = Math.min(S.kick, T);
  const vh = dist / (T - ((1 - S.kickFrom) / 2) * kick);
  const on = end.off <= S.catch;
  const along = end.toHole;
  p.shot = {
    vx: end.ux * vh,
    vy: end.uy * vh,
    v,
    f,
    age: 0,
    kick,
    ex: end.ex,
    ey: end.ey,
    hole: W.holes.indexOf(h),
    dist,
    on,
    long: dist >= S.longFrom,
    side: dist < along ? 'short' : 'long',
  };
  p.vx = p.shot.vx * S.kickFrom;
  p.vy = p.shot.vy * S.kickFrom;
  p.vz = vz;
  p.grounded = false;
  p.jumping = false;
  p.airDashLeft = 0;
  W.emit({ type: 'shootRelease', x: p.x, y: p.y, ex: end.ex, ey: end.ey, dist, on, v, f, dirX: end.ux, dirY: end.uy });
}

// (WO26) Each step of the flight: the ground speed along the shot's line, eased in over the kick.
export function shotVelocity(W, p) {
  const s = p.shot;
  const S = W.feel.shoot;
  const k = s.kick > 0 ? Math.min(1, s.age / s.kick) : 1;
  const ease = S.kickFrom + (1 - S.kickFrom) * k;
  s.age += W.dt;
  p.vx = s.vx * ease;
  p.vy = s.vy * ease;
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

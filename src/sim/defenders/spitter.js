// (WO24) Spitter: defends at range. It stands off rules.spitter.keepAt from the player, on the far side of the hole
// when it can (so you run into its fire on the way in), and lobs slow, arcing blobs.
// States: 'stalk' (keeping its distance) -> 'wind' (the tell: it rears back, cheeks puff and glow, a rising gurgle)
// -> spit (back to 'stalk' with a fresh cooldown). The blob flies to where the player will be (lead, locked at
// launch) in `flight` seconds; a ring grows at the landing spot all the while (the second tell). A player within hitR
// of the landing spot is hit (1 health); where it lands a puddle slows the player and stops jumps for puddle.time.
// W.blobs: [{ id, by, windup, x0, y0, z0, tx, ty, t, flight }]; W.puddles: [{ id, x, y, r, t, time }].

import { hurt } from '../actions.js';
import { insideBy, outward } from '../court.js';
import { steer } from './common.js';
import { defendedHole } from './defence.js';

// A spot inside the court by at least margin.
function keepIn(W, x, y, margin) {
  const inside = insideBy(W.court, x, y);
  if (inside >= margin) return [x, y];
  const [nx, ny] = outward(W.court, x, y);
  return [x - nx * (margin - inside), y - ny * (margin - inside)];
}

export function updateSpitter(W, d, ctx) {
  const S = W.rules.spitter;
  const dt = W.dt;
  const p = W.player;
  const dx = ctx.px - d.x;
  const dy = ctx.py - d.y;
  const m = Math.hypot(dx, dy) || 1;
  d.recoil = Math.max(0, (d.recoil ?? 0) - dt);
  d.yaw = Math.atan2(dy, dx);
  if (d.st === 'wind') {
    const k = Math.max(0, 1 - S.windupBrake * dt);
    d.vx *= k;
    d.vy *= k;
    W.physics.setVel(d.body, d.vx, d.vy, d.vz);
    d.tm -= dt;
    d.windup += dt;
    if (d.tm > 0) return;
    // Spit: the landing spot is locked now, at where the player will be in `lead` seconds.
    d.lastWindup = d.windup;
    const [tx, ty] = keepIn(W, ctx.px + p.vx * S.lead, ctx.py + p.vy * S.lead, S.hitR);
    W.blobs.push({ id: W.nextId++, by: d.id, windup: d.lastWindup, x0: d.x, y0: d.y, z0: d.z + d.r, tx, ty, t: 0, flight: S.flight });
    d.st = 'stalk';
    d.cd = W.rngDefenders.range(S.cd[0], S.cd[1]);
    d.recoil = S.recoil;
    W.emit({ type: 'spit', id: d.id, x: d.x, y: d.y, z: d.z + d.r, tx, ty });
    return;
  }
  // Stalk: stand keepAt from the player, along the line from the player through the hole (so on the hole's far side
  // when the player is within keepAt of it); with the player on the hole, along the line from the player to itself.
  const H = defendedHole(W);
  let ux = H.x - ctx.px;
  let uy = H.y - ctx.py;
  let L = Math.hypot(ux, uy);
  if (L < 1e-3) {
    ux = -dx;
    uy = -dy;
    L = m;
  }
  const [sx, sy] = keepIn(W, ctx.px + (ux / L) * S.keepAt, ctx.py + (uy / L) * S.keepAt, d.r + 1);
  const to = Math.hypot(sx - d.x, sy - d.y);
  steer(W, d, sx, sy, ctx.speed * S.speed * Math.min(1, to / S.arrive), S.grip);
  if (m < S.range && d.cd <= 0 && d.z < d.r + W.rules.groundSteerHeight) {
    d.st = 'wind';
    d.tm = S.windup;
    d.windup = 0;
    W.emit({ type: 'spitWind', id: d.id, x: d.x, y: d.y, z: d.z });
  }
}

// A blob's height at progress u (0..1): a straight line from the spitter's mouth to the court, plus an arc.
export function blobHeight(W, b, u) {
  return b.z0 * (1 - u) + 4 * W.rules.spitter.arcHeight * u * (1 - u);
}

// Every step (any mode): blobs fly and land; puddles shrink away; the player in a puddle is slowed and can't jump.
export function updateBlobs(W) {
  const S = W.rules.spitter;
  const p = W.player;
  for (let i = W.blobs.length - 1; i >= 0; i--) {
    const b = W.blobs[i];
    b.t += W.dt;
    if (b.t < b.flight) continue;
    W.blobs.splice(i, 1);
    W.emit({ type: 'splat', id: b.id, x: b.tx, y: b.ty });
    W.puddles.push({ id: b.id, x: b.tx, y: b.ty, r: S.puddle.r, t: S.puddle.time, time: S.puddle.time });
    // A direct hit: the player's centre within hitR of the landing spot, and not high above it.
    if (Math.hypot(p.x - b.tx, p.y - b.ty) < S.hitR && p.z < S.hitHeight && p.safe <= 0) {
      W.stats.spitHits++;
      W.emit({ type: 'spitHit', by: b.by, x: p.x, y: p.y });
      // The hit carries the spitter's wind-up, so the tell check can see it came after its full wind-up.
      hurt(W, { id: b.by, x: b.tx, y: b.ty, type: 'spitter', lastWindup: b.windup }, { charge: false, why: 'spat' });
      if (W.over) return;
    }
  }
  const was = p.inPuddle;
  p.inPuddle = false;
  for (let i = W.puddles.length - 1; i >= 0; i--) {
    const q = W.puddles[i];
    q.t -= W.dt;
    if (q.t <= 0) {
      W.puddles.splice(i, 1);
      continue;
    }
    if (p.z < S.puddleHeight && Math.hypot(p.x - q.x, p.y - q.y) < q.r) p.inPuddle = true;
  }
  if (p.inPuddle && !was) W.emit({ type: 'puddleStep', x: p.x, y: p.y });
}

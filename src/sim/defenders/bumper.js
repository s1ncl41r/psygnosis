// Bumper (cube): stalks, winds up (its tell: it flashes and shakes), then charges in a straight line.
// States: 'stalk' -> 'wind' -> 'charge' -> 'stalk'. Charging into a wall leaves it dizzy ("bonk").

import { daze } from '../actions.js';
import { steer } from './common.js';
import { insideBy, outward } from '../court.js';
import { postOf, steerToPost } from './defence.js';

export function updateBumper(W, d, ctx) {
  const b = W.rules.bumper;
  const dt = W.dt;
  const dx = ctx.px - d.x;
  const dy = ctx.py - d.y;
  const m = Math.hypot(dx, dy) || 1;

  if (d.st === 'stalk') {
    d.yaw = Math.atan2(dy, dx);
    // (WO17) Rift rules: it stalks to its post (a lane, or the zone's ring), facing the player.
    const post = postOf(W, d);
    if (post) steerToPost(W, d, post, ctx.speed * b.stalkSpeed, b.stalkGrip);
    else steer(W, d, ctx.px, ctx.py, ctx.speed * b.stalkSpeed, b.stalkGrip);
    // (WO18) With a post it holds it: it winds up only when the player comes within rift.laneGuard of the post.
    // Without one (#classic), the old windupRange rule.
    const near = post ? Math.hypot(ctx.px - post.x, ctx.py - post.y) < W.rules.rift.laneGuard : m < b.windupRange;
    if (near && d.cd <= 0) {
      d.st = 'wind';
      d.tm = W.rules.bumperWindup;
      d.windup = 0;
      W.emit({ type: 'windup', id: d.id, x: d.x, y: d.y, z: d.z });
    }
  } else if (d.st === 'wind') {
    const k = Math.max(0, 1 - b.windupBrake * dt);
    d.vx *= k;
    d.vy *= k;
    W.physics.setVel(d.body, d.vx, d.vy, d.vz);
    d.tm -= dt;
    d.windup += dt;
    if (d.tm > b.aimLockBefore) d.yaw = Math.atan2(dy + ctx.pvy * b.aimLead, dx + ctx.pvx * b.aimLead);
    if (d.tm <= 0) {
      d.st = 'charge';
      d.tm = b.chargeTime;
      d.lastWindup = d.windup;
      const v = Math.min(b.chargeCap, ctx.speed * b.chargeSpeed);
      d.vx = Math.cos(d.yaw) * v;
      d.vy = Math.sin(d.yaw) * v;
      W.physics.setVel(d.body, d.vx, d.vy, d.vz);
      W.emit({ type: 'charge', id: d.id, x: d.x, y: d.y });
    }
  } else if (d.st === 'charge') {
    d.tm -= dt;
    if (d.tm <= 0) {
      d.st = 'stalk';
      d.cd = W.rngDefenders.range(b.rest[0], b.rest[1]);
    } else if (insideBy(W.court, d.x, d.y) < d.r + b.bonkWallGap) {
      daze(W, d, b.bonkDizzy, 'bonk');
      // Bounce off the wall's angle: reverse the part of the charge going into the wall, keep the part along it.
      const [nx, ny] = outward(W.court, d.x, d.y);
      const into = Math.max(0, d.vx * nx + d.vy * ny);
      d.vx = (d.vx - 2 * into * nx) * b.bonkRebound;
      d.vy = (d.vy - 2 * into * ny) * b.bonkRebound;
      d.vz = b.bonkUp * W.feel.chaos;
      W.physics.setVel(d.body, d.vx, d.vy, d.vz);
      W.emit({ type: 'bonk', id: d.id, x: d.x, y: d.y, z: d.z });
    }
  }
}

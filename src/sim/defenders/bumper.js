// Bumper (cube): stalks, winds up (its tell: it flashes and shakes), then charges in a straight line.
// States: 'stalk' -> 'wind' -> 'charge' -> 'stalk'. Charging into a wall leaves it dizzy ("bonk").

import { daze } from '../actions.js';
import { steer } from './common.js';

export function updateBumper(W, d, ctx) {
  const b = W.rules.bumper;
  const dt = W.dt;
  const dx = ctx.px - d.x;
  const dy = ctx.py - d.y;
  const m = Math.hypot(dx, dy) || 1;

  if (d.st === 'stalk') {
    d.yaw = Math.atan2(dy, dx);
    steer(W, d, ctx.px, ctx.py, ctx.speed * b.stalkSpeed, b.stalkGrip);
    if (m < b.windupRange && d.cd <= 0) {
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
    const { halfW, halfD } = W.court;
    const gap = d.r + b.bonkWallGap;
    if (d.tm <= 0) {
      d.st = 'stalk';
      d.cd = W.rngDefenders.range(b.rest[0], b.rest[1]);
    } else if (Math.abs(d.x) > halfW - gap || Math.abs(d.y) > halfD - gap) {
      daze(W, d, b.bonkDizzy, 'bonk');
      d.vx *= -b.bonkRebound;
      d.vy *= -b.bonkRebound;
      d.vz = b.bonkUp * W.feel.chaos;
      W.physics.setVel(d.body, d.vx, d.vy, d.vz);
      W.emit({ type: 'bonk', id: d.id, x: d.x, y: d.y, z: d.z });
    }
  }
}

// Grabber (cone): goes for the nearest scattered block, or steals the top of the player's stack, then runs a
// wobbling line to the nearest exit. Reaching the exit removes the block for good. With nothing to chase,
// it circles the player.

import { findBlock, lostForGood, removeBody } from '../loot.js';
import { nearestExit, steer } from './common.js';

export function updateGrabber(W, d, ctx) {
  const g = W.rules.grabber;
  const p = W.player;
  if (d.loot !== null) {
    d.exit ??= nearestExit(W, d);
    const w = Math.sin(d.wob) * g.wobble;
    const speed = Math.min(ctx.speed * g.runSpeed, W.feel.playerSpeed * g.runCapOfPlayer);
    if (steer(W, d, d.exit[0] + w, d.exit[1] - w, speed, g.runGrip) < g.exitReach) {
      const b = findBlock(W, d.loot);
      d.loot = null;
      d.exit = null;
      d.cd = g.afterGone;
      if (b) {
        b.x = d.x; b.y = d.y; b.z = d.z;
        W.stats.stolen++;
        lostForGood(W, b, 'gone');
      }
    }
  } else {
    let target = null;
    let bd = Infinity;
    for (const b of W.blocks) {
      if (b.state !== 'loose' || b.noPick > 0) continue;
      const q = Math.hypot(b.x - d.x, b.y - d.y);
      if (q < bd) {
        bd = q;
        target = b;
      }
    }
    if (bd > g.blockSightRange && W.chain.length) {
      const dist = steer(W, d, ctx.px, ctx.py, ctx.speed * g.chaseSpeed, g.grip);
      if (dist < d.r + p.radius + g.stealReach && d.cd <= 0) {
        const id = W.chain.pop();
        const b = findBlock(W, id);
        b.state = 'stolen';
        b.holder = d.id;
        d.loot = id;
        d.exit = null;
        d.grace = g.stealGrace;
        W.emit({ type: 'steal', id: d.id, block: id, x: p.x, y: p.y });
      }
    } else if (target) {
      if (steer(W, d, target.x, target.y, ctx.speed * g.chaseSpeed, g.grip) < d.r + g.grabReach && d.cd <= 0) {
        removeBody(W, target);
        target.state = 'stolen';
        target.holder = d.id;
        target.ttl = Infinity;
        d.loot = target.id;
        d.exit = null;
        d.grace = g.stealGrace;
        W.emit({ type: 'grab', id: d.id, block: target.id, x: d.x, y: d.y });
      }
    } else {
      const a = d.wob * g.circleSpin;
      steer(W, d, ctx.px + Math.cos(a) * g.circleRadius, ctx.py + Math.sin(a) * g.circleRadius, ctx.speed, g.circleGrip);
    }
  }
  if (Math.hypot(d.vx, d.vy) > 0.5) d.yaw = Math.atan2(d.vy, d.vx);
}

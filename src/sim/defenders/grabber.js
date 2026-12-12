// Grabber (cone): goes for the nearest scattered block, or steals the top of the player's stack, then runs a
// wobbling line to the nearest exit. Reaching the exit removes the block for good. With nothing to chase,
// it circles the player.
// (WO9) Decoy blocks come first: a grabber goes for the nearest decoy wherever it is, and taking one pops it
// (dizzy). With the greedy-grabbers twist grabbers move faster and steal two blocks at a time (d.loot2).
// (WO19) On the pitch a line grabber holds its home until its line is beaten (holdHome below).

import { daze } from '../actions.js';
import { findBlock, lostForGood, removeBlock, removeBody } from '../loot.js';
import { grabbersSteal, hasTwist } from '../owned.js';
import { nearestExit, steer } from './common.js';
import { inZone, postOf, steerToPost } from './defence.js';

function nearest(W, d, ok) {
  let best = null;
  let bd = Infinity;
  for (const b of W.blocks) {
    if (!ok(b)) continue;
    const q = Math.hypot(b.x - d.x, b.y - d.y);
    if (q < bd) {
      bd = q;
      best = b;
    }
  }
  return [best, bd];
}

// A grabber takes a decoy: the decoy is gone with a pop, and the grabber is dizzy.
function popDecoy(W, d, b) {
  W.emit({ type: 'decoyPop', id: d.id, block: b.id, x: b.x, y: b.y, z: b.z });
  removeBlock(W, b);
  daze(W, d, W.rules.shop.decoy.dizzy, 'decoy');
}

// Chase the carrier and steal the top of what they carry when close enough (and off cooldown).
function press(W, d, ctx, fast, greedy) {
  const g = W.rules.grabber;
  const G = W.rules.twists.greedyGrabbers;
  const p = W.player;
  const dist = steer(W, d, ctx.px, ctx.py, ctx.speed * g.chaseSpeed * fast, g.grip);
  if (dist < d.r + p.radius + g.stealReach && d.cd <= 0) {
    const take = () => {
      const id = W.chain.pop();
      const b = findBlock(W, id);
      b.state = 'stolen';
      b.holder = d.id;
      return id;
    };
    d.loot = take();
    d.loot2 = greedy && G.steal > 1 && W.chain.length ? take() : null;
    d.exit = null;
    d.grace = g.stealGrace;
    W.emit({ type: 'steal', id: d.id, block: d.loot, n: d.loot2 === null ? 1 : 2, x: p.x, y: p.y });
  }
}

// Go for a sphere on the court and take it when close enough. Returns true if it was a decoy, which popped.
function grabAt(W, d, ctx, target, fast) {
  const g = W.rules.grabber;
  if (steer(W, d, target.x, target.y, ctx.speed * g.chaseSpeed * fast, g.grip) >= d.r + g.grabReach || d.cd > 0) return false;
  if (target.decoy) {
    popDecoy(W, d, target);
    return true;
  }
  removeBody(W, target);
  target.state = 'stolen';
  target.holder = d.id;
  target.ttl = Infinity;
  d.loot = target.id;
  d.exit = null;
  d.grace = g.stealGrace;
  W.emit({ type: 'grab', id: d.id, block: target.id, x: d.x, y: d.y });
  return false;
}

// (WO19) A grabber holding its home on the pitch: it steps out to press a carrier within pitch.pressRange of its
// home, and (with the player empty-handed) races them to spheres within that range of it; otherwise it goes back.
function holdHome(W, d, ctx, home) {
  const P = W.rules.pitch;
  const g = W.rules.grabber;
  if (W.chain.length > 0) {
    if (Math.hypot(ctx.px - home.x, ctx.py - home.y) < P.pressRange) press(W, d, ctx, 1, false);
    else steerToPost(W, d, home, ctx.speed * g.chaseSpeed, g.grip);
    return;
  }
  let target = null;
  let bd = Infinity;
  for (const b of W.blocks) {
    if (b.decoy || !(b.state === 'ground' || (b.state === 'loose' && b.noPick <= 0))) continue;
    if (Math.hypot(b.x - home.x, b.y - home.y) >= P.pressRange) continue;
    const q = Math.hypot(b.x - d.x, b.y - d.y);
    if (q < bd) {
      bd = q;
      target = b;
    }
  }
  if (target) grabAt(W, d, ctx, target, 1);
  else steerToPost(W, d, home, ctx.speed * g.chaseSpeed, g.grip);
}

export function updateGrabber(W, d, ctx) {
  const g = W.rules.grabber;
  const G = W.rules.twists.greedyGrabbers;
  const greedy = hasTwist(W, 'greedyGrabbers');
  const fast = greedy ? G.speed : 1;
  // (WO19) On the pitch a line grabber that isn't beaten holds its home (its post).
  const home = d.loot === null && d.home && !d.goal && !d.beaten ? postOf(W, d) : null;
  if (home) {
    holdHome(W, d, ctx, home);
  } else if (d.loot !== null) {
    d.exit ??= nearestExit(W, d);
    const w = Math.sin(d.wob) * g.wobble;
    const speed = Math.min(ctx.speed * g.runSpeed, W.feel.playerSpeed * g.runCapOfPlayer) * fast;
    if (steer(W, d, d.exit[0] + w, d.exit[1] - w, speed, g.runGrip) < g.exitReach) {
      for (const id of [d.loot, d.loot2]) {
        const b = id === null ? null : findBlock(W, id);
        if (!b) continue;
        b.x = d.x; b.y = d.y; b.z = d.z;
        W.stats.stolen++;
        lostForGood(W, b, 'gone');
      }
      d.loot = null;
      d.loot2 = null;
      d.exit = null;
      d.cd = g.afterGone;
    }
  } else {
    const [decoy] = nearest(W, d, (b) => b.decoy && b.state === 'ground');
    // (WO17) Rift rules, the player empty-handed (the zone): grabbers race the player to ground spheres too.
    const zone = inZone(W);
    const [target, bd] = decoy ? [decoy, 0] : nearest(W, d, (b) => !b.decoy && ((b.state === 'loose' && b.noPick <= 0) || (zone && b.state === 'ground')));
    // (WO25) In the arena grabbers are scavengers (rules.arena.grabberSteals false): they never press the carrier,
    // only go for loose and scattered spheres (and ground ones in the zone).
    if (!decoy && bd > g.blockSightRange && W.chain.length && grabbersSteal(W)) {
      press(W, d, ctx, fast, greedy);
    } else if (target) {
      if (grabAt(W, d, ctx, target, fast)) return;
    } else {
      const a = d.wob * g.circleSpin;
      steer(W, d, ctx.px + Math.cos(a) * g.circleRadius, ctx.py + Math.sin(a) * g.circleRadius, ctx.speed * fast, g.circleGrip);
    }
  }
  if (Math.hypot(d.vx, d.vy) > 0.5) d.yaw = Math.atan2(d.vy, d.vx);
}

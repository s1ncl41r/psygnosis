// Contact rules on top of the physics: charges hitting defenders, tackle hits, stomps, hugs, tagging a
// grabber, and charges hitting the player. Runs after the physics step, on read-back positions.

import { block, cancelDashWindup, cancelShoot, daze, fling, hitStop, hurt, knockLoose, peel, pop, shieldFaces, swat, swatTouch, wave } from './actions.js';
import { disarmed, effectOn, ownedCount, owns, touchHurtsOn } from './owned.js';

const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
// (WO24) Types whose touch never costs health, even on the pitch's three touches. (WO25) In the arena with
// rules.arena.touchHurts, they hurt like the rest.
export const NO_HURT_TOUCH = new Set(['spitter', 'splitter', 'splitling', 'shielder', 'mite']);
const arenaTouch = (W) => W.mode === 'arena' && !!W.rules.arena.touchHurts;

// (WO24) A touch that knocks spheres off a carrier: a splitter's or splitling's bump, a mite's nibble, a shielder's
// shove (only from its front: the carrier is also knocked back). Each waits its own cooldown. Returns whether it did.
// (WO25) Not where touch hurts: there the hit's scatter is how you lose spheres.
function looseTouch(W, a) {
  const r = W.rules;
  const p = W.player;
  if (touchHurtsOn(W)) return false;
  if (a.dizzy > 0 || a.leaving || a.popped || !W.chain.length) return false;
  if (a.type === 'splitter' || a.type === 'splitling') {
    if (a.touchCd > 0) return false;
    a.touchCd = r.splitter.touchCd;
    knockLoose(W, r.splitter.loose, r.splitter.looseSpeed, a, 'bump');
    return true;
  }
  if (a.type === 'mite') {
    if (a.touchCd > 0) return false;
    a.touchCd = r.swarm.nibbleCd;
    knockLoose(W, 1, r.mite.looseSpeed, a, 'nibble');
    return true;
  }
  if (a.type === 'shielder' && (a.shoveCd ?? 0) <= 0 && shieldFaces(W, a, p.x, p.y)) {
    const S = r.shielder;
    a.shoveCd = S.shoveCd;
    const dx = p.x - a.x;
    const dy = p.y - a.y;
    const m = Math.hypot(dx, dy) || 1;
    p.vx = (dx / m) * S.shove;
    p.vy = (dy / m) * S.shove;
    p.vz = S.shoveUp;
    p.grounded = false;
    p.planting = false;
    cancelDashWindup(W);
    W.physics.setVel(p.body, p.vx, p.vy, p.vz);
    knockLoose(W, S.loose, S.looseSpeed, a, 'shove');
    return true;
  }
  return false;
}

// (WO20) The pitch's three touches: whether touching defender a hurts now. Not while safe after a touch
// (rules.hitSafe), not from a dizzy or leaving defender, not from a grabber (unless rules.sudden.grabberHurts: its
// touch only steals), not while attacking (the dash's lunge and slide, or a slam; disarmed by carrying, the dash
// is only a dodge, so it doesn't count), and not on its head (a head is a step, not a touch: the player's centre
// above the defender's middle). pcz: the player's centre height.
// (WO25) The same rule in the arena (rules.arena.touchHurts), where every creature but the grabber hurts.
function touchHurts(W, a, pcz) {
  const p = W.player;
  if (!touchHurtsOn(W) || p.safe > 0 || a.dizzy > 0 || a.leaving || a.latched || a.popped) return false;
  const arena = arenaTouch(W);
  // (WO24) The arena's creatures don't hurt by touch, except in the arena with touchHurts (WO25).
  if (!arena && NO_HURT_TOUCH.has(a.type)) return false;
  if (a.type === 'grabber' && (arena || !W.rules.sudden.grabberHurts)) return false;
  if (!disarmed(W) && (p.phase === 'tackle' || p.phase === 'slide' || p.slamming)) return false;
  // Not landing on its head: the player's centre is no higher than halfway up its top, or (WO25: a mite is shorter
  // than the player's radius) the player's lowest point is below its middle.
  return pcz <= a.z + a.r * 0.5 || pcz - p.radius < a.z;
}

// (WO25) A mite that hurt the player explodes (a pop), and every other mite of its swarm flees: it runs to the
// nearest exit at swarm.fleeSpeed and leaves, harmless (leaving).
function miteStrikes(W, a) {
  pop(W, a);
  let fled = 0;
  for (const q of W.defenders) {
    if (q.type !== 'mite' || q.swarm !== a.swarm || q === a || q.popped || q.leaving) continue;
    q.leaving = true;
    q.flee = true;
    fled++;
  }
  W.emit({ type: 'swarmFlees', swarm: a.swarm, n: fled, x: a.x, y: a.y });
}

// Tackle hit: thrown and dizzy, once per tackle.
function tackleHit(W, d, cx, cy) {
  const r = W.rules;
  const p = W.player;
  p.hitThisTackle.push(d.id);
  W.stats.tacklesLanded++;
  W.emit({ type: 'tackleHit', id: d.id, x: d.x, y: d.y, z: d.z });
  daze(W, d, r.tackleDizzy, 'tackled');
  fling(W, d, cx, cy, r.tackleThrow / Math.sqrt(d.mass) + r.tackleThrowMin, r.tackleUp);
  hitStop(W, W.feel.hitStop.tackleHit);
}

// A tackle starting throws off anything clinging on (counted as a tackle hit).
export function throwOffClinging(W) {
  const p = W.player;
  for (const d of W.defenders) {
    if (!d.latched) continue;
    peel(W, d, p.x, p.y);
    tackleHit(W, d, p.x - p.tackleDir[0], p.y - p.tackleDir[1]);
  }
}

export function updateContacts(W, actions) {
  const r = W.rules;
  const p = W.player;
  const pc = { x: p.x, y: p.y, z: p.z + p.radius };
  const defs = W.defenders;
  for (let i = 0; i < defs.length; i++) {
    const a = defs[i];
    if (a.latched || a.popped) continue;

    // A charge hitting another defender sends it flying ("oof").
    for (let j = i + 1; j < defs.length; j++) {
      const c = defs[j];
      if (c.latched) continue;
      if (a.st !== 'charge' && c.st !== 'charge') continue;
      if (dist3(a, c) >= a.r + c.r + r.bumper.oofReach) continue;
      const hit = a.st === 'charge' ? c : a;
      const src = hit === a ? c : a;
      if (hit.dizzy > 0) continue;
      daze(W, hit, r.bumper.oofDizzy, 'oof');
      fling(W, hit, src.x, src.y, r.bumper.oofThrow, r.bumper.oofUp);
      W.emit({ type: 'oof', id: hit.id, by: src.id, x: hit.x, y: hit.y, z: hit.z });
    }

    const pd = dist3(a, pc);
    const flat = Math.hypot(a.x - p.x, a.y - p.y);

    // (WO17) Disarmed (carrying, Rift rules), the dash is only a dodge: it hits nothing.
    if (p.phase === 'tackle' && !disarmed(W) && pd < a.r + p.radius + r.tackleHitReach && !p.hitThisTackle.includes(a.id)) {
      // (WO24) A shielder facing the dash blocks it: the player bounces off, the shielder isn't dazed.
      if (shieldFaces(W, a, p.x, p.y)) {
        p.hitThisTackle.push(a.id);
        block(W, a);
      } else tackleHit(W, a, p.x - p.tackleDir[0], p.y - p.tackleDir[1]);
      continue;
    }

    // (WO12) A leaping Leaper touching a player off the ground swats them down.
    if (
      a.type === 'leaper' && a.st === 'leap' && a.dizzy <= 0 && !p.grounded && p.z > r.leaper.swatMinHeight &&
      p.leaperSafe <= 0 && pd < a.r + p.radius + r.touchReach
    ) {
      swat(W, a);
      // (WO20) On the pitch's three touches the swat costs a touch as well. (WO25) And in the arena.
      if (touchHurtsOn(W) && p.safe <= 0) {
        swatTouch(W, a);
        if (W.over) return;
      }
      continue;
    }

    // Falling onto a defender's head.
    if (
      !p.grounded && p.vz < -r.stompMinFall && flat < a.r + p.radius + r.stompReach &&
      pc.z > a.z + a.r * 0.5 && pc.z < a.z + a.r + p.radius + r.stompTopReach
    ) {
      if (p.slamming) {
        p.slamming = false;
        p.slamCooldown = W.feel.slamCooldown;
        W.emit({ type: 'slamLand', speed: -p.vz, x: p.x, y: p.y, on: a.id });
        wave(W, p.x, p.y);
      } else {
        // (WO17) Disarmed, a stomp is only a bounce (a dodge): the defender isn't dazed or pushed, and it isn't
        // counted as a stomp. The player still bounces as from a stomp.
        const bounceOnly = disarmed(W);
        if (bounceOnly) {
          W.stats.bounces++;
          W.emit({ type: 'bounce', id: a.id, x: a.x, y: a.y, z: a.z + a.r });
        } else {
          W.stats.stomps++;
          p.sinceStomp = 0;
          daze(W, a, r.stompDizzy, 'squish');
          a.vz = -r.stompPush;
          W.physics.setVel(a.body, a.vx, a.vy, a.vz);
        }
        // Springy stomp (WO9): a held-jump stomp bounces higher, and gives back the double jump.
        const springy = owns(W, 'springyStomp');
        const held = springy ? r.shop.springyStomp.bounceHeld : r.stompBounceHeld;
        const power = W.feel.jumpPower * (actions.jump ? held : r.stompBounceTap);
        if (springy) p.airJumps = ownedCount(W, 'doubleJump') * r.shop.doubleJump.airJumps;
        p.vz = power;
        p.jumping = false;
        p.grounded = false;
        W.physics.setVel(p.body, p.vx, p.vy, p.vz);
        if (!bounceOnly) W.emit({ type: 'stomp', id: a.id, x: a.x, y: a.y, z: a.z + a.r });
      }
      continue;
    }

    if (pd < a.r + p.radius + r.touchReach) {
      // (WO16) The bowling pickup: touching a defender that isn't charging knocks it dizzy and throws it, like a
      // tackle hit (a charging bumper still hurts you, below).
      if (effectOn(W, 'bowling') && a.st !== 'charge' && a.dizzy <= 0) {
        // (WO24) Not through a shield: a shielder facing the player blocks the bowling contact too.
        if (shieldFaces(W, a, p.x, p.y)) {
          block(W, a);
          continue;
        }
        W.stats.bowled++;
        W.emit({ type: 'bowled', id: a.id, x: a.x, y: a.y, z: a.z });
        daze(W, a, r.tackleDizzy, 'bowled');
        fling(W, a, p.x, p.y, r.tackleThrow / Math.sqrt(a.mass) + r.tackleThrowMin, r.tackleUp);
        hitStop(W, W.feel.hitStop.tackleHit);
        continue;
      }
      // (WO20) Three touches: any touch from a defender hurts (a charging bumper's too: the same 1), unless
      // you're attacking. A hugger hurts instead of latching.
      if (touchHurts(W, a, pc.z)) {
        const charge = a.st === 'charge';
        if (charge) {
          a.st = 'stalk';
          a.cd = r.bumper.hitCooldown;
        }
        // (WO25) A shielder's touch from its front is its shove: it knocks you back harder.
        const shove = a.type === 'shielder' && shieldFaces(W, a, p.x, p.y);
        if (shove) W.emit({ type: 'shove', id: a.id, x: p.x, y: p.y });
        hurt(W, a, { charge, why: charge ? 'charged' : 'touched', ...(shove ? { knock: r.shielder.shove, up: r.shielder.shoveUp } : {}) });
        // (WO25) A mite that hurts you explodes, and the rest of its swarm flees.
        if (a.type === 'mite') miteStrikes(W, a);
        if (W.over) return;
        continue;
      }
      // (WO24) A bump, a nibble or a shove knocks spheres off a carrier.
      if (looseTouch(W, a)) continue;
      if (a.type === 'hugger' && !touchHurtsOn(W) && a.dizzy <= 0 && a.cd <= 0 && !a.leaving && p.phase !== 'tackle') {
        a.latched = true;
        W.physics.setGhost(a.body, true);
        a.tm = r.hugger.clingTime;
        a.popT = r.hugger.firstShake;
        cancelDashWindup(W);
        cancelShoot(W);
        W.emit({ type: 'hug', id: a.id, x: p.x, y: p.y });
        continue;
      }
      if (a.loot !== null && a.grace <= 0) {
        W.emit({ type: 'tag', id: a.id, x: a.x, y: a.y, z: a.z });
        daze(W, a, r.grabber.dropDizzy, null);
        fling(W, a, p.x, p.y, r.grabber.dropThrow, r.grabber.dropUp);
      }
      // (WO20) On the pitch's three touches (WO25: and the arena's) the touch rule above has already judged a charge.
      if (a.st === 'charge' && p.safe <= 0 && !touchHurtsOn(W)) {
        a.st = 'stalk';
        a.cd = r.bumper.hitCooldown;
        hurt(W, a);
        if (W.over) return;
      }
    }
  }
}

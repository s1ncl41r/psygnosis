// Shared rule effects used by the player, defenders and the bank: scatter, dizzy, throws, the slam wave,
// being hit, and hit-stop. Plain sim code: it changes sim data and physics bodies and emits events.

import { findBlock, loosen, stackSpot } from './loot.js';
import { owns } from './owned.js';

const DEG = Math.PI / 180;

// Freeze the sim for this many seconds (counted in whole steps), keeping the longest freeze asked for.
export function hitStop(W, seconds) {
  W.hitStopSteps = Math.max(W.hitStopSteps, Math.round(seconds * W.feel.simHz));
}

// The top n blocks leave the stack, thrown outward and upward. Every second one expires.
export function scatter(W, n) {
  let k = 0;
  while (k < n && W.chain.length) {
    const i = W.chain.length - 1;
    const b = findBlock(W, W.chain[i]);
    const from = stackSpot(W, i);
    W.chain.pop();
    loosen(W, b, W.rules.scatterSpeed, k % 2 === 1, from);
    k++;
  }
  if (k) W.emit({ type: 'scatter', n: k, x: W.player.x, y: W.player.y });
  return k;
}

// (WO21) A charged jump being charged is lost (nothing was spent: stamina is paid on release).
export function cancelCharge(W) {
  const p = W.player;
  if (!p.charging) return;
  p.charging = false;
  p.charge = 0;
  W.emit({ type: 'chargeLost', x: p.x, y: p.y });
}

// (WO13) Anything that knocks the player about ends a dash wind-up early: no tackle, no stamina back.
// (WO21) And loses a charged jump being charged (a hit, a swat, a hugger latching on).
export function cancelDashWindup(W) {
  const p = W.player;
  cancelCharge(W);
  if (p.phase !== 'windup') return;
  p.phase = 'none';
  p.phaseLeft = 0;
  W.emit({ type: 'dashCancel', x: p.x, y: p.y });
}

// (WO25) A hit, a swat or a hugger latching on loses a shot's aim (nothing spent: 'shootLost') and knocks the
// player out of a shot's flight (it's no longer a shot: no catch, no miss).
export function cancelShoot(W) {
  const p = W.player;
  if (p.aim) {
    p.aim = null;
    W.emit({ type: 'shootLost', x: p.x, y: p.y });
  }
  p.shot = null;
}

export function findDefender(W, id) {
  return W.defenders.find((d) => d.id === id) ?? null;
}

// Dizzy: stop steering, tumble freely under physics. tumble(false) hops it upright again.
export function tumble(W, d, on) {
  const { physics, rules, feel } = W;
  physics.lockRotations(d.body, !on);
  physics.setDamping(d.body, on ? rules.dizzy.damping : rules.defenderDamping);
  if (on) {
    const s = rules.dizzy.spin * feel.chaos;
    const rng = W.rngDefenders;
    physics.setSpin(d.body, rng.range(-s, s), rng.range(-s, s), rng.range(-s, s));
  } else if (d.z < d.r + rules.groundSteerHeight) {
    physics.setVel(d.body, d.vx, d.vy, rules.dizzy.hopUp);
  }
}

export function unlatch(W, d) {
  d.latched = false;
  W.physics.setGhost(d.body, false);
  d.cd = W.rules.hugger.afterCling;
}

// A grabber lets go of its block (and its second one, with the greedy-grabbers twist, WO9).
export function dropLoot(W, d) {
  if (d.loot === null) return;
  const ids = [d.loot, d.loot2 ?? null];
  d.loot = null;
  d.loot2 = null;
  d.exit = null;
  let n = 0;
  for (const id of ids) {
    const b = id === null ? null : findBlock(W, id);
    if (!b) continue;
    loosen(W, b, W.rules.dropSpeed, false, [d.x, d.y, d.z + d.r + W.rules.grabber.carryLift]);
    n++;
  }
  if (n) W.emit({ type: 'drop', x: d.x, y: d.y, reason: 'grabber', n });
}

// (WO24) A mite or a splitling knocked down pops for good: marked here, taken off the court at the start of the
// next defender update (removing it now would upset the loops that are dazing things).
export function pop(W, d) {
  if (d.popped) return;
  d.popped = true;
  W.stats.popped++;
  W.emit({ type: d.type === 'mite' ? 'mitePop' : 'splitlingPop', id: d.id, x: d.x, y: d.y, z: d.z });
}

// (WO24) Whether (x, y) is in front of shielder d, inside its shield's arc (false for anything else, or a dizzy one).
export function shieldFaces(W, d, x, y) {
  if (d.type !== 'shielder' || d.dizzy > 0) return false;
  const a = Math.atan2(y - d.y, x - d.x) - d.yaw;
  return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) <= (W.rules.shielder.shieldArc * DEG) / 2;
}

// (WO24) A shielder blocks a hit from the front: it isn't dazed, and the player (when bounce) is bounced back
// (a dash ends). Emits 'blocked'.
export function block(W, d, bounce = true) {
  const S = W.rules.shielder;
  const p = W.player;
  if (bounce) {
    const dx = p.x - d.x;
    const dy = p.y - d.y;
    const m = Math.hypot(dx, dy) || 1;
    p.vx = (dx / m) * S.bounce;
    p.vy = (dy / m) * S.bounce;
    if (p.phase === 'tackle' || p.phase === 'slide') {
      p.phase = 'none';
      p.phaseLeft = 0;
    }
    W.physics.setVel(p.body, p.vx, p.vy, p.vz);
  }
  W.stats.blocked++;
  hitStop(W, W.feel.hitStop.blocked);
  W.emit({ type: 'blocked', id: d.id, x: d.x, y: d.y, z: d.z });
}

// (WO24) n spheres knocked off the top of what the player carries, popping out nearby at up to speed (a splitter's
// bump, a mite's nibble, a shielder's shove). by: the defender. why: the event's type ('bump', 'nibble', 'shove').
export function knockLoose(W, n, speed, by, why) {
  const p = W.player;
  let k = 0;
  while (k < n && W.chain.length) {
    const i = W.chain.length - 1;
    const b = findBlock(W, W.chain[i]);
    const from = stackSpot(W, i);
    W.chain.pop();
    loosen(W, b, speed, false, from);
    k++;
  }
  W.stats.knocked += k;
  W.emit({ type: why, id: by.id, kind: by.type, n: k, x: p.x, y: p.y, z: p.z + p.radius });
  return k;
}

// Make a defender dizzy for at least t seconds. word: what the floating word says (an i18n id suffix).
// (WO24) A mite or a splitling pops instead; a splitter starts to split (its seam glows for splitDelay first).
// wave: (WO27) dazed by a dunk, bank or slam wave; only said in the event (the clay look splats it), no rule reads it.
export function daze(W, d, t, word, wave = false) {
  if (d.type === 'mite' || d.type === 'splitling') {
    pop(W, d);
    return;
  }
  if (d.type === 'splitter' && !(d.splitT > 0)) {
    d.splitT = W.rules.splitter.splitDelay;
    W.emit({ type: 'splitWarn', id: d.id, x: d.x, y: d.y, z: d.z });
  }
  if (d.latched) unlatch(W, d);
  if (d.dizzy <= 0) tumble(W, d, true);
  d.dizzy = Math.max(d.dizzy, t);
  d.st = 'stalk';
  d.cd = W.rules.dizzy.afterCooldown;
  dropLoot(W, d);
  W.emit({ type: 'dizzy', id: d.id, word: word ?? null, wave, x: d.x, y: d.y, z: d.z });
}

// Throw a defender away from a point (fx, fy) at horiz speed, and up (scaled by chaos).
export function fling(W, d, fx, fy, horiz, up) {
  const dx = d.x - fx;
  const dy = d.y - fy;
  const m = Math.hypot(dx, dy) || 1;
  const vz = up * (0.3 + 0.7 * W.feel.chaos);
  d.vx = (dx / m) * horiz;
  d.vy = (dy / m) * horiz;
  d.vz = vz;
  W.physics.setVel(d.body, d.vx, d.vy, vz);
}

// A clinging hugger is moved off the player before being thrown.
function peel(W, d, x, y) {
  const rng = W.rngDefenders;
  const { peelJitter, peelHeight } = W.rules.hugger;
  const nx = x + rng.range(-peelJitter, peelJitter);
  const ny = y + rng.range(-peelJitter, peelJitter);
  W.physics.setPos(d.body, nx, ny, peelHeight);
  d.x = nx; d.y = ny; d.z = peelHeight;
}

// Slam landing: everything within rules.slamWave is thrown outward and upward.
// opts (WO14, the giant's fist): { radius, magnet: false to ignore Magnet slam, hitStop: seconds }.
export function wave(W, x, y, opts = {}) {
  const r = W.rules;
  const chaos = W.feel.chaos;
  const radius = opts.radius ?? r.slamWave;
  hitStop(W, opts.hitStop ?? W.feel.hitStop.slamLand);
  const p = W.player;
  for (const d of W.defenders) {
    // A hugger clinging on is wherever the player is.
    const [dx, dy] = d.latched ? [p.x, p.y] : [d.x, d.y];
    if (Math.hypot(dx - x, dy - y) >= radius) continue;
    // (WO24) A shielder facing the wave blocks it (the player is bounced off if close enough to touch the shield).
    if (Math.hypot(d.x - x, d.y - y) > d.r && shieldFaces(W, d, x, y)) {
      block(W, d, Math.hypot(p.x - d.x, p.y - d.y) < radius);
      continue;
    }
    if (d.latched) peel(W, d, p.x, p.y);
    daze(W, d, r.slamDizzy, 'oof', true);
    fling(W, d, x, y, r.slamThrow / Math.sqrt(d.mass), r.slamUp);
  }
  const kick = (thing) => {
    const dx = thing.x - x;
    const dy = thing.y - y;
    const m = Math.hypot(dx, dy) || 1;
    if (m >= radius) return;
    const v = W.physics.read(thing.body);
    W.physics.setVel(thing.body, v.vx + (dx / m) * r.slamKick, v.vy + (dy / m) * r.slamKick, v.vz + r.slamKickUp * chaos);
  };
  // Magnet slam (bought at home, WO8): loose blocks in the wave are pulled toward the player instead.
  const magnet = opts.magnet !== false && owns(W, 'magnetSlam');
  const pull = (b) => {
    const dx = x - b.x;
    const dy = y - b.y;
    const m = Math.hypot(dx, dy);
    if (m >= radius || m === 0) return;
    const M = r.shop.magnetSlam;
    W.physics.setVel(b.body, (dx / m) * M.pull, (dy / m) * M.pull, M.pullUp);
  };
  if (magnet) W.emit({ type: 'magnet', x, y });
  for (const b of W.blocks) if (b.body !== null) (magnet ? pull : kick)(b);
  for (const q of W.props) if (!q.fixed) kick(q);
}

// Something hits the player: a bumper's charge, (WO14) the giant's fist, or (WO20) any touch on the pitch's three
// touches. src: { id, x, y } (a defender also has type; a bumper has lastWindup, its tell). opts: { damage, knock,
// up, why, charge } (defaults: a bumper's charge). charge: (WO20) whether it was a bumper's charge (the hit event
// says so, so the tell check can tell a charge from your own walk into an idle bumper).
export function hurt(W, src, opts = {}) {
  const r = W.rules;
  const p = W.player;
  const d = src;
  const carried = W.chain.length;
  // Health counts in the loop ('run') and in endless; never in the sandbox.
  const counts = W.mode !== 'sandbox';
  if (counts) W.hp -= opts.damage ?? r.hitDamage;
  W.stats.hits++;
  p.safe = r.hitSafe;
  W.onTouch(d);
  hitStop(W, W.feel.hitStop.hit);
  // Stack armour (WO9): a hit scatters fewer blocks, never below minScatter.
  const A = r.shop.stackArmour;
  const lost = scatter(W, owns(W, 'stackArmour') ? Math.max(A.minScatter, r.hitScatter - A.scatterLess) : r.hitScatter);
  const dx = p.x - d.x;
  const dy = p.y - d.y;
  const m = Math.hypot(dx, dy) || 1;
  const knock = opts.knock ?? r.hitKnock;
  p.vx = (dx / m) * knock;
  p.vy = (dy / m) * knock;
  p.vz = (opts.up ?? r.hitUp) * (0.3 + 0.7 * W.feel.chaos);
  p.grounded = false;
  p.planting = false;
  p.airDashLeft = 0;
  cancelDashWindup(W);
  cancelShoot(W);
  W.physics.setVel(p.body, p.vx, p.vy, p.vz);
  W.emit({ type: 'hit', by: d.id, kind: d.type ?? null, charge: opts.charge ?? true, windup: d.lastWindup ?? null, lost, carried, x: p.x, y: p.y });
  if (counts && W.hp <= 0) W.endRun(opts.why ?? 'charged', carried, d);
}

// (WO20) A Leaper's swat on the pitch's three touches costs a touch too (the swat itself has knocked the player
// down and scattered its spheres): health, the safe window, a hit event; the third is out.
export function swatTouch(W, d) {
  const r = W.rules;
  const p = W.player;
  const carried = W.chain.length;
  W.hp -= r.hitDamage;
  W.stats.hits++;
  p.safe = r.hitSafe;
  W.onTouch(d);
  W.emit({ type: 'hit', by: d.id, kind: d.type, charge: false, swat: true, windup: null, lost: 0, carried, x: p.x, y: p.y });
  if (W.hp <= 0) W.endRun('swatted', carried, d);
}

// (WO12) A leaping Leaper swats the player out of the air: driven down, knocked away, the top blocks scatter,
// no double jump or air dash until landing. No health is lost (only the bumper costs health).
export function swat(W, d) {
  const L = W.rules.leaper;
  const p = W.player;
  const dx = p.x - d.x;
  const dy = p.y - d.y;
  const m = Math.hypot(dx, dy) || 1;
  p.vx = (dx / m) * L.swatKnock;
  p.vy = (dy / m) * L.swatKnock;
  p.vz = Math.min(p.vz, -L.swatDown);
  p.jumping = false;
  p.airDashLeft = 0;
  p.swatted = true;
  p.leaperSafe = L.swatSafe;
  cancelDashWindup(W);
  cancelShoot(W);
  W.physics.setVel(p.body, p.vx, p.vy, p.vz);
  const blocks = scatter(W, L.swatBlocks);
  W.stats.swatted++;
  W.stats.swatBlocks += blocks;
  hitStop(W, W.feel.hitStop.swat);
  W.emit({ type: 'swat', by: d.id, x: p.x, y: p.y, z: p.z, blocks });
}

export { peel };

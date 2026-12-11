// Pickups (WO16): occasional things on the court you touch to take. Never spheres (spheres are loot).
// rules.pickups holds every number. They spawn in the run's play phase and in the sandbox, from their own seeded
// stream (W.rngPickups); none during the pick. A pickup is plain data with no physics body: it floats.
//
// Kinds: health (+1 health), stamina (full, and moves cost none for a while), magnet (pulls spheres in), moon
// (less gravity), bowling (touching a defender throws it), freeze (defenders slowed). The timed ones run in
// W.effects (kind -> seconds left); taking the same kind again restarts its time; different ones run together.
//
// Events: { type: 'pickupSpawn', id, kind, x, y }, { type: 'pickupTaken', kind, x, y, z },
// { type: 'pickupGone', kind, x, y }, { type: 'effectEnd', kind }.

import { insideBy, randomSpot } from './court.js';
import { suddenOn } from './owned.js';

export const PICKUP_KINDS = ['health', 'stamina', 'magnet', 'moon', 'bowling', 'freeze'];

// A fresh pickup state for a world (and for each round).
export function resetPickupClock(W) {
  W.pickupT = W.rules.pickups.first;
}

function weightedKind(W) {
  const P = W.rules.pickups;
  // (WO20) No health on the pitch's three touches: every attempt starts full, and touches are the whole test.
  const noHealth = W.hp >= W.maxHp || suddenOn(W);
  const kinds = PICKUP_KINDS.filter((k) => (P.weights[k] ?? 0) > 0 && !(k === 'health' && noHealth));
  const total = kinds.reduce((n, k) => n + P.weights[k], 0);
  if (total <= 0) return null;
  let roll = W.rngPickups.range(0, total);
  for (const k of kinds) {
    roll -= P.weights[k];
    if (roll < 0) return k;
  }
  return kinds[kinds.length - 1];
}

// A spot on the court away from the edge, the holes and the player (seeded; the last try is used if none fits).
function spot(W) {
  const P = W.rules.pickups;
  const p = W.player;
  let x = 0;
  let y = 0;
  for (let n = 0; n < P.placeTries; n++) {
    [x, y] = randomSpot(W.court, W.rngPickups, P.edgeMargin);
    const nearHole = W.holes.some((h) => Math.hypot(x - h.x, y - h.y) < W.rules.lootAvoidBank);
    const nearPlayer = Math.hypot(x - p.x, y - p.y) < P.minFromPlayer;
    if (!nearHole && !nearPlayer) break;
  }
  return [x, y];
}

export function spawnPickup(W, kind, at) {
  const P = W.rules.pickups;
  const [x, y] = at ?? spot(W);
  const q = { id: W.nextId++, kind, x, y, z: P.float, life: P.life };
  W.pickups.push(q);
  W.emit({ type: 'pickupSpawn', id: q.id, kind, x, y });
  return q;
}

// The sandbox's "Drop a pickup": the next kind in rules.pickups.order, dropAt in front of the player (pulled
// back toward the centre if that's off the court).
export function dropPickup(W) {
  const P = W.rules.pickups;
  const kind = P.order[W.pickupSeq % P.order.length];
  W.pickupSeq++;
  const p = W.player;
  let x = p.x + Math.cos(p.facing) * P.dropAt;
  let y = p.y + Math.sin(p.facing) * P.dropAt;
  if (insideBy(W.court, x, y) < P.edgeMargin) {
    x = p.x - Math.cos(p.facing) * P.dropAt;
    y = p.y - Math.sin(p.facing) * P.dropAt;
  }
  return spawnPickup(W, kind, [x, y]);
}

function take(W, q) {
  const P = W.rules.pickups;
  const p = W.player;
  const k = q.kind;
  if (k === 'health') W.hp = Math.min(W.maxHp, W.hp + P.health.heal);
  else if (k === 'stamina') {
    p.stamina = W.feel.stamina.max;
    W.effects.stamina = P.stamina.free;
  } else W.effects[k] = P[k].time;
  W.stats.pickups[k] = (W.stats.pickups[k] ?? 0) + 1;
  W.emit({ type: 'pickupTaken', kind: k, x: q.x, y: q.y, z: q.z });
}

// The magnet: ground and loose spheres in range drift toward the player (decoys aren't loot: left alone).
function magnet(W) {
  const M = W.rules.pickups.magnet;
  const p = W.player;
  for (const b of W.blocks) {
    if (b.body === null || b.decoy || (b.state !== 'ground' && b.state !== 'loose')) continue;
    const dx = p.x - b.x;
    const dy = p.y - b.y;
    const m = Math.hypot(dx, dy);
    if (m >= M.range || m < 1e-6) continue;
    const v = W.physics.read(b.body);
    W.physics.setVel(b.body, (dx / m) * M.pull, (dy / m) * M.pull, v.vz);
  }
}

// Each step. spawning: whether new pickups may appear (the run's play phase, or the sandbox, off the empty court).
export function updatePickups(W, spawning) {
  const P = W.rules.pickups;
  const dt = W.dt;
  for (const k of Object.keys(W.effects)) {
    W.effects[k] -= dt;
    if (W.effects[k] <= 0) {
      delete W.effects[k];
      W.emit({ type: 'effectEnd', kind: k });
    }
  }
  if (W.effects.magnet > 0) magnet(W);

  const p = W.player;
  const pc = { x: p.x, y: p.y, z: p.z + p.radius };
  for (let i = W.pickups.length - 1; i >= 0; i--) {
    const q = W.pickups[i];
    q.life -= dt;
    if (Math.hypot(q.x - pc.x, q.y - pc.y, q.z - pc.z) < P.radius + p.radius) {
      W.pickups.splice(i, 1);
      take(W, q);
      continue;
    }
    if (q.life <= 0) {
      W.pickups.splice(i, 1);
      W.emit({ type: 'pickupGone', kind: q.kind, x: q.x, y: q.y });
    }
  }

  if (!spawning) return;
  W.pickupT -= dt;
  if (W.pickupT > 0) return;
  W.pickupT = W.rngPickups.range(P.every[0], P.every[1]);
  if (W.pickups.length >= P.max) return;
  const kind = weightedKind(W);
  if (kind) spawnPickup(W, kind);
}

// The end of a round: every pickup on the court vanishes and every effect ends.
export function clearPickups(W) {
  for (const q of W.pickups) W.emit({ type: 'pickupGone', kind: q.kind, x: q.x, y: q.y });
  W.pickups.length = 0;
  for (const k of Object.keys(W.effects)) W.emit({ type: 'effectEnd', kind: k });
  W.effects = {};
  resetPickupClock(W);
}

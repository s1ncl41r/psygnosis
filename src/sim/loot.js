// Loot: spawning, carrying, scatter, expiry, pickups and replacement. (In code a piece of loot is still a
// "block"; since WO16 it is a glass sphere, a ball of rules.lootRadius.)
// A block is plain data; while on the court it also has a physics body. Carried and stolen blocks have none:
// what's carried is an ordered list of block ids (W.chain). With rules.carryShow 'inside' (WO16) the carried
// spheres are inside the player; 'stack' (shelved) drew them as a swaying tower on its head.
//
// Block states: 'ground' (on the court, pickable), 'loose' (scattered: briefly unpickable, may expire),
// 'carried' (in W.chain), 'stolen' (held by a grabber).

import { insideBy, randomSpot } from './court.js';

// The exit spots on the rim, worked out once when the world is made.
export function exits(W) {
  return W.exits;
}

export function findBlock(W, id) {
  return W.blocks.find((b) => b.id === id) ?? null;
}

// (WO16) The loot's half-height above the floor at rest: the sphere's radius (the shelved box's half-size).
export const lootHalfHeight = (r) => r.lootRadius;

function addBody(W, b, x, y, z, spin) {
  const r = W.rules;
  // (WO16) A ball; the shelved box was addBox({ half: [lootHalf x 3], angDamping: lootDamping }).
  b.body = W.physics.addBall({
    x, y, z,
    r: r.lootRadius,
    mass: r.lootMass,
    damping: r.lootDamping,
    angDamping: r.lootRollDamping,
    spin,
  });
  b.x = b.prevX = x;
  b.y = b.prevY = y;
  b.z = b.prevZ = z;
}

export function removeBody(W, b) {
  if (b.body !== null) W.physics.remove(b.body);
  b.body = null;
}

// A new block drops in from a height and tumbles to rest, away from the bank and the exits.
// at: optional [x, y] (checks and commands); otherwise a seeded random spot.
export function spawnBlock(W, at) {
  const r = W.rules;
  if (W.blocks.length >= r.maxBlocks) return null;
  const rng = W.rngLoot;
  const ex = exits(W);
  let x;
  let y;
  // (WO19) On the pitch spheres lie between pitch.loot.from and .to along it, edge from the side walls, away from
  // the goal; on the round court, anywhere away from the centre.
  // (WO20) Three touches and one score scatters its own way (rules.sudden.loot).
  const L = W.match?.sudden ? r.sudden.loot : r.pitch.loot;
  const pitch = W.mode === 'pitch';
  const place = pitch
    ? () => [rng.range(L.from, L.to), rng.range(-W.court.halfD + L.edge, W.court.halfD - L.edge)]
    : () => randomSpot(W.court, rng, r.lootEdgeMargin);
  // (WO21) Downward: kept off the eye.
  const hole = pitch || W.mode === 'down' ? W.holes[0] : { x: 0, y: 0 };
  if (at) {
    [x, y] = at;
  } else {
    let n = 0;
    do {
      [x, y] = place();
      n++;
    } while (
      n < r.lootPlaceTries &&
      (Math.hypot(x - hole.x, y - hole.y) < r.lootAvoidBank || ex.some((e) => Math.hypot(x - e[0], y - e[1]) < r.lootAvoidExit))
    );
  }
  const z = at && at.length > 2 ? at[2] : rng.range(r.lootDropHeight[0], r.lootDropHeight[1]);
  const s = r.lootSpin;
  const b = {
    id: W.nextId++,
    state: 'ground',
    body: null,
    x, y, z, prevX: x, prevY: y, prevZ: z,
    q: [0, 0, 0, 1],
    noPick: 0,
    ttl: Infinity,
    holder: null,
    decoy: false,
  };
  addBody(W, b, x, y, z, [rng.range(-s, s), rng.range(-s, s), rng.range(-s, s)]);
  W.blocks.push(b);
  return b;
}

// (WO9) A decoy block (bought at home): dropped at a loot spot like a real block. Grabbers go for decoys first
// and pop when they take one (src/sim/defenders/grabber.js); the player can't pick one up; never replaced.
export function spawnDecoy(W) {
  const b = spawnBlock(W);
  if (b) b.decoy = true;
  return b;
}

// Where the i-th carried block is (it has no body while carried), so scatter, swats, steals and banks send it
// out from there. (WO16) carryShow 'inside': the player's centre for every i. The shelved 'stack' put it on the
// head tower: [p.x, p.y, p.z + p.radius + stackStart + i x stackStep].
export function stackSpot(W, i) {
  const p = W.player;
  const r = W.rules;
  if (r.carryShow === 'stack') return [p.x, p.y, p.z + p.radius + r.stackStart + i * r.stackStep];
  return [p.x, p.y, p.z + p.radius];
}

// Throw a block back onto the court: outward and upward, briefly unpickable, maybe expiring.
export function loosen(W, b, speed, expires, from) {
  const r = W.rules;
  const rng = W.rngScatter;
  const [x, y, z] = from;
  removeBody(W, b);
  const s = r.scatterSpin;
  addBody(W, b, x, y, Math.max(lootHalfHeight(r) + r.scatterMinLift, z), [rng.range(-s, s), rng.range(-s, s), rng.range(-s, s)]);
  const a = rng.range(0, Math.PI * 2);
  const v = rng.range(speed * 0.4, speed);
  const up = rng.range(r.scatterUp[0], r.scatterUp[1]) * (0.4 + 0.6 * W.feel.chaos);
  W.physics.setVel(b.body, Math.cos(a) * v, Math.sin(a) * v, up);
  b.state = 'loose';
  b.holder = null;
  b.noPick = r.scatterNoPickup;
  b.ttl = expires ? r.scatterExpire : Infinity;
}

export function removeBlock(W, b) {
  removeBody(W, b);
  const i = W.blocks.indexOf(b);
  if (i >= 0) W.blocks.splice(i, 1);
  const c = W.chain.indexOf(b.id);
  if (c >= 0) W.chain.splice(c, 1);
}

// A block lost for good is replaced after rules.lootRespawn seconds.
export function lostForGood(W, b, why) {
  W.emit({ type: why, x: b.x, y: b.y, z: b.z });
  removeBlock(W, b);
  if (W.options.respawn) W.respawn.push(W.rules.lootRespawn);
}

// Copy body positions into block data (after the physics step).
export function settleBlocks(W) {
  for (const b of W.blocks) {
    b.prevX = b.x;
    b.prevY = b.y;
    b.prevZ = b.z;
    if (b.body === null) continue;
    const s = W.physics.read(b.body);
    b.x = s.x; b.y = s.y; b.z = s.z;
    b.q[0] = s.q[0]; b.q[1] = s.q[1]; b.q[2] = s.q[2]; b.q[3] = s.q[3];
  }
}

// (WO16) A sphere rolling on the floor loses rules.lootRollDrag speed per second and stops dead below it; its
// spin is kept matched to its speed (rolling, not skidding), so floor friction doesn't spin it back up.
function rollDrag(W, b) {
  const r = W.rules;
  if (b.z > r.lootRadius + r.lootRollContact) return;
  const v = W.physics.read(b.body);
  const vx = v.vx;
  const vy = v.vy;
  const vz = v.vz;
  const speed = Math.hypot(vx, vy);
  if (speed === 0) return;
  const k = Math.max(0, speed - r.lootRollDrag * W.dt) / speed;
  W.physics.setVel(b.body, vx * k, vy * k, vz);
  W.physics.setSpin(b.body, (-vy * k) / r.lootRadius, (vx * k) / r.lootRadius, 0);
}

// Timers, things off the court, pickups, replacements.
export function updateLoot(W) {
  const r = W.rules;
  const p = W.player;
  const dt = W.dt;
  const pcz = p.z + p.radius;
  for (let i = W.blocks.length - 1; i >= 0; i--) {
    const b = W.blocks[i];
    if (b.body !== null) {
      putBack(W, b);
      rollDrag(W, b);
    }
    if (b.state === 'loose') {
      b.noPick -= dt;
      b.ttl -= dt;
      if (b.ttl <= 0) {
        W.stats.expired++;
        lostForGood(W, b, 'expire');
        continue;
      }
    }
    const pickable = !b.decoy && (b.state === 'ground' || (b.state === 'loose' && b.noPick <= 0));
    if (pickable && Math.hypot(b.x - p.x, b.y - p.y) < r.pickupRadius && b.z < r.pickupMaxHeight && pcz < r.pickupMaxHeight) {
      removeBody(W, b);
      b.state = 'carried';
      b.ttl = Infinity;
      W.chain.push(b.id);
      W.stats.tallestStack = Math.max(W.stats.tallestStack, W.chain.length);
      W.emit({ type: 'pickup', n: W.chain.length - 1, id: b.id, x: b.x, y: b.y, z: b.z });
    }
  }
  for (let i = W.respawn.length - 1; i >= 0; i--) {
    W.respawn[i] -= dt;
    if (W.respawn[i] <= 0) {
      W.respawn.splice(i, 1);
      spawnBlock(W);
    }
  }
}

// Anything that ends up outside the court or below the floor is put back inside.
// (WO21) Not on Downward's open floors: what falls off is gone (src/sim/down.js decides).
export function putBack(W, thing) {
  const r = W.rules;
  if (W.court.open) return;
  if (thing.z > r.outOfBoundsDepth && insideBy(W.court, thing.x, thing.y) > -r.outOfBoundsMargin) return;
  const rng = W.rngLoot;
  const x = rng.range(-r.resetArea, r.resetArea);
  const y = rng.range(-r.resetArea, r.resetArea);
  W.physics.setPos(thing.body, x, y, r.resetHeight);
  W.physics.setVel(thing.body, 0, 0, 0);
  thing.x = x; thing.y = y; thing.z = r.resetHeight;
}

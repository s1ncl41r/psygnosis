// Downward (WO21, a test): each floor is an arena; dunk through it to fall to the next.
//
// A floor is a disc of square tiles (each its own fixed collider) with an open edge and a void below. It has an
// eye (the target: a slam in it with enough power breaks the floor), a strength, spheres and creatures. Only two
// floors exist at once: the one you're on and the one below it.
//
// The floating origin: the floor you're on always has its top at sim z = 0, and the one below at -gap. When you
// land on the one below, every body moves up by gap (physics.shiftAll), so every rule that measures height from
// z = 0 (dunk heights, slam heights, pickups, creatures' ground checks) keeps working. W.down.floor counts floors
// (the one you're on); floor k's true top is at -k x gap, which is what the renderer draws (W.down.shifts says by
// how much the origin has moved).
//
// Power: a slam's power is n x (1 + heightPer x peak), n the spheres carried, peak the jump's highest point.
//   - A slam inside the eye with power >= the floor's strength is a breakthrough: the tiles round it break, the
//     spheres are spent, the score adds the power, the wave (WO17's dunk wave for that load) knocks everyone flat.
//   - Any other slam with spheres carried is a bomb: the spheres are spent as the same wave, where you land.
//   - A slam with nothing carried is the normal slam wave (src/sim/actions.js).
// Plain sim code: seeded streams only, no renderer imports.

import { randomSpot, insideBy } from './court.js';
import { daze, fling, hitStop, hurt, peel } from './actions.js';
import { findBlock, removeBlock, spawnBlock } from './loot.js';
import { removeDefender, spawnDefender } from './defenders/index.js';
import { clearPickups } from './pickups.js';

// A floor's strength, spheres and creatures (k counts from 1).
export const floorStrength = (rules, k) => rules.down.strength.first + rules.down.strength.per * (k - 1);
const floorLoot = (rules, k) => rules.down.loot.first + rules.down.loot.per * (k - 1);
const floorCreatures = (rules, k) => rules.down.creatures.first + rules.down.creatures.per * (k - 1);

// A slam's power now: n spheres carried, peak the jump's highest point.
export function slamPower(rules, n, peak) {
  return n * (1 + rules.down.heightPer * Math.max(0, peak));
}

// Build floor k with its top at sim z: its tiles and its eye (seeded, at least eye.inset from the edge).
function buildFloor(W, k, z) {
  const D = W.rules.down;
  const th = W.feel.floorThickness;
  const tiles = [];
  const n = Math.ceil(D.radius / D.tile);
  for (let i = -n; i < n; i++) {
    for (let j = -n; j < n; j++) {
      const x = (i + 0.5) * D.tile;
      const y = (j + 0.5) * D.tile;
      if (Math.hypot(x, y) > D.radius) continue;
      const body = W.physics.addBox({ fixed: true, x, y, z: z - th / 2, half: [D.tile / 2, D.tile / 2, th / 2] });
      tiles.push({ x, y, body, alive: true });
    }
  }
  const [ex, ey] = randomSpot(W.court, W.rngDown, D.eye.inset);
  // version: bumped whenever a tile breaks, so the renderer knows to redraw the floor.
  return { k, z, tiles, eye: { x: ex, y: ey, r: D.eye.r }, strength: floorStrength(W.rules, k), version: 0 };
}

function removeFloor(W, F) {
  for (const t of F.tiles) if (t.alive) W.physics.remove(t.body);
  F.tiles.length = 0;
}

// The floor you've just arrived on gets its spheres and creatures: spheres anywhere (seeded, off the eye), creatures
// from rules.spawnOrder in turn, away from where you landed.
function populate(W) {
  const D = W.rules.down;
  const k = W.down.floor;
  const p = W.player;
  for (let i = 0; i < floorLoot(W.rules, k); i++) {
    const [x, y] = randomSpot(W.court, W.rngLoot, D.loot.edge);
    spawnBlock(W, [x, y]);
  }
  const C = D.creatures;
  for (let i = 0; i < floorCreatures(W.rules, k); i++) {
    let at = [0, 0];
    for (let n = 0; n < C.tries; n++) {
      at = randomSpot(W.court, W.rngDefenders, C.margin);
      if (Math.hypot(at[0] - p.x, at[1] - p.y) >= C.awayFrom) break;
    }
    spawnDefender(W, undefined, at);
  }
}

// The current floor's eye is the hole the defence guards (src/sim/defenders/defence.js reads W.holes).
function useEye(W) {
  const e = W.down.floors[0].eye;
  W.holes = [{ x: e.x, y: e.y, r: e.r, main: true }];
}

// Called by createWorld in mode 'down': floor 1 (populated unless on a check's empty court) and floor 2 below it.
export function initDown(W, populateIt) {
  W.down = { floor: 1, shifts: 0, floors: [], best: 0 };
  W.down.floors.push(buildFloor(W, 1, 0));
  W.down.floors.push(buildFloor(W, 2, -W.rules.down.gap));
  useEye(W);
  W.stats.floor = 1;
  if (populateIt) populate(W);
  W.onSlamLand = (x, y) => downSlam(W, x, y);
}

// WO17's dunk wave for a load of n, centred at (x, y): its reach grows with n, and so do the daze and the throw.
// Returns the reach.
function loadWave(W, x, y, n) {
  const r = W.rules;
  const R = r.rift;
  const p = W.player;
  const reach = Math.min(R.waveMax, R.waveBase + R.wavePer * n);
  const dizzy = r.bankDizzy * (1 + R.dazePer * n);
  for (const d of W.defenders.slice()) {
    const m = Math.hypot(d.x - x, d.y - y);
    const clinging = d.latched;
    if (!clinging && m >= reach) continue;
    if (clinging) peel(W, d, p.x, p.y);
    daze(W, d, dizzy, null);
    const horiz = (clinging ? r.bankThrowLatched : r.bankThrow * (1 - m / reach) + r.bankThrowMin) * r.dunkThrowScale;
    fling(W, d, x, y, horiz, r.dunkUp);
  }
  return reach;
}

// The spheres carried are spent (they were the charge).
function spend(W) {
  for (const id of W.chain.slice()) {
    const b = findBlock(W, id);
    if (b) removeBlock(W, b);
  }
  W.chain.length = 0;
}

// A slam landed at (x, y). True if Downward handled it (spheres were carried); false for the normal slam wave.
function downSlam(W, x, y) {
  const n = W.chain.length;
  if (n === 0) return false;
  const r = W.rules;
  const D = r.down;
  const F = W.down.floors[0];
  const peak = W.player.peak;
  const power = slamPower(r, n, peak);
  const shown = Math.round(power * 10) / 10;
  const s = W.stats;
  s.bestPower = Math.max(s.bestPower, shown);
  const inEye = Math.hypot(x - F.eye.x, y - F.eye.y) < F.eye.r;
  const R = r.rift;
  const grow = 1 + R.feelPer * n;
  const big = n >= R.bigDunk;
  spend(W);
  if (inEye && power >= F.strength) {
    // A breakthrough: the tiles round the landing break; you, the debris and anything standing there fall.
    const radius = D.breakBase + D.breakPer * power;
    const broken = [];
    for (const t of F.tiles) {
      if (!t.alive || Math.hypot(t.x - x, t.y - y) > radius) continue;
      t.alive = false;
      W.physics.remove(t.body);
      broken.push([t.x, t.y]);
    }
    F.version++;
    W.score += Math.round(power);
    s.breakthroughs++;
    const reach = loadWave(W, x, y, n);
    hitStop(W, W.feel.hitStop.breakthrough);
    W.emit({ type: 'breakthrough', floor: W.down.floor, power: shown, n, peak, x, y, reach, radius, broken, grow, big });
    return true;
  }
  s.bombs++;
  const reach = loadWave(W, x, y, n);
  hitStop(W, W.feel.hitStop.bomb);
  W.emit({ type: 'bomb', power: shown, n, x, y, reach, grow, big, inEye, strength: F.strength });
  return true;
}

// Gone off the edge: below the current floor's top by rules.down.void and off the disc (or below the floor under
// it, wherever: nothing can be there).
function offEdge(W, t) {
  const D = W.rules.down;
  if (t.z < -(D.gap + D.void)) return true;
  return t.z < -D.void && insideBy(W.court, t.x, t.y) < 0;
}

// Arrived on the floor below: the origin moves up by gap, the old floor and what's left on it go, the new floor is
// populated, and the floor after it is built.
function arrive(W) {
  const D = W.rules.down;
  const gap = D.gap;
  const [old, next] = W.down.floors;
  // What's still on the old floor (or above it) goes, with a pop; what's falling through is kept.
  for (const d of W.defenders.slice()) {
    if (d.z <= -D.keepBelow) continue;
    W.emit({ type: 'vanish', x: d.x, y: d.y, z: d.z });
    removeDefender(W, d);
  }
  for (const b of W.blocks.slice()) {
    if (b.body === null || b.z <= -D.keepBelow) continue;
    W.emit({ type: 'vanish', x: b.x, y: b.y, z: b.z });
    removeBlock(W, b);
  }
  clearPickups(W);
  removeFloor(W, old);
  // Everything moves up by gap: the new floor's top is at z = 0.
  W.physics.shiftAll(gap);
  const p = W.player;
  p.z += gap;
  p.prevZ += gap;
  for (const list of [W.defenders, W.blocks, W.props]) {
    for (const t of list) {
      t.z += gap;
      t.prevZ += gap;
    }
  }
  next.z = 0;
  W.down.floor++;
  W.down.shifts++;
  W.down.floors = [next, buildFloor(W, W.down.floor + 1, -gap)];
  useEye(W);
  W.defence.posts.clear();
  // Creatures that fell with you land dizzy.
  for (const d of W.defenders) daze(W, d, D.landDaze, null);
  W.stats.floor = W.down.floor;
  populate(W);
  W.emit({ type: 'floorReached', floor: W.down.floor, x: p.x, y: p.y });
}

// Each step of play, after physics: knockouts, you off the edge, and arriving on the next floor.
export function updateDown(W) {
  const D = W.rules.down;
  const p = W.player;
  for (const d of W.defenders.slice()) {
    if (d.latched || !offEdge(W, d)) continue;
    W.stats.knockouts++;
    W.score += D.knockoutScore;
    W.emit({ type: 'knockout', id: d.id, kind: d.type, x: d.x, y: d.y, z: d.z });
    removeDefender(W, d);
  }
  for (const b of W.blocks.slice()) {
    if (b.body !== null && offEdge(W, b)) removeBlock(W, b);
  }
  if (offEdge(W, p)) {
    // Back at the centre, dropped from playerDrop up, and it costs 1 health (a hurt with no knock).
    W.physics.setPos(p.body, 0, 0, D.playerDrop + p.radius);
    W.physics.setVel(p.body, 0, 0, 0);
    p.x = p.prevX = 0;
    p.y = p.prevY = 0;
    p.z = p.prevZ = D.playerDrop;
    p.vx = p.vy = p.vz = 0;
    W.stats.fellOff++;
    hurt(W, { id: 0, x: 0, y: 0, type: null }, { knock: 0, up: 0, why: 'fell', charge: false });
    return;
  }
  if (p.grounded && p.z < -D.gap / 2) arrive(W);
}

// The snapshot's view of Downward: the floor, both floors' eyes and strengths, and how many tiles each has left.
export function downSnapshot(W) {
  const d = W.down;
  return {
    floor: d.floor,
    shifts: d.shifts,
    floors: d.floors.map((F) => ({
      k: F.k, z: F.z, eye: { ...F.eye }, strength: F.strength, version: F.version,
      tiles: F.tiles.filter((t) => t.alive).map((t) => [t.x, t.y]),
    })),
  };
}

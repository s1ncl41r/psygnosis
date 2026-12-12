// Defenders: spawning at the exits on the rim, the per-step update (dizzy, leaving, each type's state machine),
// and reading bodies back after physics. Each type's rules live in their own file.

import { dropLoot, tumble, unlatch } from '../actions.js';
import { exits, putBack } from '../loot.js';
import { updateBumper } from './bumper.js';
import { updateGrabber } from './grabber.js';
import { updateClinging, updateHugger } from './hugger.js';
import { updateLeaper } from './leaper.js';
import { updateSpitter } from './spitter.js';
import { splitClock, updateSplitter } from './splitter.js';
import { updateShielder } from './shielder.js';
import { swarmCentres, updateMite } from './swarm.js';
import { defenderSpeed, nearestExit, steer } from './common.js';
import { updateDefence } from './defence.js';
import { trampolineUnder } from '../props.js';
import { hasTwist } from '../owned.js';

// The types the sandbox spawns one of each (and that a spawn can name). (WO24) The four arena creatures join; a
// 'swarm' spawns rules.swarm.count mites. SUB_TYPES are made by others (a splitter's splitlings, a swarm's mites)
// and never spawned on their own.
export const DEFENDER_TYPES = ['bumper', 'grabber', 'hugger', 'leaper', 'spitter', 'splitter', 'shielder', 'swarm'];
export const SUB_TYPES = ['splitling', 'mite'];
// The state each type starts in (and the one that counts as "idle" for leaving when the heat drops).
const IDLE = { leaper: 'prowl' };
const idleState = (type) => IDLE[type] ?? 'stalk';
// (WO24) The types that never leave by an exit when the heat drops (they come and go their own way).
const STAYS = new Set(['splitling', 'mite']);

// (WO24) The defender cap and what counts toward it: one each, a swarm (all its mites) as rules.swarm.slots.
export const defenderCap = (W) => (W.mode === 'arena' ? W.rules.arena.maxDefenders : W.rules.maxDefenders);
export function slotsUsed(W, leavingToo = true) {
  const swarms = new Set();
  let n = 0;
  for (const d of W.defenders) {
    if (d.popped || (!leavingToo && d.leaving)) continue;
    if (d.type === 'mite') swarms.add(d.swarm);
    else n++;
  }
  return n + swarms.size * W.rules.swarm.slots;
}

// kind: a type, or omitted for the next in rules.spawnOrder. at: optional [x, y]; otherwise a random exit.
// force: (WO24) past the cap (a splitter's splitlings, a swarm's mites).
export function spawnDefender(W, kind, at, force = false) {
  const r = W.rules;
  if (kind === 'swarm') return spawnSwarm(W, at);
  if (!force && slotsUsed(W) >= defenderCap(W)) return null;
  // Bumper herd (WO9 twist): every `every`-th new defender is a bumper, the rest follow the spawn order.
  const herd = kind === undefined && hasTwist(W, 'bumperHerd') && W.herdSeq++ % r.twists.bumperHerd.every === 0;
  const type = kind ?? (herd ? 'bumper' : r.spawnOrder[W.spawnSeq++ % r.spawnOrder.length]);
  const spec = r[type];
  const rng = W.rngDefenders;
  const ex = exits(W);
  const [x, y] = at ?? ex[rng.int(ex.length)];
  const z = spec.radius + r.spawnLift;
  const shape = { x, y, z, mass: spec.mass, lockRotations: true, damping: r.defenderDamping, actor: true, ccd: true };
  const body = type === 'bumper'
    ? W.physics.addBox({ ...shape, half: [spec.radius, spec.radius, spec.radius] })
    : W.physics.addBall({ ...shape, r: spec.radius });
  const d = {
    id: W.nextId++,
    type,
    body,
    r: spec.radius,
    mass: spec.mass,
    x, y, z, prevX: x, prevY: y, prevZ: z,
    vx: 0, vy: 0, vz: 0,
    q: [0, 0, 0, 1],
    yaw: 0,
    st: idleState(type),
    tm: 0,
    // (WO12) Leaper: seconds left before a coiled Leaper leaps (-1: not triggered).
    trigger: -1,
    cd: rng.range(r.firstCooldown[0], r.firstCooldown[1]),
    dizzy: 0,
    loot: null,
    // Grabber with the greedy-grabbers twist (WO9): a second stolen block, or null.
    loot2: null,
    leaving: false,
    latched: false,
    popT: 0,
    wob: rng.range(0, Math.PI * 2),
    exit: null,
    // Seconds spent in the current / last wind-up (the tell before a charge).
    windup: 0,
    lastWindup: 0,
    // Grabber: seconds left in which a touch doesn't make it drop what it just took.
    grace: 0,
    // (WO24) Seconds before a splitter, splitling or mite can knock a sphere loose again; a splitter's seconds to
    // its split; a splitling's life; a mite's swarm; whether a mite or splitling has popped (gone next step).
    touchCd: 0,
    splitT: 0,
    life: Infinity,
    swarm: null,
    popped: false,
  };
  W.defenders.push(d);
  W.emit({ type: 'enter', id: d.id, kind: type, x, y });
  return d;
}

// (WO24) A swarm: rules.swarm.count mites round one spot (an exit, or at), sharing a swarm id. Counts as
// rules.swarm.slots toward the cap. Returns the first mite, or null at the cap.
function spawnSwarm(W, at) {
  const S = W.rules.swarm;
  if (slotsUsed(W) + S.slots > defenderCap(W)) return null;
  const rng = W.rngDefenders;
  const ex = exits(W);
  const [x, y] = at ?? ex[rng.int(ex.length)];
  const id = W.nextSwarm++;
  let first = null;
  for (let k = 0; k < S.count; k++) {
    const a = rng.range(0, Math.PI * 2);
    const q = rng.range(0, S.spawnSpread);
    const d = spawnDefender(W, 'mite', [x + Math.cos(a) * q, y + Math.sin(a) * q], true);
    d.swarm = id;
    first ??= d;
  }
  W.emit({ type: 'swarmEnter', swarm: id, x, y });
  return first;
}

export function removeDefender(W, d) {
  if (d.latched) unlatch(W, d);
  dropLoot(W, d);
  W.physics.remove(d.body);
  const i = W.defenders.indexOf(d);
  if (i >= 0) W.defenders.splice(i, 1);
}

// Before the physics step.
export function updateDefenders(W) {
  // (WO17) Rift rules: the defence's stance and every defender's post, before anyone moves.
  updateDefence(W);
  const p = W.player;
  const ctx = { px: p.x, py: p.y, pvx: p.vx, pvy: p.vy, speed: defenderSpeed(W) };
  const dt = W.dt;
  // (WO24) Mites and splitlings that popped last step go now.
  for (const d of W.defenders.filter((q) => q.popped)) removeDefender(W, d);
  const centres = swarmCentres(W);
  const spawnPast = (W2, kind, at) => spawnDefender(W2, kind, at, true);
  for (let i = W.defenders.length - 1; i >= 0; i--) {
    const d = W.defenders[i];
    d.wob += dt * W.rules.wobbleRate;
    d.cd = Math.max(0, d.cd - dt);
    d.grace = Math.max(0, d.grace - dt);
    d.touchCd = Math.max(0, d.touchCd - dt);
    // (WO24) A splitter splits (its seam has glowed for splitDelay), a splitling's life runs out.
    if (splitClock(W, d, spawnPast)) {
      removeDefender(W, d);
      continue;
    }
    if (d.latched) {
      updateClinging(W, d);
      continue;
    }
    if (d.dizzy > 0) {
      d.dizzy -= dt;
      if (d.dizzy <= 0) {
        d.dizzy = 0;
        tumble(W, d, false);
        W.emit({ type: 'upright', id: d.id });
      }
      continue;
    }
    if (d.leaving) {
      const e = nearestExit(W, d);
      // (WO25) A fleeing mite (its swarm-mate hurt you) runs at swarm.fleeSpeed.
      const speed = d.flee ? ctx.speed * W.rules.swarm.fleeSpeed : ctx.speed;
      if (steer(W, d, e[0], e[1], speed, W.rules.leaveGrip) < W.rules.exitReach) {
        W.emit({ type: 'leave', id: d.id, x: d.x, y: d.y });
        removeDefender(W, d);
      }
      continue;
    }
    if (d.type === 'bumper') updateBumper(W, d, ctx);
    else if (d.type === 'grabber') updateGrabber(W, d, ctx);
    else if (d.type === 'leaper') updateLeaper(W, d, ctx);
    else if (d.type === 'spitter') updateSpitter(W, d, ctx);
    else if (d.type === 'splitter' || d.type === 'splitling') updateSplitter(W, d, ctx);
    else if (d.type === 'shielder') updateShielder(W, d, ctx);
    else if (d.type === 'mite') updateMite(W, d, ctx, centres);
    else updateHugger(W, d, ctx);
  }
}

// After the physics step: read bodies back. A defender coming down on a trampoline (WO8) is launched.
export function settleDefenders(W) {
  const T = W.rules.builds.trampoline;
  for (const d of W.defenders) {
    d.prevX = d.x;
    d.prevY = d.y;
    d.prevZ = d.z;
    const s = W.physics.read(d.body);
    d.x = s.x; d.y = s.y; d.z = s.z;
    d.vx = s.vx; d.vy = s.vy; d.vz = s.vz;
    d.q[0] = s.q[0]; d.q[1] = s.q[1]; d.q[2] = s.q[2]; d.q[3] = s.q[3];
    if (d.latched) continue;
    putBack(W, d);
    if (d.vz <= 0 && W.props.length && trampolineUnder(W, d.x, d.y, d.z - d.r)) {
      d.vz = W.feel.jumpPower * T.defenderLaunch;
      W.physics.setVel(d.body, d.vx, d.vy, d.vz);
      W.emit({ type: 'trampoline', id: d.id, x: d.x, y: d.y });
    }
  }
}

// Heat: one extra defender per rules.blocksPerDefender carried, on top of the base, up to the cap.
// Extras leave by an exit when the heat drops. base: rules.baseDefenders (endless) or the round's start (run).
export function updateHeat(W, base) {
  const r = W.rules;
  W.heatTimer -= W.dt;
  if (W.heatTimer > 0) return;
  W.heatTimer = r.heatCheckEvery;
  const want = Math.min(r.maxHeatDefenders, base + Math.floor(W.chain.length / r.blocksPerDefender));
  const active = W.defenders.filter((d) => !d.leaving);
  // (WO24) Counted in slots: a swarm counts as rules.swarm.slots.
  const used = slotsUsed(W, false);
  if (used < want) {
    spawnDefender(W);
  } else if (used > want) {
    const d = active.reverse().find((q) => q.loot === null && !q.latched && !STAYS.has(q.type) && (q.st === 'stalk' || q.st === idleState(q.type)) && q.dizzy <= 0);
    if (d) d.leaving = true;
  }
}

// Defenders: spawning at the exits on the rim, the per-step update (dizzy, leaving, each type's state machine),
// and reading bodies back after physics. Each type's rules live in their own file.

import { dropLoot, tumble, unlatch } from '../actions.js';
import { exits, putBack } from '../loot.js';
import { updateBumper } from './bumper.js';
import { updateGrabber } from './grabber.js';
import { updateClinging, updateHugger } from './hugger.js';
import { updateLeaper } from './leaper.js';
import { defenderSpeed, nearestExit, steer } from './common.js';
import { updateDefence } from './defence.js';
import { trampolineUnder } from '../props.js';
import { hasTwist } from '../owned.js';

export const DEFENDER_TYPES = ['bumper', 'grabber', 'hugger', 'leaper'];
// The state each type starts in (and the one that counts as "idle" for leaving when the heat drops).
const IDLE = { leaper: 'prowl' };
const idleState = (type) => IDLE[type] ?? 'stalk';

// kind: a type, or omitted for the next in rules.spawnOrder. at: optional [x, y]; otherwise a random exit.
export function spawnDefender(W, kind, at) {
  const r = W.rules;
  if (W.defenders.length >= r.maxDefenders) return null;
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
  };
  W.defenders.push(d);
  W.emit({ type: 'enter', id: d.id, kind: type, x, y });
  return d;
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
  for (let i = W.defenders.length - 1; i >= 0; i--) {
    const d = W.defenders[i];
    d.wob += dt * W.rules.wobbleRate;
    d.cd = Math.max(0, d.cd - dt);
    d.grace = Math.max(0, d.grace - dt);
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
      if (steer(W, d, e[0], e[1], ctx.speed, W.rules.leaveGrip) < W.rules.exitReach) {
        W.emit({ type: 'leave', id: d.id, x: d.x, y: d.y });
        removeDefender(W, d);
      }
      continue;
    }
    if (d.type === 'bumper') updateBumper(W, d, ctx);
    else if (d.type === 'grabber') updateGrabber(W, d, ctx);
    else if (d.type === 'leaper') updateLeaper(W, d, ctx);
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
  if (active.length < want) {
    spawnDefender(W);
  } else if (active.length > want) {
    const d = active.reverse().find((q) => q.loot === null && !q.latched && (q.st === 'stalk' || q.st === idleState(q.type)) && q.dizzy <= 0);
    if (d) d.leaving = true;
  }
}

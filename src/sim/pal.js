// Pal (WO9, bought at home): a friendly hugger in the player's colours. It walks behind the player, a little
// off to the left. When a grabber carrying a block is within rules.pal.sight of the player, it runs at it; on
// touch it clings on for a moment and the grabber drops what it carries (dizzy, thrown off). A bumper's charge
// knocks it down like any creature (it tumbles under physics) and it gets up after rules.pal.downTime.
// Kept apart from W.defenders, so no defender rule (heat, tackles, stomps, the bank's throw) touches it.

import { daze, fling, tumble } from './actions.js';
import { putBack } from './loot.js';
import { steer } from './defenders/common.js';

export function addPal(W) {
  const P = W.rules.pal;
  const r = W.rules;
  const p = W.player;
  const x = p.x;
  const y = p.y + P.startBehind;
  const z = P.radius + r.spawnLift;
  const body = W.physics.addBall({ x, y, z, r: P.radius, mass: P.mass, lockRotations: true, damping: r.defenderDamping, actor: true, ccd: true });
  const q = {
    id: W.nextId++,
    type: 'pal',
    body,
    r: P.radius,
    mass: P.mass,
    x, y, z, prevX: x, prevY: y, prevZ: z,
    vx: 0, vy: 0, vz: 0,
    q: [0, 0, 0, 1],
    yaw: -Math.PI / 2,
    // 'follow' (walking with the player) or 'chase' (after a carrying grabber).
    st: 'follow',
    target: null,
    dizzy: 0,
    cd: 0,
    wob: 0,
    // Shared with defenders so the drawing code can treat it like one.
    latched: false,
    loot: null,
    leaving: false,
    windup: 0,
  };
  W.pals.push(q);
  W.emit({ type: 'palIn', id: q.id, x, y });
  return q;
}

export function removePal(W, q) {
  W.physics.remove(q.body);
  const i = W.pals.indexOf(q);
  if (i >= 0) W.pals.splice(i, 1);
}

// The carrying grabber Pal should go after, or null: the nearest to the player within sight.
function quarry(W) {
  const p = W.player;
  let best = null;
  let bd = W.rules.pal.sight;
  for (const d of W.defenders) {
    if (d.type !== 'grabber' || d.loot === null || d.dizzy > 0) continue;
    const m = Math.hypot(d.x - p.x, d.y - p.y);
    if (m < bd) {
      bd = m;
      best = d;
    }
  }
  return best;
}

// Before the physics step.
export function updatePals(W) {
  const P = W.rules.pal;
  const p = W.player;
  const dt = W.dt;
  const speed = W.feel.playerSpeed;
  for (const q of W.pals) {
    q.wob += dt * W.rules.wobbleRate;
    q.cd = Math.max(0, q.cd - dt);
    if (q.dizzy > 0) {
      q.dizzy -= dt;
      if (q.dizzy <= 0) {
        q.dizzy = 0;
        tumble(W, q, false);
        W.emit({ type: 'upright', id: q.id });
      }
      continue;
    }
    const g = q.cd <= 0 ? quarry(W) : null;
    if (g) {
      q.st = 'chase';
      q.target = g.id;
      steer(W, q, g.x, g.y, speed * P.chaseSpeed, P.chaseGrip);
    } else {
      q.st = 'follow';
      q.target = null;
      // Behind the player and a little to its left (left of its facing).
      const f = p.facing;
      const tx = p.x - Math.cos(f) * P.follow + Math.cos(f + Math.PI / 2) * P.side;
      const ty = p.y - Math.sin(f) * P.follow + Math.sin(f + Math.PI / 2) * P.side;
      const m = Math.hypot(tx - q.x, ty - q.y);
      steer(W, q, tx, ty, speed * P.followSpeed * Math.min(1, m / P.slowWithin), P.grip);
    }
    q.yaw = Math.hypot(q.vx, q.vy) > 0.5 ? Math.atan2(q.vy, q.vx) : Math.atan2(p.y - q.y, p.x - q.x);
  }
}

// After the physics step: read bodies back.
export function settlePals(W) {
  for (const q of W.pals) {
    q.prevX = q.x;
    q.prevY = q.y;
    q.prevZ = q.z;
    const s = W.physics.read(q.body);
    q.x = s.x; q.y = s.y; q.z = s.z;
    q.vx = s.vx; q.vy = s.vy; q.vz = s.vz;
    q.q[0] = s.q[0]; q.q[1] = s.q[1]; q.q[2] = s.q[2]; q.q[3] = s.q[3];
    putBack(W, q);
  }
}

const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// After contacts: charges knock Pal down; Pal touching a carrying grabber makes it drop its block.
export function palContacts(W) {
  const r = W.rules;
  const P = r.pal;
  for (const q of W.pals) {
    if (q.dizzy > 0) continue;
    const charger = W.defenders.find((a) => a.st === 'charge' && !a.latched && dist3(a, q) < a.r + q.r + P.knockReach);
    if (charger) {
      tumble(W, q, true);
      q.dizzy = P.downTime;
      q.st = 'follow';
      q.target = null;
      fling(W, q, charger.x, charger.y, P.knockThrow, P.knockUp);
      W.emit({ type: 'palDown', id: q.id, by: charger.id, x: q.x, y: q.y, z: q.z });
      continue;
    }
    if (q.cd > 0) continue;
    const g = W.defenders.find((d) => d.type === 'grabber' && d.loot !== null && d.dizzy <= 0 && dist3(d, q) < d.r + q.r + P.reach);
    if (!g) continue;
    q.cd = P.saveCooldown;
    W.stats.palSaves++;
    W.emit({ type: 'palSave', id: q.id, grabber: g.id, x: g.x, y: g.y, z: g.z });
    daze(W, g, r.grabber.dropDizzy, null);
    fling(W, g, q.x, q.y, r.grabber.dropThrow, r.grabber.dropUp);
  }
}

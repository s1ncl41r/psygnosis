// Sandbox props: a fixed ramp, a big ball, a loose 3 by 3 crate stack. Plain physics; no rules of their own.

import { putBack } from './loot.js';
import { randomSpot } from './court.js';

// A random spot for an added prop: inside the edge margin, and pushed straight out from the bank if too near it.
function place(W, at) {
  const r = W.rules;
  if (at) return at;
  const [x, y] = randomSpot(W.court, W.rngProps, r.propEdgeMargin);
  const m = Math.hypot(x, y);
  if (m >= r.propAvoidBank) return [x, y];
  if (m === 0) return [r.propAvoidBank, 0];
  return [(x / m) * r.propAvoidBank, (y / m) * r.propAvoidBank];
}

const BODIES = { ball: 1, crates: 9, ramp: 1 };

// Returns false (and adds nothing) if it would pass the prop body cap.
export function addProp(W, kind, at) {
  const r = W.rules;
  if (W.props.filter((q) => !q.build).length + BODIES[kind] > r.maxPropBodies) return false;
  const [x, y] = place(W, at);
  const push = (body, z, extra) => {
    W.props.push({ id: W.nextId++, kind, body, fixed: kind === 'ramp', x, y, z, prevX: x, prevY: y, prevZ: z, q: [0, 0, 0, 1], ...extra });
  };
  if (kind === 'ball') {
    const b = r.bigBall;
    const z = b.dropHeight;
    push(W.physics.addBall({ x, y, z, r: b.radius, mass: b.mass, damping: b.damping, angDamping: b.angDamping }), z, { r: b.radius });
  } else if (kind === 'crates') {
    const c = r.crate;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        const cx = x + (i - 1) * c.gap;
        const z = c.half + c.lift + j * c.gap;
        const body = W.physics.addBox({ x: cx, y, z, half: [c.half, c.half, c.half], mass: c.mass, damping: c.damping, angDamping: c.damping });
        W.props.push({ id: W.nextId++, kind: 'crate', body, fixed: false, x: cx, y, z, prevX: cx, prevY: y, prevZ: z, q: [0, 0, 0, 1], half: [c.half, c.half, c.half] });
      }
    }
  } else if (kind === 'ramp') {
    const m = r.ramp;
    // Tilted about the y axis so it rises toward the court centre.
    const rotY = x < 0 ? -m.tilt : m.tilt;
    const body = W.physics.addBox({ x, y, z: m.height, half: m.half, fixed: true, rotY });
    const s = Math.sin(rotY / 2);
    push(body, m.height, { half: m.half, q: [0, s, 0, Math.cos(rotY / 2)] });
  }
  W.emit({ type: 'prop', kind, x, y });
  return true;
}

// Removes the sandbox props. Court builds bought at home (WO8) stay unless builds is true.
export function clearProps(W, builds = false) {
  const keep = [];
  for (const p of W.props) {
    if (p.build && !builds) keep.push(p);
    else W.physics.remove(p.body);
  }
  W.props.length = 0;
  W.props.push(...keep);
}

// Court builds bought at home (WO8): grey-box fixed shapes, kept apart from the sandbox props' cap.
// kind: 'wall' (a low curved wall between the hole and an exit) or 'trampoline' (a springy pad by the hole).
export function addBuild(W, kind) {
  const B = W.rules.builds;
  if (kind === 'wall') {
    const w = B.wall;
    const ex = W.exits[w.exit % W.exits.length];
    const mid = Math.atan2(ex[1], ex[0]);
    const span = (w.span * Math.PI) / 180;
    const halfLen = ((w.radius * span) / w.pieces / 2) * w.overlap;
    const half = [w.thickness / 2, halfLen, w.height / 2];
    for (let k = 0; k < w.pieces; k++) {
      const a = mid - span / 2 + (span * (k + 0.5)) / w.pieces;
      const x = Math.cos(a) * w.radius;
      const y = Math.sin(a) * w.radius;
      const z = w.height / 2;
      const body = W.physics.addBox({ x, y, z, half, fixed: true, rotZ: a });
      const s = Math.sin(a / 2);
      W.props.push({
        id: W.nextId++, kind: 'wallPiece', build: true, body, fixed: true,
        x, y, z, prevX: x, prevY: y, prevZ: z, q: [0, 0, s, Math.cos(a / 2)], half,
      });
    }
  } else if (kind === 'trampoline') {
    const t = B.trampoline;
    const a = (t.angle * Math.PI) / 180;
    const x = Math.cos(a) * t.distance;
    const y = Math.sin(a) * t.distance;
    const z = t.height / 2;
    const body = W.physics.addCylinder({ x, y, z, r: t.radius, halfHeight: t.height / 2, fixed: true });
    W.props.push({
      id: W.nextId++, kind: 'trampoline', build: true, body, fixed: true,
      x, y, z, prevX: x, prevY: y, prevZ: z, q: [0, 0, 0, 1], r: t.radius, height: t.height,
    });
  }
  W.emit({ type: 'build', kind });
}

// The trampoline under (x, y), if a thing whose lowest point is at height bottom is resting on it; else null.
export function trampolineUnder(W, x, y, bottom) {
  const t = W.rules.builds.trampoline;
  for (const q of W.props) {
    if (q.kind !== 'trampoline') continue;
    if (Math.hypot(x - q.x, y - q.y) < q.r && bottom < q.height + t.reach) return q;
  }
  return null;
}

export function settleProps(W) {
  for (const p of W.props) {
    if (p.fixed) continue;
    p.prevX = p.x;
    p.prevY = p.y;
    p.prevZ = p.z;
    const s = W.physics.read(p.body);
    p.x = s.x; p.y = s.y; p.z = s.z;
    p.q[0] = s.q[0]; p.q[1] = s.q[1]; p.q[2] = s.q[2]; p.q[3] = s.q[3];
    putBack(W, p);
  }
}

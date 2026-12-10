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
  if (W.props.length + BODIES[kind] > r.maxPropBodies) return false;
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

export function clearProps(W) {
  for (const p of W.props) W.physics.remove(p.body);
  W.props.length = 0;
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

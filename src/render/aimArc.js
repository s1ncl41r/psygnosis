// (WO25) The shot's aim: an arc of dashes from the player to where the shot would land, redrawn as it stretches,
// and a ring on the court at its end. Amber; bright white and pulsing while the landing point is on the hole.
// Its material is the library's unlit impactRing, cloned. Reads the sim's snapshot of the aim (player.aim:
// ex, ey, apex, on); never changes the sim.
import * as THREE from 'three';

const amber = new THREE.Color();
const white = new THREE.Color();
const a = new THREE.Vector3();
const b = new THREE.Vector3();

// The arc's point at s (0..1), in three.js axes: from (px, pz, py) to (ex, pz, ey), rising apex at the middle.
function arcPoint(out, px, py, pz, ex, ey, apex, s) {
  return out.set(px + (ex - px) * s, pz + apex * 4 * s * (1 - s), py + (ey - py) * s);
}

// The parts, for the view and the art board: { group, dashes: [Mesh], ring: Mesh, mat }.
export function buildAimArc(looks, mats) {
  const L = looks.shoot;
  const mat = mats.impactRing.clone();
  mat.opacity = L.arc.opacity;
  mat.color.setHex(L.arc.color);
  const group = new THREE.Group();
  group.name = 'aimArc';
  const dashGeo = new THREE.BoxGeometry(1, L.arc.width, L.arc.width);
  const dashes = [];
  for (let i = 0; i < L.arc.dashes; i++) {
    const m = new THREE.Mesh(dashGeo, mat);
    m.renderOrder = 2;
    group.add(m);
    dashes.push(m);
  }
  const ringGeo = new THREE.RingGeometry(L.ring.radius - L.ring.width / 2, L.ring.radius + L.ring.width / 2, L.ring.segments);
  ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, mat);
  ring.renderOrder = 2;
  group.add(ring);
  return { group, dashes, ring, mat };
}

// Lay the arc out from the player's drawn spot (px, py, pz: sim axes, pz the ball's centre height) to (ex, ey).
// on: whether it lands on the hole. pulse: 0..1, how far into the on-target pulse.
export function setAimArc(arc, looks, px, py, pz, ex, ey, apex, on, pulse = 0) {
  const L = looks.shoot;
  const n = arc.dashes.length;
  for (let i = 0; i < n; i++) {
    const s0 = i / n;
    const s1 = (i + L.arc.dashLen) / n;
    arcPoint(a, px, py, pz, ex, ey, apex, s0);
    arcPoint(b, px, py, pz, ex, ey, apex, s1);
    const m = arc.dashes[i];
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.scale.set(Math.max(1e-3, a.distanceTo(b)), 1, 1);
    m.lookAt(b);
    m.rotateY(Math.PI / 2);
  }
  // The ring lies on the court (y: the lift above it).
  arc.ring.position.set(ex, L.arc.lift, ey);
  amber.setHex(L.arc.color);
  white.setHex(L.onColor);
  arc.mat.color.copy(on ? white : amber);
  arc.mat.opacity = L.arc.opacity * (on ? 1 - L.pulse.dip * (0.5 + 0.5 * Math.sin(pulse * Math.PI * 2)) : 1);
}

export function createAimArc(scene, looks, mats) {
  const arc = buildAimArc(looks, mats);
  arc.group.visible = false;
  scene.add(arc.group);
  let t = 0;
  return {
    // W: the sim world (read only). x, y, z: the player's drawn position (sim axes, z the ball's lowest point).
    update(W, x, y, z, dt) {
      const p = W.player;
      const aim = p.aim;
      arc.group.visible = !!aim;
      if (!aim) return;
      t += dt;
      const S = W.feel.shoot;
      const h = W.holes[aim.hole];
      const dx = h.x - x;
      const dy = h.y - y;
      const m = Math.hypot(dx, dy) || 1;
      const ex = x + (dx / m) * aim.dist;
      const ey = y + (dy / m) * aim.dist;
      const pz = z + p.radius;
      setAimArc(arc, looks, x, y, pz, ex, ey, S.apex + S.apexPer * aim.dist, aim.on, t * looks.shoot.pulse.rate);
    },
    reset() {
      t = 0;
      arc.group.visible = false;
    },
  };
}

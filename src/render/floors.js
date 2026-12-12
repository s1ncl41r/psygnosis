// (WO21) Downward's floors as drawn: each floor's tiles (one instanced mesh of the court material, a hairline seam
// between tiles), its eye (a glowing ring with cracks in the tiles under it, pulsing; amber when the slam you'd make
// now would break through), and the pieces of broken tiles falling away. Reads W.down; never changes the sim.
// Floors sit at their sim height (the one you're on at 0, the one below at -gap); when the sim moves its origin up a
// floor (W.down.shifts), falling debris moves with it.
import * as THREE from 'three';
import { makeRng } from '../rng.js';

// The eye: a flat ring and cracks radiating from it, in one group with its origin at the eye's centre.
// k: the floor number (the cracks are seeded from it, so a floor's eye always looks the same).
export function buildEye(looks, mats, radius, k) {
  const E = looks.down.eye;
  const rng = makeRng(`eye:${k}`);
  const mat = mats.impactRing.clone();
  mat.color.setHex(E.glow);
  const g = new THREE.Group();
  g.name = 'eye';
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, E.tube, 8, 48).rotateX(-Math.PI / 2), mat);
  ring.position.y = E.lift;
  g.add(ring);
  for (let i = 0; i < E.cracks; i++) {
    const a = (i / E.cracks) * Math.PI * 2 + rng.range(-0.25, 0.25);
    const from = radius * E.crackReach[0];
    const to = radius * rng.range(E.crackReach[0] + 0.3, E.crackReach[1]);
    const len = to - from;
    const crack = new THREE.Mesh(new THREE.PlaneGeometry(len, E.crackWidth).rotateX(-Math.PI / 2), mat);
    const mid = (from + to) / 2;
    crack.position.set(Math.cos(a) * mid, E.lift * 0.5, Math.sin(a) * mid);
    crack.rotation.y = -a;
    g.add(crack);
  }
  g.userData.mat = mat;
  return g;
}

export function createFloors(scene, looks, rules, mats) {
  const D = rules.down;
  const L = looks.down;
  const th = 1;
  const tileGeo = new THREE.BoxGeometry(D.tile - L.tileSeam, th, D.tile - L.tileSeam);
  const maxTiles = (2 * Math.ceil(D.radius / D.tile)) ** 2;
  const debrisGeo = new THREE.BoxGeometry(1, 1, 1);
  const rng = makeRng('debris');
  // Drawn floors by number: { mesh, eye, key }.
  const drawn = new Map();
  const debris = [];
  let shifts = 0;
  let time = 0;
  const o = new THREE.Object3D();

  function drawFloor(F, thick) {
    let d = drawn.get(F.k);
    if (!d) {
      const mesh = new THREE.InstancedMesh(tileGeo, mats.court, maxTiles);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      const eye = buildEye(looks, mats, F.eye.r, F.k);
      scene.add(mesh, eye);
      d = { mesh, eye, key: '' };
      drawn.set(F.k, d);
    }
    const key = `${F.version}:${F.z}`;
    if (key !== d.key) {
      d.key = key;
      let n = 0;
      for (const t of F.tiles) {
        if (!t.alive) continue;
        o.position.set(t.x, F.z - th / 2, t.y);
        o.scale.set(1, thick / th, 1);
        o.updateMatrix();
        d.mesh.setMatrixAt(n++, o.matrix);
      }
      d.mesh.count = n;
      d.mesh.instanceMatrix.needsUpdate = true;
      d.mesh.computeBoundingSphere();
    }
    d.eye.position.set(F.eye.x, F.z, F.eye.y);
    return d;
  }

  return {
    // W: the sim world. ready: whether the slam you'd make now would break this floor.
    update(W, dt, ready) {
      time += dt;
      const down = W.down;
      const seen = new Set();
      if (down) {
        // The origin moved up a floor: falling debris moves with it.
        if (down.shifts !== shifts) {
          const dz = (down.shifts - shifts) * D.gap;
          shifts = down.shifts;
          for (const q of debris) q.m.position.y += dz;
        }
        down.floors.forEach((F, i) => {
          const d = drawFloor(F, W.feel.floorThickness);
          seen.add(F.k);
          const E = L.eye;
          const s = 1 + Math.sin(time * E.pulseRate * Math.PI * 2) * E.pulse;
          d.eye.scale.setScalar(s);
          d.eye.userData.mat.color.setHex(i === 0 && ready ? E.ready : E.glow);
        });
      }
      for (const [k, d] of drawn) {
        if (seen.has(k)) continue;
        scene.remove(d.mesh, d.eye);
        d.mesh.dispose();
        drawn.delete(k);
      }
      const B = L.debris;
      for (let i = debris.length - 1; i >= 0; i--) {
        const q = debris[i];
        q.life -= dt;
        q.vy -= B.gravity * dt;
        q.m.position.x += q.vx * dt;
        q.m.position.y += q.vy * dt;
        q.m.position.z += q.vz * dt;
        q.m.rotation.x += B.spin * dt;
        q.m.rotation.z += B.spin * 0.7 * dt;
        if (q.life <= 0) {
          scene.remove(q.m);
          debris.splice(i, 1);
        }
      }
    },
    onEvents(events) {
      const B = L.debris;
      for (const e of events) {
        if (e.type !== 'breakthrough') continue;
        // Each broken tile shatters into pieces in the court's colour, thrown out from the landing and falling.
        for (const [x, y] of e.broken) {
          for (let i = 0; i < B.perTile; i++) {
            const m = new THREE.Mesh(debrisGeo, mats.court);
            m.scale.setScalar(rng.range(B.size[0], B.size[1]));
            m.position.set(x + rng.range(-0.6, 0.6), -0.3, y + rng.range(-0.6, 0.6));
            m.castShadow = true;
            scene.add(m);
            const dx = x - e.x;
            const dy = y - e.y;
            const dm = Math.hypot(dx, dy) || 1;
            const v = rng.range(B.speed[0], B.speed[1]);
            debris.push({ m, vx: (dx / dm) * v, vy: rng.range(B.up[0], B.up[1]), vz: (dy / dm) * v, life: B.life });
          }
        }
      }
    },
    reset() {
      for (const d of drawn.values()) {
        scene.remove(d.mesh, d.eye);
        d.mesh.dispose();
      }
      drawn.clear();
      for (const q of debris) scene.remove(q.m);
      debris.length = 0;
      shifts = 0;
    },
  };
}

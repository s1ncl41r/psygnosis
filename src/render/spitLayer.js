// (WO24) The spitter's spit, drawn from the sim's W.blobs and W.puddles: a glossy green blob flying its arc with a
// short trail; a ring on the court at its landing spot, growing to the hit radius over the whole flight (the
// second tell); a flat glossy green puddle that shrinks away at the end of its time. Reads the sim; never changes it.
import * as THREE from 'three';
import { blobHeight } from '../sim/defenders/spitter.js';
import { placeAt } from './axes.js';

export function createSpitLayer(scene, looks, mats) {
  const L = looks.spit;
  const blobGeo = new THREE.SphereGeometry(L.blob.radius, L.blob.segments, L.blob.segments);
  const puddleGeo = new THREE.CircleGeometry(1, L.puddle.segments).rotateX(-Math.PI / 2);
  // A unit ring (outer radius 1) whose width is ring.width at the hit radius, scaled to size each frame.
  const ringGeos = new Map();
  const ringGeo = (r) => {
    const key = r.toFixed(3);
    if (!ringGeos.has(key)) {
      ringGeos.set(key, new THREE.RingGeometry(Math.max(0, 1 - L.ring.width / r), 1, L.ring.segments).rotateX(-Math.PI / 2));
    }
    return ringGeos.get(key);
  };
  const blobs = new Map();
  const puddles = new Map();
  const drawn = [];

  function makeBlob(hitR) {
    const balls = [];
    for (let k = 0; k <= L.blob.trail; k++) {
      const m = new THREE.Mesh(blobGeo, mats.spit);
      m.scale.setScalar(L.blob.trailShrink ** k);
      m.castShadow = k === 0;
      scene.add(m);
      balls.push(m);
    }
    const ringMat = mats.spitRing.clone();
    const ring = new THREE.Mesh(ringGeo(hitR), ringMat);
    ring.renderOrder = 1;
    scene.add(ring);
    return { balls, ring, ringMat };
  }

  function dropBlob(o) {
    for (const m of o.balls) scene.remove(m);
    scene.remove(o.ring);
    o.ringMat.dispose();
  }

  return {
    update(W) {
      const S = W.rules.spitter;
      drawn.length = 0;
      const seen = new Set();
      for (const b of W.blobs) {
        seen.add(b.id);
        let o = blobs.get(b.id);
        if (!o) {
          o = makeBlob(S.hitR);
          blobs.set(b.id, o);
        }
        const u = Math.min(1, b.t / b.flight);
        o.balls.forEach((m, k) => {
          const v = Math.max(0, u - k * L.blob.gap);
          placeAt(m, b.x0 + (b.tx - b.x0) * v, b.y0 + (b.ty - b.y0) * v, blobHeight(W, b, v));
        });
        // The landing ring grows from `from` to the hit radius over the flight, brightening as it lands.
        const r = L.ring.from + (S.hitR - L.ring.from) * u;
        o.ring.scale.setScalar(r);
        o.ring.position.set(b.tx, L.ring.lift, b.ty);
        o.ringMat.opacity = L.ring.opacity * (0.4 + 0.6 * u);
        drawn.push({ id: b.id, kind: 'ring', x: b.tx, y: b.ty, r, visible: true });
      }
      for (const [id, o] of blobs) {
        if (seen.has(id)) continue;
        dropBlob(o);
        blobs.delete(id);
      }
      const seenP = new Set();
      for (const q of W.puddles) {
        seenP.add(q.id);
        let m = puddles.get(q.id);
        if (!m) {
          m = new THREE.Mesh(puddleGeo, mats.puddle);
          m.receiveShadow = true;
          m.renderOrder = 1;
          scene.add(m);
          puddles.set(q.id, m);
        }
        // Full size until the last shrinkFrom of its time, then shrinking away.
        const left = q.t / q.time;
        const k = left >= L.puddle.shrinkFrom ? 1 : left / L.puddle.shrinkFrom;
        m.scale.set(q.r * k, 1, q.r * k);
        m.position.set(q.x, L.puddle.lift, q.y);
        drawn.push({ id: q.id, kind: 'puddle', x: q.x, y: q.y, r: q.r * k, visible: true });
      }
      for (const [id, m] of puddles) {
        if (seenP.has(id)) continue;
        scene.remove(m);
        puddles.delete(id);
      }
    },
    // What's drawn now, for checks.
    marks: () => drawn.map((d) => ({ ...d })),
    reset() {
      for (const o of blobs.values()) dropBlob(o);
      blobs.clear();
      for (const m of puddles.values()) scene.remove(m);
      puddles.clear();
      drawn.length = 0;
    },
  };
}

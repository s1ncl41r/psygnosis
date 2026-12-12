// (WO21) The charged jump's ring: round the player's feet while charging, filling round as the charge builds and
// shading white to amber; a flash (a white ring growing out) when it's full. Its material is the library's unlit
// impactRing, cloned.
import * as THREE from 'three';

// The ring itself: an arc from the top (as seen from the camera), fraction 0..1 of the way round.
export function buildChargeRing(looks, mats) {
  const C = looks.charge;
  const geo = new THREE.RingGeometry(C.radius - C.width / 2, C.radius + C.width / 2, C.segments, 1, Math.PI / 2, Math.PI * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = mats.impactRing.clone();
  mat.opacity = C.opacity;
  const m = new THREE.Mesh(geo, mat);
  m.name = 'chargeRing';
  m.renderOrder = 2;
  return m;
}

const empty = new THREE.Color();
const full = new THREE.Color();

// charge: 0..1.
export function setChargeRing(ring, looks, charge) {
  const C = looks.charge;
  const k = Math.max(0, Math.min(1, charge));
  ring.geometry.setDrawRange(0, Math.round(k * C.segments) * 6);
  empty.setHex(C.empty);
  full.setHex(C.full);
  ring.material.color.copy(empty).lerp(full, k);
  ring.visible = k > 0;
}

export function createChargeRing(scene, looks, mats) {
  const C = looks.charge;
  const ring = buildChargeRing(looks, mats);
  const flash = buildChargeRing(looks, mats);
  setChargeRing(flash, looks, 1);
  flash.material.color.setHex(C.empty);
  flash.visible = false;
  scene.add(ring, flash);
  let flashT = 0;
  return {
    onEvents(events) {
      for (const e of events) if (e.type === 'chargeFull') flashT = C.flashTime;
    },
    // W: the sim world (read only). x, y, z: the player's drawn position (sim axes). dt: frame seconds.
    update(W, x, y, z, dt) {
      const p = W.player;
      setChargeRing(ring, looks, p.charging ? Math.max(p.charge, 1 / C.segments) : 0);
      ring.position.set(x, z + C.lift, y);
      flashT = Math.max(0, flashT - dt);
      flash.visible = flashT > 0 && p.charging;
      if (flash.visible) {
        const k = 1 - flashT / C.flashTime;
        flash.scale.setScalar(1 + C.flashGrow * k);
        flash.material.opacity = C.opacity * (1 - k);
        flash.position.copy(ring.position);
      }
    },
    reset() {
      flashT = 0;
    },
  };
}

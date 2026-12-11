// (WO12) The stamina ring: an arc on the court round the player's feet showing how much stamina is left.
// White with enough for a jump, danger red without; hidden once full for looks.stamina.hideAfter seconds; flashes
// red after a move denied for lack of stamina. Its material is the library's unlit impactRing, cloned.
import * as THREE from 'three';

export function buildStaminaRing(looks, mats) {
  const S = looks.stamina;
  // Starts at the top as seen from the camera (away from it on the court) and fills round.
  const geo = new THREE.RingGeometry(S.radius - S.width / 2, S.radius + S.width / 2, S.segments, 1, Math.PI / 2, Math.PI * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = mats.impactRing.clone();
  mat.opacity = S.opacity;
  const m = new THREE.Mesh(geo, mat);
  m.name = 'staminaRing';
  m.renderOrder = 2;
  return m;
}

// fraction: 0..1 of the ring drawn. red: draw it in the danger colour. opacity: 0..1 of looks.stamina.opacity.
export function setStaminaRing(ring, looks, fraction, red, opacity = 1) {
  const S = looks.stamina;
  const k = Math.max(0, Math.min(1, fraction));
  // Each segment of the ring is two triangles (six indices).
  ring.geometry.setDrawRange(0, Math.round(k * S.segments) * 6);
  ring.material.color.setHex(red ? looks.colors.danger : looks.colors.white);
  ring.material.opacity = S.opacity * opacity;
  ring.visible = k > 0 || red;
}

// The ring in the game: follows the player's feet (on the ground under it while in the air).
export function createStaminaRing(scene, looks, mats) {
  const S = looks.stamina;
  const ring = buildStaminaRing(looks, mats);
  scene.add(ring);
  let fullFor = Infinity;
  let flash = 0;
  let groundZ = 0;
  return {
    onEvents(events) {
      for (const e of events) if (e.type === 'denied' && e.winded) flash = S.flashTime;
    },
    // W: the sim world (read only). x, y, z: the player's drawn position (sim axes). dt: frame seconds.
    update(W, x, y, z, dt) {
      const p = W.player;
      const F = W.feel.stamina;
      if (p.grounded) groundZ = z;
      flash = Math.max(0, flash - dt);
      const full = p.stamina >= F.max;
      fullFor = full ? fullFor + dt : 0;
      // A flash draws the whole ring red, so it reads even when almost nothing is left.
      setStaminaRing(ring, looks, flash > 0 ? 1 : p.stamina / F.max, flash > 0 || p.stamina < F.jump);
      ring.visible = flash > 0 || fullFor < S.hideAfter;
      ring.position.set(x, groundZ + S.lift, y);
    },
    reset() {
      fullFor = Infinity;
      flash = 0;
    },
  };
}

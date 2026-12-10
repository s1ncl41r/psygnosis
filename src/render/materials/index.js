// The material library. Reuse an entry before adding one; every entry shows on the art board.
import * as THREE from 'three';

export function createMaterials(looks) {
  const c = looks.colors;
  const r = looks.roughness;
  const solid = (color, roughness) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
  return {
    court: solid(c.court, r.court),
    rim: solid(c.rim, r.rim),
    player: solid(c.player, r.player),
    playerDot: solid(c.playerDot, r.playerDot),
    // Unlit, see-through flash for effects on the court. Each effect clones it to fade its own opacity.
    impactRing: new THREE.MeshBasicMaterial({
      color: c.impactRing,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  };
}

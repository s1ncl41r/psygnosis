// The material library. Reuse an entry before adding one; every entry shows on the art board.
// Effects that animate a colour or opacity clone an entry for themselves (still the library's material).
import * as THREE from 'three';

// The creature skins (WO6) are part of the library too: gummy() and fur(), in ./skins.js.
export { createSkins, patchReport } from './skins.js';
// (WO14) The giant's eyes, face sprites and velvet glove, in ./giant.js.
export { createGiantMaterials, giantPatchReport } from './giant.js';

export function createMaterials(looks) {
  const c = looks.colors;
  const r = looks.roughness;
  const solid = (color, roughness = r.default, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });
  return {
    court: solid(c.court, r.court),
    rim: solid(c.rim),
    dark: solid(c.dark),
    player: solid(c.player, r.player),
    playerDot: solid(c.playerDot),
    loot: solid(c.loot),
    lootDim: solid(c.lootDim),
    // (WO9) A decoy block: grabbers take it for loot; the player sees it isn't.
    decoy: solid(c.decoy, r.default, { emissive: c.decoyGlow }),
    bumper: solid(c.bumper, r.default, { emissive: 0x000000 }),
    grabber: solid(c.grabber),
    hugger: solid(c.hugger),
    pal: solid(c.pal), // (WO9) grey-box Pal
    leaper: solid(c.leaper, r.default, { emissive: 0x000000 }), // (WO12) grey-box Leaper
    base: solid(c.base),
    white: solid(c.white),
    danger: solid(c.danger),
    bankRing: solid(c.bankRing, r.default, { emissive: 0x000000 }),
    hoop: solid(c.hoop, r.default, { emissive: 0x000000 }),
    // Unlit, see-through flash for effects on the court. Each effect clones it to fade its own opacity.
    impactRing: new THREE.MeshBasicMaterial({
      color: c.impactRing,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    // (WO14) The giant's hand's shadow on the court, and the red ring where his fist will land. Unlit; the
    // giant layer clones each to fade its own opacity.
    giantShadow: new THREE.MeshBasicMaterial({ color: c.giantShadow, transparent: true, opacity: looks.giantMarks.shadow, depthWrite: false }),
    giantWarn: new THREE.MeshBasicMaterial({ color: c.danger, transparent: true, opacity: looks.giantMarks.warn, depthWrite: false, side: THREE.DoubleSide }),
    // (WO9) The moving hole's path on the court: unlit and faint.
    holeTrack: new THREE.MeshBasicMaterial({
      color: c.holeTrack,
      transparent: true,
      opacity: looks.holeTrack.opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  };
}

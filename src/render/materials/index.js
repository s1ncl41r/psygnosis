// The material library. Reuse an entry before adding one; every entry shows on the art board.
// Effects that animate a colour or opacity clone an entry for themselves (still the library's material).
import * as THREE from 'three';
import { GLASS_FRAGMENT, GLASS_VERTEX } from './glsl/glassLoot.glsl.js';

// The creature skins (WO6) are part of the library too: gummy() and fur(), in ./skins.js.
export { createSkins, patchReport } from './skins.js';
// (WO27) Plasticine (clayMat) and the painted stone wall (stoneMat), in ./clay.js.
export { createClay, clayPatchReport } from './clay.js';
// (WO14) The giant's eyes, face sprites and velvet glove, in ./giant.js.
export { createGiantMaterials, giantPatchReport } from './giant.js';

export function createMaterials(looks) {
  const c = looks.colors;
  const r = looks.roughness;
  const solid = (color, roughness = r.default, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });
  // (WO16) A glowing core: unlit, so it reads as light inside the glass.
  const glow = (color) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(looks.glassLoot.coreGlow) });
  const G = looks.glassLoot;
  // (WO16) Every pickup's colour, as a lit solid (its shape, its burst) named pickup_<kind>.
  const pickupMats = Object.fromEntries(Object.entries(c.pickup).map(([k, col]) =>
    [`pickup_${k}`, solid(col, r.default, { emissive: new THREE.Color(col).multiplyScalar(looks.pickupLook.glow) })]));
  return {
    ...pickupMats,
    // (WO16) Glass loot: the clear shell (a fresnel fake; GLSL in ./glsl/glassLoot.glsl.js) over a glowing core.
    // The same shell covers the decoy's and the pick orbs' cores.
    glassLoot: new THREE.ShaderMaterial({
      vertexShader: GLASS_VERTEX,
      fragmentShader: GLASS_FRAGMENT,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uColor: { value: new THREE.Color(c.glass) },
        uLight: { value: new THREE.Vector3(...G.light).normalize() },
        uBase: { value: G.base },
        uRim: { value: G.rim },
        uRimPower: { value: G.rimPower },
        uSpec: { value: G.spec },
        uSpecPower: { value: G.specPower },
      },
    }),
    lootCore: glow(c.loot),
    // (WO22) A spark off the bomb's fuse: unlit, warm.
    spark: glow(c.spark),
    decoyCore: glow(c.decoy),
    mutationCore: glow(c.mutation),
    healCore: glow(c.heal),
    // (WO16) Burst colours: the pick's cores, and glass bits from a shattering orb.
    mutation: solid(c.mutation, r.default, { emissive: c.mutation }),
    heal: solid(c.heal, r.default, { emissive: c.heal }),
    glass: solid(c.glass, r.default, { transparent: true, opacity: 0.6 }),
    // (WO16) Freeze's icy shell over each defender, and the pickup rings on the court (each cloned to colour it).
    ice: new THREE.MeshBasicMaterial({ color: c.ice, transparent: true, opacity: looks.pickupLook.iceShell.opacity, depthWrite: false }),
    pickupRing: new THREE.MeshBasicMaterial({ color: c.white, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide }),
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
    // (WO24) Grey-box arena creatures (emissive for their tells), the spitter's glossy spit (blob and puddle), its
    // landing ring (unlit; cloned per ring to fade), and the shielder's warm metal shield (emissive for its flash).
    spitter: solid(c.spitter, r.default, { emissive: 0x000000 }),
    splitter: solid(c.splitter, r.default, { emissive: 0x000000 }),
    shielder: solid(c.shielder),
    mite: solid(c.mite),
    spit: solid(c.spit, r.spit, { emissive: new THREE.Color(c.spit).multiplyScalar(looks.spitGlow) }),
    puddle: solid(c.spit, r.spit, { transparent: true, opacity: looks.spit.puddle.opacity, depthWrite: false }),
    spitRing: new THREE.MeshBasicMaterial({ color: c.spitRing, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide }),
    shield: solid(c.shield, r.metal, { metalness: looks.shieldMetal, emissive: 0x000000 }),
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

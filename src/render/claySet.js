// (WO27) The clay look's set: the court's materials in clay (the floor slab, a darker rim, rolled clay strips for
// the markings), a clay floor round and under the court, and a painted stone wall (the Trap Door cellar nod): a
// cylinder outside the round court, or along both long sides of the pitch. Numbers in looks.clay.court, .surround
// and .wall.
import * as THREE from 'three';

const hslColor = (h) => new THREE.Color().setHSL(h[0], h[1], h[2]);

// The court's materials in clay, for buildCourt (mats.court, mats.rim; mats.clayStrip makes the markings rolled
// strips). clay: createClay(looks).
export function clayCourtMaterials(looks, clay) {
  const K = looks.clay.court;
  const floor = { lump: 0, boil: 0, print: K.print, drag: K.drag, scale: K.scale, rough: K.rough };
  const base = hslColor(K.hsl);
  return {
    court: clay.clayMat(base, { ...floor, seed: 1 }),
    rim: clay.clayMat(base.clone().multiplyScalar(K.rimL), { ...floor, seed: 2 }),
    clayStrip: clay.clayMat(hslColor(K.stripHsl), { ...looks.clay.limb, seed: 3 }),
  };
}

// The surround and the wall, in one group. court: the sim's court helper (round, or the pitch's rectangle).
export function buildClaySet(looks, clay, court) {
  const S = looks.clay.surround;
  const W = looks.clay.wall;
  const group = new THREE.Group();
  group.name = 'claySet';
  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(S.radius, S.radius, S.depth, W.segments),
    clay.clayMat(hslColor(S.hsl), { lump: 0, boil: 0, print: S.print, drag: S.drag, scale: S.scale, rough: looks.clay.court.rough, seed: 4 }),
  );
  // Just under the court's floor, so the court sits on it.
  floor.position.y = -looks.courtThickness - S.depth / 2;
  floor.receiveShadow = true;
  group.add(floor);
  if (court.shape === 'rect') {
    // The pitch: a flat stone wall along each long side.
    const len = court.halfW * 2 + W.pitchGap * 2;
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(len, W.height), clay.stoneMat(true));
      wall.position.set(0, W.height / 2 - looks.courtThickness, side * (court.halfD + W.pitchGap));
      if (side > 0) wall.rotation.y = Math.PI;
      group.add(wall);
    }
  } else {
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(W.radius, W.radius, W.height, W.segments, 1, true), clay.stoneMat(false));
    wall.position.y = W.height / 2 - looks.courtThickness;
    group.add(wall);
  }
  return group;
}

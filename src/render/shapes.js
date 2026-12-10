// Every shape in the game, built in code. Each builder returns a three.js object; none read sim state.
import * as THREE from 'three';

export function buildCourt(looks, mats) {
  const [w, d] = looks.courtSize;
  const group = new THREE.Group();
  group.name = 'court';

  const floor = new THREE.Mesh(new THREE.BoxGeometry(w, looks.courtThickness, d), mats.court);
  floor.position.y = -looks.courtThickness / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Low rim just outside the playing area, so the edges read.
  const rw = looks.rimWidth;
  const rh = looks.rimHeight;
  const sides = [
    [w + rw * 2, rw, 0, -(d + rw) / 2],
    [w + rw * 2, rw, 0, (d + rw) / 2],
    [rw, d, -(w + rw) / 2, 0],
    [rw, d, (w + rw) / 2, 0],
  ];
  for (const [sx, sz, x, z] of sides) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(sx, rh, sz), mats.rim);
    rim.position.set(x, rh / 2, z);
    rim.castShadow = true;
    rim.receiveShadow = true;
    group.add(rim);
  }
  return group;
}

// A sphere with a small dark dot on its front (local +x), so facing is visible.
// The group's child named 'squash' is pivoted at the ball's lowest point: scale it to squash and stretch.
export function buildPlayer(looks, mats) {
  const r = looks.playerRadius;
  const group = new THREE.Group();
  group.name = 'player';
  const squash = new THREE.Group();
  squash.name = 'squash';
  group.add(squash);

  const body = new THREE.Mesh(
    new THREE.SphereGeometry(r, looks.playerSegments, looks.playerSegments / 2),
    mats.player,
  );
  body.position.y = r;
  body.castShadow = true;
  body.receiveShadow = true;
  squash.add(body);

  const dot = new THREE.Mesh(new THREE.SphereGeometry(looks.dotRadius, looks.dotSegments, looks.dotSegments / 2), mats.playerDot);
  dot.position.set(r - looks.dotInset, r, 0);
  dot.castShadow = false;
  squash.add(dot);

  return group;
}

// Squash or stretch a built player: s is the height scale, width is 1/sqrt(s) so volume is kept.
export function setSquash(player, s) {
  const w = 1 / Math.sqrt(s);
  player.getObjectByName('squash').scale.set(w, s, w);
}

// A flat ring lying on the court, at its full size spec.to; scale it down to animate it outward.
// mat: a material (effects pass their own clone of the library's impactRing to fade it).
export function buildRing(looks, spec, mat) {
  const geo = new THREE.RingGeometry(spec.to - spec.width, spec.to, looks.rings.segments);
  geo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(geo, mat);
  ring.name = 'ring';
  ring.position.y = looks.rings.lift;
  ring.renderOrder = 1;
  return ring;
}

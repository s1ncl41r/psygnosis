// Every shape in the game, built in code. Each builder returns a three.js object; none read sim state.
// Objects are built in three.js axes (y up). Things the sim positions have their origin at their centre,
// except the player, whose origin is its lowest point.
import * as THREE from 'three';

const flatOn = (geo) => geo.rotateX(-Math.PI / 2);

// The court: floor, rim, markings, exits, the bank circle, its ring, the hoop and its posts.
// layout: { court (src/sim/court.js), exits: [[x, y], ...] in sim axes, bank: { radius, hoopHeight } }.
export function buildCourt(looks, mats, layout) {
  const { court, exits, bank } = layout;
  const group = new THREE.Group();
  group.name = 'court';
  const rw = looks.rimWidth;
  const rh = looks.rimHeight;
  const round = court.shape !== 'rect';

  if (court.open) {
    // (WO21) Downward: no floor, rim, markings or exit pads here (the floors are tiles, src/render/floors.js). The
    // hole group stays (the view hides it) so the view's parts are always there.
    group.add(buildHole(looks, mats, bank.radius, bank.hoopHeight, 'hole'));
    return group;
  }
  if (round) {
    // A disc of floor, and the rim as a low round wall from the court's edge outward.
    const R = court.radius;
    const n = looks.courtCurveSegments;
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(R, R, looks.courtThickness, n), mats.court);
    floor.position.y = -looks.courtThickness / 2;
    floor.receiveShadow = true;
    group.add(floor);
    const outline = new THREE.Shape().absarc(0, 0, R + rw, 0, Math.PI * 2, false);
    outline.holes.push(new THREE.Path().absarc(0, 0, R, 0, Math.PI * 2, true));
    const rimGeo = new THREE.ExtrudeGeometry(outline, { depth: rh, bevelEnabled: false, curveSegments: n });
    const rim = new THREE.Mesh(rimGeo.rotateX(-Math.PI / 2), mats.rim);
    rim.castShadow = true;
    rim.receiveShadow = true;
    group.add(rim);
  } else {
    const w = court.halfW * 2;
    const d = court.halfD * 2;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, looks.courtThickness, d), mats.court);
    floor.position.y = -looks.courtThickness / 2;
    floor.receiveShadow = true;
    group.add(floor);
    for (const [sx, sz, x, z] of [
      [w + rw * 2, rw, 0, -(d + rw) / 2],
      [w + rw * 2, rw, 0, (d + rw) / 2],
      [rw, d, -(w + rw) / 2, 0],
      [rw, d, (w + rw) / 2, 0],
    ]) {
      const rim = new THREE.Mesh(new THREE.BoxGeometry(sx, rh, sz), mats.rim);
      rim.position.set(x, rh / 2, z);
      rim.castShadow = true;
      rim.receiveShadow = true;
      group.add(rim);
    }
  }

  const mark = (geo, mat, x, z, lift) => {
    const m = new THREE.Mesh(flatOn(geo), mat);
    m.position.set(x, lift, z);
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const lw = looks.markWidth;
  const lift = looks.markLift;
  if (layout.pitch) {
    // (WO19) The pitch: a start line, and a faint line at each of the team's formation lines. No centre ring or
    // centre line: it has one end to get to.
    group.add(buildPitchLine(looks, mats, court.halfD * 2, false, layout.pitch.startX));
    for (const x of layout.pitch.lines) group.add(buildPitchLine(looks, mats, court.halfD * 2, true, x));
  } else if (mats.clayStrip) {
    // (WO27) The clay look: the markings are rolled clay strips lying on the floor.
    const sr = looks.clay.court.strip;
    const ring = new THREE.Mesh(flatOn(new THREE.TorusGeometry(looks.markRingRadius, sr, 8, 96)), mats.clayStrip);
    ring.position.y = sr * 0.5;
    ring.receiveShadow = true;
    group.add(ring);
    if (!round) {
      const line = new THREE.Mesh(new THREE.CapsuleGeometry(sr, court.halfD * 2, 4, 8).rotateX(Math.PI / 2), mats.clayStrip);
      line.position.y = sr * 0.5;
      group.add(line);
    }
  } else {
    mark(new THREE.RingGeometry(looks.markRingRadius - lw / 2, looks.markRingRadius + lw / 2, 64), mats.rim, 0, 0, lift);
    // A centre line says "two ends": only the shelved rectangle has one.
    if (!round) mark(new THREE.PlaneGeometry(lw, court.halfD * 2), mats.rim, 0, 0, lift);
  }
  for (const [x, y] of exits) mark(new THREE.CircleGeometry(looks.exitRadius, 32), mats.dark, x, y, lift * 2);
  // The view places the hole where the sim says (the court centre, or the pitch's goal).
  group.add(buildHole(looks, mats, bank.radius, bank.hoopHeight, 'hole'));
  return group;
}

// (WO19) A line across the pitch at x (sim axes), `length` long, markWidth wide: the start line (the rim's
// material) or a faint formation line (the moving hole's faint material).
export function buildPitchLine(looks, mats, length, faint, x = 0) {
  // (WO27) The clay look: the start line is a rolled clay strip.
  if (!faint && mats.clayStrip) {
    const sr = looks.clay.court.strip;
    const strip = new THREE.Mesh(new THREE.CapsuleGeometry(sr, length, 4, 8).rotateX(Math.PI / 2), mats.clayStrip);
    strip.position.set(x, sr * 0.5, 0);
    strip.name = 'startLine';
    return strip;
  }
  const m = new THREE.Mesh(flatOn(new THREE.PlaneGeometry(looks.markWidth, length)), faint ? mats.holeTrack : mats.rim);
  m.position.set(x, looks.markLift * (faint ? 3 : 1), 0);
  m.receiveShadow = !faint;
  m.name = faint ? 'formationLine' : 'startLine';
  return m;
}

// A hole the player banks in: a dark disc, its ring, the hoop above and the hoop's posts, in one group with its
// origin at the hole's centre (so it can move: WO9's moving hole, and the second hole). Children 'bankRing' and
// 'hoop' light up while the player carries.
export function buildHole(looks, mats, radius, hoopHeight, name) {
  const group = new THREE.Group();
  group.name = name;
  const disc = new THREE.Mesh(flatOn(new THREE.CircleGeometry(radius, 48)), mats.dark);
  disc.position.y = looks.markLift * 2;
  disc.receiveShadow = true;
  group.add(disc);

  const ring = new THREE.Mesh(flatOn(new THREE.TorusGeometry(radius, looks.bankRingTube, 8, 48)), mats.bankRing);
  ring.position.y = looks.bankRingLift;
  ring.name = 'bankRing';
  group.add(ring);

  const hoopR = radius * looks.hoopScale;
  const hoop = new THREE.Mesh(flatOn(new THREE.TorusGeometry(hoopR, looks.hoopTube, 8, 48)), mats.hoop);
  hoop.position.y = hoopHeight;
  hoop.castShadow = true;
  hoop.name = 'hoop';
  group.add(hoop);
  for (const a of looks.postAngles) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(looks.postRadius, looks.postRadius, hoopHeight, 8), mats.rim);
    post.position.set(Math.cos(a) * -hoopR, hoopHeight / 2, -Math.sin(a) * hoopR);
    post.castShadow = true;
    group.add(post);
  }
  return group;
}

// (WO9) The moving hole's path: a faint dashed circle round the court centre, so where the hole is going reads.
export function buildHoleTrack(looks, mats, radius) {
  const T = looks.holeTrack;
  const group = new THREE.Group();
  group.name = 'holeTrack';
  const arc = (2 * Math.PI) / T.dashes;
  for (let k = 0; k < T.dashes; k++) {
    const geo = flatOn(new THREE.RingGeometry(radius - T.width / 2, radius + T.width / 2, T.segments, 1, k * arc, arc * T.fill));
    const m = new THREE.Mesh(geo, mats.holeTrack);
    m.position.y = looks.markLift * 3;
    group.add(m);
  }
  return group;
}

// The player: a sphere with a small dark dot on its front (local +x), so facing is visible.
// Children: 'lean' (tilts forward, pivot at the lowest point) holds 'squash' (scale it to squash and stretch).
export function buildPlayer(looks, mats) {
  const r = looks.playerRadius;
  const group = new THREE.Group();
  group.name = 'player';
  const lean = new THREE.Group();
  lean.name = 'lean';
  group.add(lean);
  const squash = new THREE.Group();
  squash.name = 'squash';
  lean.add(squash);

  const body = new THREE.Mesh(new THREE.SphereGeometry(r, looks.playerSegments, looks.playerSegments / 2), mats.player);
  body.position.y = r;
  body.castShadow = true;
  body.receiveShadow = true;
  squash.add(body);

  const dot = new THREE.Mesh(new THREE.SphereGeometry(looks.dotRadius, looks.dotSegments, looks.dotSegments / 2), mats.playerDot);
  dot.position.set(r - looks.dotInset, r, 0);
  squash.add(dot);
  return group;
}

// Squash or stretch a built player: s is the height scale, width is 1/sqrt(s) so volume is kept.
export function setSquash(player, s) {
  const w = 1 / Math.sqrt(s);
  player.getObjectByName('squash').scale.set(w, s, w);
}

// Lean a built player forward (radians), toward its facing.
export function setLean(player, a) {
  player.getObjectByName('lean').rotation.z = -a;
}

// (WO16) A glass sphere: a clear shell (mats.glassLoot) round a small glowing core. Loot (amber core), decoys
// (violet) and the pick's orbs (violet mutation, red-pink heal) are all one of these. Origin at the centre.
// The children are named 'shell' and 'core'.
export function buildGlassSphere(looks, mats, radius, coreMat) {
  const G = looks.glassLoot;
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(radius * G.core, G.coreSegments, G.coreSegments), coreMat);
  core.name = 'core';
  core.castShadow = true;
  const shell = new THREE.Mesh(new THREE.SphereGeometry(radius, G.segments, G.segments), mats.glassLoot);
  shell.name = 'shell';
  shell.renderOrder = 2;
  g.add(core, shell);
  return g;
}

// (WO16) A flat outline extruded into a thin solid, centred on its origin, standing in the x-y plane.
function extruded(shape, depth) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.center();
  return geo;
}

// (WO16) A pickup: each kind its own silhouette, never a sphere, in its own colour (mats.pickup_<kind>).
// radius: rules.pickups.radius. Origin at the centre; it stands upright (spun about y as it floats).
export function buildPickup(kind, looks, mats, radius) {
  const L = looks.pickupLook;
  const R = radius;
  const mat = mats[`pickup_${kind}`];
  const g = new THREE.Group();
  g.name = kind;
  const add = (geo) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  if (kind === 'health') {
    // A plus.
    const arm = 2 * R * L.plus.arm;
    const t = R * L.plus.thick;
    add(new THREE.BoxGeometry(arm, t, t));
    add(new THREE.BoxGeometry(t, arm, t));
  } else if (kind === 'stamina') {
    // A ring.
    add(new THREE.TorusGeometry(R * (1 - L.ring2.tube), R * L.ring2.tube, L.ring2.radial, L.ring2.round));
  } else if (kind === 'magnet') {
    // A horseshoe, open at the bottom.
    const m = add(new THREE.TorusGeometry(R * (1 - L.horseshoe.tube), R * L.horseshoe.tube, L.ring2.radial, L.ring2.round, Math.PI * 2 * L.horseshoe.arc));
    m.rotation.z = Math.PI / 2 - Math.PI * L.horseshoe.arc;
  } else if (kind === 'moon') {
    // A crescent: the disc of radius R minus the same disc moved `cut` x R to the right.
    const d = R * L.crescent.cut;
    const y = Math.sqrt(R * R - (d * d) / 4);
    const a0 = Math.atan2(y, d / 2);
    const s = new THREE.Shape();
    s.absarc(0, 0, R, a0, Math.PI * 2 - a0, false);
    s.absarc(d, 0, R, Math.atan2(-y, -d / 2), Math.atan2(y, -d / 2), true);
    add(extruded(s, R * L.crescent.depth));
  } else if (kind === 'bowling') {
    // A squat cylinder.
    add(new THREE.CylinderGeometry(R * L.cylinder.radius, R * L.cylinder.radius, R * L.cylinder.height, L.cylinder.segments));
  } else {
    // freeze: a six-pointed star.
    const s = new THREE.Shape();
    for (let i = 0; i < 12; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 6;
      const r = i % 2 === 0 ? R : R * L.star.inner;
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    s.closePath();
    add(extruded(s, R * L.star.depth));
  }
  return g;
}

// (WO16) A thin flat ring on the court (under a pick orb or a pickup, or round the player's feet).
// spec: { radius, width }. segments: its detail.
export function buildFlatRing(spec, mat, segments) {
  const ring = new THREE.Mesh(flatOn(new THREE.RingGeometry(spec.radius - spec.width, spec.radius, segments)), mat);
  ring.renderOrder = 1;
  return ring;
}

// (Shelved with rules.carryShow 'stack' and the WO3-WO15 box loot.) A loot block.
export function buildBlock(looks, mats) {
  const s = looks.lootSize;
  const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), mats.lootDim);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// A defender: cube (bumper), cone (grabber) or ball (hugger), facing local +x. The child named 'body' carries
// a material of its own (cloned from the library) so it can flash or change colour.
export function buildDefender(type, radius, looks, mats) {
  const group = new THREE.Group();
  group.name = type;
  let body;
  if (type === 'bumper') {
    body = new THREE.Mesh(new THREE.BoxGeometry(radius * 2, radius * 2, radius * 2), mats.bumper.clone());
    const [fw, fh, fd] = looks.bumperFace;
    const face = new THREE.Mesh(new THREE.BoxGeometry(fd, fh, fw), mats.dark);
    face.position.set(radius + fd / 4, looks.bumperFaceUp, 0);
    group.add(face);
  } else if (type === 'grabber') {
    body = new THREE.Mesh(new THREE.ConeGeometry(radius, radius * looks.grabberLength, 16), mats.grabber);
    body.rotation.z = -Math.PI / 2;
  } else {
    // Hugger and Pal; (WO12) the Leaper is the same ball in its own colour; (WO24) so are the arena's creatures
    // (a splitling in its splitter's colour), and the shielder carries a shield plate on its front.
    const own = { leaper: 'leaper', spitter: 'spitter', splitter: 'splitter', splitling: 'splitter', shielder: 'shielder', mite: 'mite' };
    body = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 14), mats[own[type] ?? 'hugger'].clone());
    if (type === 'shielder') {
      const [sw, sh, sd] = looks.greyShield;
      const shield = new THREE.Mesh(new THREE.BoxGeometry(sd, sh * radius, sw * radius), mats.shield.clone());
      shield.name = 'shield';
      shield.position.set(radius + sd, 0, 0);
      group.add(shield);
    }
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(looks.huggerEye, 8, 8), mats.dark);
      eye.position.set(radius - looks.huggerEye * 0.66, looks.huggerEyeUp, s * looks.huggerEyeSpread);
      group.add(eye);
    }
  }
  body.name = 'body';
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  return group;
}

// Circling stars over a dizzy defender.
export function buildStars(looks, mats) {
  const s = looks.stars;
  const group = new THREE.Group();
  group.name = 'stars';
  for (let k = 0; k < s.count; k++) {
    const star = new THREE.Mesh(new THREE.SphereGeometry(s.size, 6, 6), mats.white);
    const a = (k / s.count) * Math.PI * 2;
    star.position.set(Math.cos(a) * s.radius, 0, Math.sin(a) * s.radius);
    group.add(star);
  }
  return group;
}

// A sandbox prop: big ball, crate or ramp; or a court build bought at home (WO8): a wall piece or the
// trampoline. prop: the sim's prop data (kind, r or half in sim axes; the trampoline's r and height).
export function buildProp(prop, looks, mats) {
  let m;
  if (prop.kind === 'trampoline') {
    // A springy pad: a frame with a bright mat on top.
    const T = looks.trampoline;
    m = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.CylinderGeometry(prop.r, prop.r, prop.height, looks.propSegments), mats.rim);
    const mat = new THREE.Mesh(new THREE.CylinderGeometry(prop.r * T.matScale, prop.r * T.matScale, T.matThickness, looks.propSegments), mats.loot);
    mat.position.y = prop.height / 2;
    m.add(frame, mat);
    for (const mesh of m.children) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    return m;
  }
  if (prop.kind === 'ball') {
    m = new THREE.Mesh(new THREE.SphereGeometry(prop.r, looks.propSegments, looks.propSegments / 1.5), mats.grabber);
  } else {
    const [hx, hy, hz] = prop.half;
    m = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, hz * 2, hy * 2), prop.kind === 'ramp' || prop.kind === 'wallPiece' ? mats.rim : mats.base);
  }
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// The wall of banked blocks that builds up behind the bank (drawn only). Call setWall to show n blocks.
export function buildWall(looks, mats) {
  const w = looks.wall;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(w.size, w.size, w.size), mats.base, w.max);
  mesh.count = 0;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = 'wall';
  return mesh;
}

export function setWall(mesh, looks, n) {
  const w = looks.wall;
  const count = Math.min(n, w.max);
  if (mesh.count === count) return;
  const o = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const col = i % w.perLayer;
    const layer = Math.floor(i / w.perLayer);
    const a = Math.PI * (w.arcStart + (w.arcSpan * col) / (w.perLayer - 1));
    o.position.set(Math.cos(a) * w.radius, w.size / 2 + layer * w.layer, Math.sin(a) * w.radius);
    o.rotation.set(0, -a + (layer % 2) * w.twist, 0);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  }
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
}

// A flat ring lying on the court, at its full size spec.to; scale it down to animate it outward.
// mat: a material (effects pass their own clone of the library's impactRing to fade it).
export function buildRing(looks, spec, mat) {
  const geo = flatOn(new THREE.RingGeometry(spec.to - spec.width, spec.to, looks.rings.segments));
  const ring = new THREE.Mesh(geo, mat);
  ring.name = 'ring';
  ring.position.y = looks.rings.lift;
  ring.renderOrder = 1;
  return ring;
}

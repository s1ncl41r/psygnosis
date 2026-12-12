// (WO27) The clay look's craft effects, in place of the particle looks: cotton-wool puffs, clay stars, crumbs, worm
// confetti and floor splats. Stepped: everything changes only on its own tick, looks.clay.fx.rate a second (puffs
// swap shape each tick; thrown pieces move each tick too). Every number is in looks.clay.fx and looks.clay.splat.
// Positions are in sim axes (x, y on the court, z up); the meshes are three.js axes. Random looks: their own stream.
import * as THREE from 'three';
import { makeRng } from '../rng.js';

// scene: the three.js scene. clay: createClay(looks) (materials/clay.js).
export function createClayFx(scene, looks, clay) {
  const C = looks.clay;
  const F = C.fx;
  const rng = makeRng('clay-fx');
  const range = (r) => rng.range(r[0], r[1]);
  const blob = new THREE.IcosahedronGeometry(1, 2);
  const chip = new THREE.DodecahedronGeometry(1, 0);
  const worm = new THREE.CapsuleGeometry(F.worm.radius, 1, 3, 6).rotateZ(Math.PI / 2);
  const star = starGeometry(F.star);
  // One clay material per colour (the crumbs and splats of every creature colour, the worms' six).
  const mats = new Map();
  const matOf = (color, fin = C.limb, extra = {}) => {
    const key = `${new THREE.Color(color).getHex()}|${fin === C.limb ? 'l' : 'o'}|${extra.score ?? ''}`;
    if (!mats.has(key)) mats.set(key, clay.clayMat(color, { seed: mats.size * 3.7, ...fin, ...extra }));
    return mats.get(key);
  };
  const P = F.puff;
  const cotton = clay.clayMat(P.color, { lump: P.lump, score: P.score, print: P.print, drag: P.drag, seed: 5 });
  const starMat = clay.clayMat(F.star.color, { ...C.finishes.smooth, lump: 0, seed: 7 });

  const puffs = [];
  const stars = [];
  const bits = []; // crumbs and worms: { m, vx, vy, vz, ttl, flat }
  const splats = [];
  let acc = 0;

  // One puff at (x, y, z): blobs that grow by swapping, drift up and are pulled away (dir: an angle to drift along,
  // or null for a random one).
  function puff(x, y, z, dir = null) {
    const g = new THREE.Group();
    const n = Math.round(range(P.blobs));
    for (let i = 0; i < n; i++) g.add(new THREE.Mesh(blob, cotton));
    g.position.set(x, z + P.size[1], y);
    scene.add(g);
    const a = dir ?? rng.range(0, Math.PI * 2);
    const q = { g, age: 0, life: range(P.life), vx: Math.cos(a) * P.drift, vz: Math.sin(a) * P.drift };
    swap(q);
    puffs.push(q);
    return q;
  }
  // A puff's new shape: its blobs re-placed and re-sized, a little bigger as it ages.
  function swap(q) {
    const k = 1 + (P.grow - 1) * Math.min(1, q.age / q.life);
    for (const b of q.g.children) {
      b.scale.setScalar(range(P.size) * k);
      b.position.set(rng.range(-1, 1) * P.spread * k, rng.range(0, 1) * P.spread * k, rng.range(-1, 1) * P.spread * k);
    }
  }
  // A slam landing: a ring of puffs round (x, y).
  function puffRing(x, y, n) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      puff(x + Math.cos(a) * F.ringRadius, y + Math.sin(a) * F.ringRadius, 0, a);
    }
  }
  // A clay star beside an impact, facing the camera: small, big, then turned.
  function addStar(x, y, z) {
    const S = F.star;
    const m = new THREE.Mesh(star, starMat);
    const a = rng.range(0, Math.PI * 2);
    m.position.set(x + Math.cos(a) * S.offset, z + S.up, y + Math.sin(a) * S.offset);
    m.scale.setScalar(S.size[0]);
    scene.add(m);
    stars.push({ m, age: 0, spin: rng.range(-1, 1) });
  }
  // Crumbs: n small chips in a colour, thrown out from (x, y, z); they land and stay flat.
  function crumbs(x, y, z, color, n) {
    const K = F.crumb;
    const mat = matOf(color);
    for (let i = 0; i < n && bits.length < K.max + F.worm.max; i++) {
      const m = new THREE.Mesh(chip, mat);
      m.scale.set(range(K.size), range(K.size) * 0.6, range(K.size));
      m.position.set(x, z + F.throwFrom, y);
      m.rotation.set(rng.range(0, 6), rng.range(0, 6), rng.range(0, 6));
      const a = rng.range(0, Math.PI * 2);
      const s = range(K.speed);
      scene.add(m);
      bits.push({ m, vx: Math.cos(a) * s, vy: range(K.up), vz: Math.sin(a) * s, ttl: range(K.life), r: m.scale.y });
    }
    trim(K.max + F.worm.max);
  }
  // Worm confetti: n rolled clay worms thrown up from (x, y); they stay where they land.
  function worms(x, y, n) {
    const Wm = F.worm;
    for (let i = 0; i < n; i++) {
      const mat = matOf(Wm.colors[i % Wm.colors.length], C.limb);
      const m = new THREE.Mesh(worm, mat);
      m.scale.set(range(Wm.length), 1, 1);
      m.position.set(x, F.throwFrom, y);
      m.rotation.set(rng.range(0, 6), rng.range(0, 6), rng.range(0, 6));
      const a = rng.range(0, Math.PI * 2);
      const s = range(Wm.speed);
      scene.add(m);
      bits.push({ m, vx: Math.cos(a) * s, vy: range(Wm.up), vz: Math.sin(a) * s, ttl: range(Wm.life), r: Wm.radius });
    }
    trim(F.crumb.max + Wm.max);
  }
  function trim(max) {
    while (bits.length > max) scene.remove(bits.shift().m);
  }
  // A clay splat on the floor in a colour (already darkened by the caller), the oldest going past the cap.
  function floorSplat(x, y, color) {
    const S = C.splat;
    const shape = new THREE.Shape();
    const r = range(S.radius);
    for (let i = 0; i <= S.points; i++) {
      const a = (i / S.points) * Math.PI * 2;
      const rr = r * (1 - S.jag * rng.next() * (i % 2));
      if (i === 0) shape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else shape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: S.thick, bevelEnabled: true, bevelThickness: S.thick, bevelSize: S.thick * 2, bevelSegments: 2 });
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, matOf(color, C.finishes.thumbed));
    m.position.set(x, S.lift, y);
    m.rotation.y = rng.range(0, Math.PI * 2);
    m.receiveShadow = true;
    scene.add(m);
    splats.push(m);
    while (splats.length > F.floorSplats) {
      const old = splats.shift();
      scene.remove(old);
      old.geometry.dispose();
    }
    return m;
  }

  // One tick of everything (dt: the tick's seconds).
  function tick(dt, camera) {
    for (let i = puffs.length - 1; i >= 0; i--) {
      const q = puffs[i];
      q.age += dt;
      if (q.age >= q.life) {
        scene.remove(q.g);
        puffs.splice(i, 1);
        continue;
      }
      q.g.position.x += q.vx * dt;
      q.g.position.z += q.vz * dt;
      q.g.position.y += P.rise * dt;
      swap(q);
    }
    const S = F.star;
    for (let i = stars.length - 1; i >= 0; i--) {
      const q = stars[i];
      q.age += dt;
      if (q.age >= S.life) {
        scene.remove(q.m);
        stars.splice(i, 1);
        continue;
      }
      const k = Math.min(S.size.length - 1, Math.floor((q.age / S.life) * S.size.length));
      q.m.scale.setScalar(S.size[k]);
      if (camera) q.m.quaternion.copy(camera.quaternion);
      if (k === S.size.length - 1) q.m.rotateZ(S.turn * q.spin);
    }
    for (let i = bits.length - 1; i >= 0; i--) {
      const q = bits[i];
      q.ttl -= dt;
      if (q.ttl <= 0) {
        scene.remove(q.m);
        bits.splice(i, 1);
        continue;
      }
      if (q.flat) continue;
      q.vy -= F.gravity * dt;
      q.m.position.x += q.vx * dt;
      q.m.position.y += q.vy * dt;
      q.m.position.z += q.vz * dt;
      q.m.rotation.x += dt * F.spin[0];
      q.m.rotation.y += dt * F.spin[1];
      if (q.m.position.y <= q.r) {
        // Landed: it lies flat where it fell.
        q.m.position.y = q.r;
        q.m.rotation.set(0, q.m.rotation.y, 0);
        q.flat = true;
      }
    }
  }

  return {
    puff, puffRing, star: addStar, crumbs, worms, floorSplat,
    // Real seconds; the effects step at fx.rate a second.
    update(dt, camera) {
      acc += dt;
      const step = 1 / F.rate;
      if (acc < step) return;
      const d = Math.min(acc, step * 3);
      acc = 0;
      tick(d, camera);
    },
    // The art board: run `seconds` of ticks at once (thrown pieces land), or one tiny tick to shape what was just
    // placed; nothing moves after (the board doesn't call update).
    freeze(camera, seconds = 0) {
      const n = Math.round(seconds * F.rate);
      for (let i = 0; i < n; i++) tick(1 / F.rate, camera);
      tick(1e-3, camera);
    },
    counts: () => ({ puffs: puffs.length, stars: stars.length, bits: bits.length, splats: splats.length }),
    clear() {
      for (const q of puffs) scene.remove(q.g);
      for (const q of stars) scene.remove(q.m);
      for (const q of bits) scene.remove(q.m);
      for (const m of splats) { scene.remove(m); m.geometry.dispose(); }
      puffs.length = stars.length = bits.length = splats.length = 0;
    },
  };
}

// A flat star with points points (outer radius 1, inner `inner`), a little thick, centred on its middle.
function starGeometry(S) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= S.points * 2; i++) {
    const a = (i / (S.points * 2)) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? S.inner : 1;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: S.thick, bevelEnabled: true, bevelThickness: S.thick * 0.6, bevelSize: S.thick * 0.6, bevelSegments: 2 });
  geo.center();
  return geo;
}

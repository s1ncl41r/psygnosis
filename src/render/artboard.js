// The debug art board (#artboard or ?artboard): every material, shape and effect at once.
// Anything new in the material library, shapes or effects appears here.
// Rows, back to front: material swatches; the bank, hoop and wall; defenders (each type and state);
// the player's poses, loot and props; rings and a frozen particle burst. Every floating word is listed.
import * as THREE from 'three';
import { createMaterials } from './materials/index.js';
import {
  buildBlock, buildCourt, buildDefender, buildPlayer, buildProp, buildRing, buildStars, buildWall, setLean, setSquash, setWall,
} from './shapes.js';
import { buildLights } from './lights.js';
import { createRenderer, exitSpots } from './view.js';
import { t, stringIds } from '../i18n/index.js';

export function createArtboard(canvas, looks, rules, wordsLayer) {
  const renderer = createRenderer(canvas, looks);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(looks.colors.background);
  scene.add(buildLights(looks));
  const mats = createMaterials(looks);
  const gap = 1.6;
  const row = (items, z, each) => items.forEach((item, i) => each(item, (i - (items.length - 1) / 2) * gap, z));

  scene.add(buildCourt(looks, mats, exitSpots(looks, rules), { radius: rules.bankRadius, hoopHeight: rules.hoopHeight }));
  const wall = buildWall(looks, mats);
  setWall(wall, looks, 30);
  scene.add(wall);

  // Back row: one swatch sphere per material.
  row(Object.keys(mats), -7, (name, x, z) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.4, 24, 12), mats[name]);
    m.position.set(x, 0.4, z);
    m.castShadow = true;
    scene.add(m);
  });

  // Defenders: bumper (stalk, wind-up flash, charge), grabber, grabber carrying, hugger, hugger clinging, dizzy.
  const c = looks.colors;
  const defs = [
    ['bumper', (g) => g], ['bumper', (g) => tint(g, c.white, c.dangerGlow)], ['bumper', (g) => tint(g, c.danger, c.dangerGlow)],
    ['grabber', (g) => g], ['grabber', (g) => carry(g, rules.grabber.radius)],
    ['hugger', (g) => g], ['hugger', (g) => tint(g, c.huggerClinging)],
    ['bumper', (g) => dizzy(g, rules.bumper.radius)],
  ];
  function tint(g, color, glow) {
    const body = g.getObjectByName('body');
    body.material.color.setHex(color);
    if (glow !== undefined) body.material.emissive.setHex(glow);
    return g;
  }
  function carry(g, r) {
    const b = buildBlock(looks, mats);
    b.material = mats.loot;
    b.position.y = r + rules.grabber.carryLift;
    g.add(b);
    return g;
  }
  function dizzy(g, r) {
    g.children.forEach((k) => k.rotation.set(0.6, 0, 0.5));
    const s = buildStars(looks, mats);
    s.position.y = r + looks.stars.above;
    g.add(s);
    return g;
  }
  row(defs, 3.2, ([type, dress], x, z) => {
    const r = rules[type].radius;
    const g = dress(buildDefender(type, r, looks, mats));
    g.position.set(x, r, z);
    scene.add(g);
  });

  // Player poses: rest, stretched, squashed, flattened mid-tackle (leaning), in the air; then loot and props.
  const sq = looks.squash;
  const poses = [[sq.rest, 0, 0], [sq.max, 0, 0], [sq.min, 0, 0], [sq.tackleRest, looks.tackleLean, 0], [sq.rest, 0, 1.4]];
  row(poses, 5.6, ([s, lean, y], x, z) => {
    const p = buildPlayer(looks, mats);
    setSquash(p, s);
    setLean(p, lean);
    p.position.set(x - 3, y, z);
    scene.add(p);
  });
  const dim = buildBlock(looks, mats);
  dim.position.set(3, looks.lootSize / 2, 5.6);
  const bright = buildBlock(looks, mats);
  bright.material = mats.loot;
  bright.position.set(3.8, looks.lootSize / 2, 5.6);
  scene.add(dim, bright);
  const ball = buildProp({ kind: 'ball', r: rules.bigBall.radius }, looks, mats);
  ball.position.set(-9, rules.bigBall.radius, 1);
  const crate = buildProp({ kind: 'crate', half: [rules.crate.half, rules.crate.half, rules.crate.half] }, looks, mats);
  crate.position.set(-9, rules.crate.half, 5.2);
  const ramp = buildProp({ kind: 'ramp', half: rules.ramp.half }, looks, mats);
  ramp.position.set(9, rules.ramp.height, 1.5);
  ramp.rotation.z = rules.ramp.tilt;
  scene.add(ball, crate, ramp);

  // Rings at half expansion, and a frozen burst of particles.
  const ringSpecs = [looks.rings.land, looks.rings.slamLand, looks.rings.bank];
  let rx = -10;
  for (const spec of ringSpecs) {
    const mat = mats.impactRing.clone();
    mat.opacity = spec.opacity / 2;
    const ring = buildRing(looks, spec, mat);
    const half = (spec.from + spec.to) / 2;
    ring.scale.setScalar(half / spec.to);
    ring.position.set(rx + half, ring.position.y, 8.2);
    scene.add(ring);
    rx += half * 2 + 0.8;
  }
  const P = looks.particles;
  const partGeo = new THREE.BoxGeometry(P.size, P.size, P.size);
  ['rim', 'loot', 'white', 'danger'].forEach((name, k) => {
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(partGeo, mats[name]);
      const a = (i / 8) * Math.PI * 2;
      m.position.set(9 + k * 1.3 + Math.cos(a) * 0.5, 0.4 + (i % 3) * 0.25, 7.5 + Math.sin(a) * 0.5);
      m.rotation.set(a, a * 2, 0);
      scene.add(m);
    }
  });

  // Every floating word, in its style, as a list down the left.
  if (wordsLayer) {
    const list = document.createElement('div');
    list.style.cssText = 'position:absolute;left:12px;top:12px;display:grid;gap:2px;text-shadow:0 1px 3px #000;font-weight:700';
    for (const id of stringIds().filter((s) => s.startsWith('word.'))) {
      const el = document.createElement('div');
      el.textContent = t(id, { n: 3 });
      el.style.color = id === 'word.points' ? looks.words.points.color : looks.words.plain.color;
      list.appendChild(el);
    }
    wordsLayer.appendChild(list);
  }

  const camera = new THREE.PerspectiveCamera(looks.camFov, 1, looks.camNear, looks.camFar);
  const tilt = THREE.MathUtils.degToRad(looks.camTiltDeg);
  camera.position.set(0, Math.sin(tilt) * 22, Math.cos(tilt) * 22 + 1);
  camera.lookAt(0, 0, 1);

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }
  resize();
  globalThis.addEventListener?.('resize', resize);

  return {
    draw() {
      renderer.render(scene, camera);
    },
  };
}

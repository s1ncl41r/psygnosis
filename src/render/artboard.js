// The debug art board (#artboard or ?artboard): every material, shape and effect at once.
// Anything new in the material library, shapes or effects appears here.
import * as THREE from 'three';
import { createMaterials } from './materials/index.js';
import { buildCourt, buildPlayer, buildRing, setSquash } from './shapes.js';
import { buildLights } from './lights.js';
import { createRenderer } from './view.js';

export function createArtboard(canvas, looks) {
  const renderer = createRenderer(canvas, looks);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(looks.colors.background);
  scene.add(buildLights(looks));
  const mats = createMaterials(looks);
  const spacing = looks.playerRadius * 4;

  scene.add(buildCourt(looks, mats));

  // Back row: one swatch sphere per material.
  const names = Object.keys(mats);
  names.forEach((name, i) => {
    const swatch = new THREE.Mesh(
      new THREE.SphereGeometry(looks.playerRadius, looks.playerSegments, looks.playerSegments / 2),
      mats[name],
    );
    swatch.name = `material:${name}`;
    // Two rows back, so the airborne player in the middle row doesn't cover a swatch.
    swatch.position.set((i - (names.length - 1) / 2) * spacing, looks.playerRadius, -spacing * 2);
    swatch.castShadow = true;
    scene.add(swatch);
  });

  // Middle row: the player at rest, stretched (jump), squashed (landing), flattened (tackle), and in the air.
  const sq = looks.squash;
  const poses = [
    { s: sq.rest, y: 0 },
    { s: sq.max, y: 0 },
    { s: sq.min, y: 0 },
    { s: sq.tackleRest, y: 0 },
    { s: sq.rest, y: looks.playerRadius * 3 },
  ];
  poses.forEach((pose, i) => {
    const p = buildPlayer(looks, mats);
    p.rotation.y = Math.PI / 2;
    setSquash(p, pose.s);
    p.position.set((i - (poses.length - 1) / 2) * spacing, pose.y, 0);
    scene.add(p);
  });

  // Front row: the landing ring and the slam ring, each at half its expansion.
  const ringSpecs = [looks.rings.land, looks.rings.slamLand];
  let rx = -spacing * 1.5;
  for (const spec of ringSpecs) {
    const mat = mats.impactRing.clone();
    mat.opacity = spec.opacity / 2;
    const ring = buildRing(looks, spec, mat);
    const half = (spec.from + spec.to) / 2;
    ring.scale.setScalar(half / spec.to);
    ring.position.set(rx + half, ring.position.y, spacing * 1.5);
    scene.add(ring);
    rx += half * 2 + spacing / 2;
  }

  const camera = new THREE.PerspectiveCamera(looks.camFov, 1, looks.camNear, looks.camFar);
  const tilt = THREE.MathUtils.degToRad(looks.camTiltDeg);
  const dist = looks.camDistance * 0.75;
  camera.position.set(0, Math.sin(tilt) * dist, Math.cos(tilt) * dist);
  camera.lookAt(0, 0, 0);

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

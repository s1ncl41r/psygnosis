// The debug art board (open the game with ?artboard): every material, shape and effect at once.
// Anything new in the material library or shapes appears here.
import * as THREE from 'three';
import { createMaterials } from './materials/index.js';
import { buildCourt, buildPlayer } from './shapes.js';
import { buildLights } from './lights.js';

export function createArtboard(canvas, looks) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, looks.maxPixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(looks.colors.background);
  scene.add(buildLights(looks));
  const mats = createMaterials(looks);

  // Shapes: the court with the player on it.
  scene.add(buildCourt(looks, mats));
  const player = buildPlayer(looks, mats);
  player.rotation.y = Math.PI / 2;
  scene.add(player);

  // Materials: one swatch sphere each, in a row across the court.
  const names = Object.keys(mats);
  const spacing = looks.playerRadius * 4;
  names.forEach((name, i) => {
    const swatch = new THREE.Mesh(
      new THREE.SphereGeometry(looks.playerRadius, looks.playerSegments, looks.playerSegments / 2),
      mats[name],
    );
    swatch.name = `material:${name}`;
    swatch.position.set((i - (names.length - 1) / 2) * spacing, looks.playerRadius, -spacing);
    swatch.castShadow = true;
    scene.add(swatch);
  });

  const camera = new THREE.PerspectiveCamera(looks.camFov, 1, looks.camNear, looks.camFar);
  const tilt = THREE.MathUtils.degToRad(looks.camTiltDeg);
  const dist = looks.camDistance / 2;
  camera.position.set(0, Math.sin(tilt) * dist, Math.cos(tilt) * dist);
  camera.lookAt(0, 0, -spacing / 2);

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

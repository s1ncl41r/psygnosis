// The renderer: owns the three.js scene and draws whatever the sim says. It reads sim state, never changes it.
import * as THREE from 'three';
import { createMaterials } from './materials/index.js';
import { buildCourt, buildPlayer } from './shapes.js';
import { buildLights } from './lights.js';
import { createFollowCamera } from './followCamera.js';

export function createView(canvas, looks) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, looks.maxPixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(looks.colors.background);

  const mats = createMaterials(looks);
  scene.add(buildCourt(looks, mats));
  scene.add(buildLights(looks));
  const player = buildPlayer(looks, mats);
  scene.add(player);

  const follow = createFollowCamera(looks, 1);

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    follow.resize(w / Math.max(1, h));
  }
  resize();
  globalThis.addEventListener?.('resize', resize);

  return {
    scene,
    materials: mats,
    // world: the sim world. alpha: 0..1 blend between the previous and current step. dt: frame seconds.
    draw(world, alpha, dt) {
      const p = world.player;
      const x = p.prevX + (p.x - p.prevX) * alpha;
      const z = p.prevY + (p.y - p.prevY) * alpha;
      player.position.set(x, 0, z);
      player.rotation.y = -p.facing;
      follow.update(x, z, p.vx, p.vy, dt);
      renderer.render(scene, follow.camera);
    },
  };
}

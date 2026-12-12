// The creature lab's surroundings (WO6): tone mapping at the lab's exposure (Neutral since WO7; ACES shelved), soft-box reflections from
// code-made glowing panels (blurred into an environment map once, with PMREM), fog, the lab's court colours,
// and specks drifting in the air. Every number is in looks.labScene.
import * as THREE from 'three';
import { makeRng } from '../rng.js';

// court: the sim's court helper (shape, radius, halfW, halfD), so the fog knows where the court ends.
export function applyLabScene(renderer, scene, looks, mats, court) {
  const L = looks.labScene;
  renderer.toneMapping = THREE[`${L.toneMapping}ToneMapping`];
  renderer.toneMappingExposure = L.exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // Soft boxes.
  const es = new THREE.Scene();
  es.background = new THREE.Color(L.envBackground);
  const panels = [];
  for (const p of L.panels) {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(p.color).multiplyScalar(p.k), side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(p.size[0], p.size[1]), mat);
    m.position.set(...p.at);
    m.lookAt(0, 0, 0);
    es.add(m);
    panels.push(m);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(es, L.envBlur).texture;
  pmrem.dispose();
  for (const m of panels) { m.geometry.dispose(); m.material.dispose(); }

  scene.background = new THREE.Color(L.background);
  // WO7: the court and everything on it are never fogged. Fog starts margin past the court's farthest point
  // from the camera and is full depth after that, so it only darkens what lies beyond the rim. Set every frame
  // from wherever the camera is (it follows the player, and the tuning panel can change its distance).
  scene.fog = new THREE.Fog(L.fog.color, 1, 2);
  const fogNow = { near: 0, far: 0, courtFar: 0 };
  function fitFog(camera) {
    const c = camera.position;
    let far;
    if (court.shape === 'rect') {
      far = 0;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) far = Math.max(far, Math.hypot(c.x - sx * court.halfW, c.y, c.z - sz * court.halfD));
    } else {
      far = Math.hypot(Math.hypot(c.x, c.z) + court.radius, c.y);
    }
    scene.fog.near = far + L.fog.margin;
    scene.fog.far = scene.fog.near + L.fog.depth;
    Object.assign(fogNow, { near: scene.fog.near, far: scene.fog.far, courtFar: far, camera: { x: c.x, y: c.y, z: c.z } });
  }

  // (WO27) The clay look keeps the lab's soft boxes, fog fit and specks. (WO28) Its studio light's exposure only with
  // looks.clay.studioLight; its plum fog, background and clay court only on the shelved clay set (looks.clay.set).
  // The court in the lab's colours (the clay set swaps its own court materials in; these stay for the old set).
  mats.court.color.setHex(L.court);
  mats.court.roughness = L.courtRoughness;
  mats.court.envMapIntensity = L.courtEnv;
  mats.rim.color.setHex(L.rim);
  mats.dark.color.setHex(L.dark);
  if (mats.line) mats.line.color.setHex(L.line);
  const K = looks.clay.light;
  // clayLook: the clay look with creature art. Swappable while running (the Clay group's Set and Studio light).
  function useClay(clayLook) {
    renderer.toneMappingExposure = clayLook && looks.clay.studioLight ? K.exposure : L.exposure;
    const claySet = clayLook && looks.clay.set === 'clay';
    scene.background = new THREE.Color(claySet ? K.background : L.background);
    scene.fog.color.set(claySet ? K.fog : L.fog.color);
  }
  useClay(looks.creatureArt && looks.style === 'clay');

  // Specks drifting slowly upward, wrapping round.
  const S = L.specks;
  const rng = makeRng('lab-specks');
  const pos = new Float32Array(S.count * 3);
  const rise = new Float32Array(S.count);
  for (let i = 0; i < S.count; i++) {
    pos[i * 3] = rng.range(-S.spread[0] / 2, S.spread[0] / 2);
    pos[i * 3 + 1] = rng.range(0, S.spread[1]);
    pos[i * 3 + 2] = rng.range(-S.spread[2] / 2, S.spread[2] / 2);
    rise[i] = rng.range(S.drift[0], S.drift[1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const specks = new THREE.Points(g, new THREE.PointsMaterial({ color: S.color, size: S.size, transparent: true, opacity: S.opacity, depthWrite: false }));
  specks.name = 'specks';
  scene.add(specks);
  return {
    // The fog now, the court's farthest point from the camera, and the camera (three.js axes).
    fog: () => JSON.parse(JSON.stringify(fogNow)),
    // (WO28) Re-apply the clay look's exposure, background and fog after its Set or Studio light changed.
    useClay,
    // (WO19) Fit the fog to another court (the pitch, or back to the round court).
    setCourt(c) {
      court = c;
    },
    update(dt, camera) {
      fitFog(camera);
      for (let i = 0; i < S.count; i++) {
        let y = pos[i * 3 + 1] + rise[i] * dt;
        if (y > S.wrap) y -= S.wrap;
        pos[i * 3 + 1] = y;
      }
      g.attributes.position.needsUpdate = true;
    },
  };
}

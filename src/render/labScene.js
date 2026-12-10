// The creature lab's surroundings (WO6): ACES tone mapping at the lab's exposure, soft-box reflections from
// code-made glowing panels (blurred into an environment map once, with PMREM), fog, the lab's court colours,
// and specks drifting in the air. Every number is in looks.labScene.
import * as THREE from 'three';
import { makeRng } from '../rng.js';

export function applyLabScene(renderer, scene, looks, mats) {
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
  scene.fog = new THREE.Fog(L.fog.color, L.fog.near, L.fog.far);

  // The court in the lab's colours.
  mats.court.color.setHex(L.court);
  mats.court.roughness = L.courtRoughness;
  mats.court.envMapIntensity = L.courtEnv;
  mats.rim.color.setHex(L.rim);
  mats.dark.color.setHex(L.dark);
  if (mats.line) mats.line.color.setHex(L.line);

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
    update(dt) {
      for (let i = 0; i < S.count; i++) {
        let y = pos[i * 3 + 1] + rise[i] * dt;
        if (y > S.wrap) y -= S.wrap;
        pos[i * 3 + 1] = y;
      }
      g.attributes.position.needsUpdate = true;
    },
  };
}

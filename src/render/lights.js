// One directional key light with soft shadows, plus a soft hemisphere fill.
import * as THREE from 'three';
import { courtReach } from '../sim/court.js';

// Fit a directional light's shadow camera to the court plus a margin.
function fitShadow(light, looks, court, distance) {
  light.castShadow = true;
  light.shadow.mapSize.set(looks.shadowMapSize, looks.shadowMapSize);
  light.shadow.radius = looks.shadowRadius;
  light.shadow.bias = looks.shadowBias;
  light.shadow.normalBias = looks.shadowNormalBias;
  const half = courtReach(court) + looks.shadowMargin;
  const cam = light.shadow.camera;
  cam.left = -half;
  cam.right = half;
  cam.top = half;
  cam.bottom = -half;
  cam.near = looks.shadowNear;
  cam.far = distance * 2;
  cam.updateProjectionMatrix();
}

// The creature lab's rig (WO6): a soft key light up and to the left (it casts the shadow map, for blocks,
// props, the rim and the hoop), a cool rim light from behind, and a low hemisphere fill. Returns the group;
// group.userData.key is the key light (the creature skins need its direction).
export function buildLabLights(looks, court) {
  const L = looks.labScene;
  const group = new THREE.Group();
  group.name = 'lights';
  const k = L.legacyLightScale;
  group.add(new THREE.HemisphereLight(L.hemi.sky, L.hemi.ground, L.hemi.intensity * k));
  const key = new THREE.DirectionalLight(L.key.color, L.key.intensity * k);
  key.position.copy(new THREE.Vector3(...L.key.from).normalize().multiplyScalar(looks.sunDistance));
  fitShadow(key, looks, court, looks.sunDistance);
  const rim = new THREE.DirectionalLight(L.rimLight.color, L.rimLight.intensity * k);
  rim.position.set(...L.rimLight.from);
  group.add(key, key.target, rim);
  group.userData.key = key;
  group.userData.keyIntensity = key.intensity; // (WO28) the clay flicker can shift these lights too
  return group;
}

// (WO27) The clay look's studio: a warm key with soft shadows, a cool rim and a hemisphere fill (looks.clay.light).
// group.userData.key is the key light; userData.keyIntensity its base intensity (the flicker shifts it).
export function buildClayLights(looks, court) {
  const L = looks.clay.light;
  const group = new THREE.Group();
  group.name = 'lights';
  group.add(new THREE.HemisphereLight(L.hemi.sky, L.hemi.ground, L.hemi.intensity));
  const key = new THREE.DirectionalLight(L.key.color, L.key.intensity);
  key.position.copy(new THREE.Vector3(...L.key.from).normalize().multiplyScalar(looks.sunDistance));
  fitShadow(key, looks, court, looks.sunDistance);
  const rim = new THREE.DirectionalLight(L.rim.color, L.rim.intensity);
  rim.position.set(...L.rim.from);
  group.add(key, key.target, rim);
  group.userData.key = key;
  group.userData.keyIntensity = L.key.intensity;
  return group;
}

// court: from the sim's court helper (src/sim/court.js), so the shadows cover whatever shape it is.
// The grey-box rig: shelved while looks.creatureArt is on.
export function buildLights(looks, court) {
  const group = new THREE.Group();
  group.name = 'lights';

  const fill = new THREE.HemisphereLight(looks.colors.fillSky, looks.colors.fillGround, looks.fillIntensity);
  group.add(fill);

  const sun = new THREE.DirectionalLight(looks.colors.sunLight, looks.sunIntensity);
  const from = new THREE.Vector3(...looks.sunFrom).normalize().multiplyScalar(looks.sunDistance);
  sun.position.copy(from);
  sun.target.position.set(0, 0, 0);
  // Fit the shadow camera to the court plus a margin.
  fitShadow(sun, looks, court, looks.sunDistance);

  group.add(sun);
  group.add(sun.target);
  group.userData.key = sun;
  return group;
}

// (WO19) Refit either rig's shadow-casting light to another court (the pitch, or back to the round court).
export function fitLights(group, looks, court) {
  fitShadow(group.userData.key, looks, court, looks.sunDistance);
}

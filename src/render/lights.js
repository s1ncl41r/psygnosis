// One directional key light with soft shadows, plus a soft hemisphere fill.
import * as THREE from 'three';
import { courtReach } from '../sim/court.js';

// court: from the sim's court helper (src/sim/court.js), so the shadows cover whatever shape it is.
export function buildLights(looks, court) {
  const group = new THREE.Group();
  group.name = 'lights';

  const fill = new THREE.HemisphereLight(looks.colors.fillSky, looks.colors.fillGround, looks.fillIntensity);
  group.add(fill);

  const sun = new THREE.DirectionalLight(looks.colors.sunLight, looks.sunIntensity);
  const from = new THREE.Vector3(...looks.sunFrom).normalize().multiplyScalar(looks.sunDistance);
  sun.position.copy(from);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(looks.shadowMapSize, looks.shadowMapSize);
  sun.shadow.radius = looks.shadowRadius;
  sun.shadow.bias = looks.shadowBias;
  sun.shadow.normalBias = looks.shadowNormalBias;

  // Fit the shadow camera to the court plus a margin.
  const half = courtReach(court) + looks.shadowMargin;
  const cam = sun.shadow.camera;
  cam.left = -half;
  cam.right = half;
  cam.top = half;
  cam.bottom = -half;
  cam.near = looks.shadowNear;
  cam.far = looks.sunDistance * 2;
  cam.updateProjectionMatrix();

  group.add(sun);
  group.add(sun.target);
  return group;
}

// Follow camera: tilted down at the court, eases after the player, and looks a little ahead of where it's heading.
import * as THREE from 'three';

export function createFollowCamera(looks, aspect) {
  const camera = new THREE.PerspectiveCamera(looks.camFov, aspect, looks.camNear, looks.camFar);
  const tilt = THREE.MathUtils.degToRad(looks.camTiltDeg);
  // Offset from the look-at point back toward the viewer (+z) and up.
  const offset = new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt)).multiplyScalar(looks.camDistance);
  const focus = new THREE.Vector3();
  const wanted = new THREE.Vector3();
  let placed = false;

  function place() {
    camera.position.copy(focus).add(offset);
    camera.lookAt(focus);
  }

  return {
    camera,
    // x, z: where the player is drawn. vx, vz: its velocity. dt: frame seconds.
    update(x, z, vx, vz, dt) {
      wanted.set(x + vx * looks.camLookAhead, 0, z + vz * looks.camLookAhead);
      if (!placed) {
        focus.copy(wanted);
        placed = true;
      } else {
        focus.lerp(wanted, 1 - Math.exp(-looks.camFollow * dt));
      }
      place();
    },
    resize(aspect2) {
      camera.aspect = aspect2;
      camera.updateProjectionMatrix();
    },
  };
}

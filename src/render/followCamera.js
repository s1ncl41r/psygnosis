// Follow camera: tilted down at the court, eases after the player, and looks a little ahead of where it's heading.
// Distance is read from looks every frame, so the tuning panel can change it live.
import * as THREE from 'three';

export function createFollowCamera(looks, aspect) {
  const camera = new THREE.PerspectiveCamera(looks.camFov, aspect, looks.camNear, looks.camFar);
  const offset = new THREE.Vector3();
  const focus = new THREE.Vector3();
  const wanted = new THREE.Vector3();
  let placed = false;

  return {
    camera,
    // Where the camera looks (three.js axes), for checks (WO19).
    focus,
    // (WO24) A distance to use in place of looks.camDistance (the arena's), or null.
    distance: null,
    // x, y: where the player is drawn (sim axes). vx, vy: its velocity. dt: frame seconds.
    // shake: a three.js offset added to the camera position this frame. z: (WO21) the focus's height (sim z),
    // already eased by the caller (Downward's floors); 0 elsewhere.
    update(x, y, vx, vy, dt, shake, z = 0) {
      wanted.set(x + vx * looks.camLookAhead, 0, y + vy * looks.camLookAhead);
      if (!placed) {
        focus.copy(wanted);
        placed = true;
      } else {
        focus.lerp(wanted, 1 - Math.exp(-looks.camFollow * dt));
      }
      focus.y = z;
      const tilt = THREE.MathUtils.degToRad(looks.camTiltDeg);
      offset.set(0, Math.sin(tilt), Math.cos(tilt)).multiplyScalar(this.distance ?? looks.camDistance);
      camera.position.copy(focus).add(offset);
      if (shake) camera.position.add(shake);
      camera.lookAt(focus);
    },
    resize(aspect2) {
      camera.aspect = aspect2;
      camera.updateProjectionMatrix();
    },
  };
}

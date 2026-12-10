// Sim axes (x across, y along the court, z up) to three.js axes (x across, y up, z along the court).
// Swapping two axes is a mirror, so rotations change hand: a sim quaternion (x, y, z, w) is (-x, -z, -y, w).

export function placeAt(obj, x, y, z) {
  obj.position.set(x, z, y);
}

export function turnTo(obj, q) {
  obj.quaternion.set(-q[0], -q[2], -q[1], q[3]);
}

// A sim heading (radians from +x toward +y) as a three.js turn about the up axis.
export function headingToYaw(heading) {
  return -heading;
}

// The giant's glove and arm (WO14, from the giant study): one piece of black velvet, traced per pixel as a
// distance field inside a box that follows the hand. The arm is solved from his shoulder each frame (shoulder,
// elbow, wrist); the hand points along the forearm, tipping down toward the court as it reaches. Fingers curl
// by joint (fingerJoints), or spread open.
import * as THREE from 'three';
import { hsl } from '../materials/giant.js';

const lerp = (a, b, t) => a + (b - a) * t;
const UP = new THREE.Vector3(0, 1, 0);

// G: src/tuning/giant.js. gm: the giant's materials.
export function buildGlove(G, gm) {
  const L = G.glove;
  const { material, uniforms: U } = gm.glove();
  const root = new THREE.Group();
  root.scale.setScalar(L.scale);
  const box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  box.frustumCulled = false;
  box.renderOrder = 2;
  root.add(box);
  const fingers = L.fingers.map(([x, yaw, lens], i) => ({ i, base: new THREE.Vector3(x, 0, L.fingerZ), yaw, lens }));
  const thumb = { base: new THREE.Vector3(...L.thumb.base), yaw: L.thumb.yaw, lens: L.thumb.lens };
  const colour = hsl(L.color.h / 360, L.color.s, L.color.l);
  const v = new THREE.Vector3();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();

  // Joint points of one finger, bending down by the given curls, into the uniform array at slot*4.
  function fingerJoints(F, curls, slot) {
    const dir = (a) => v.set(Math.sin(F.yaw) * Math.cos(a), -Math.sin(a), Math.cos(F.yaw) * Math.cos(a));
    let a = 0;
    const p = F.base.clone();
    U.uJ.value[slot * 4].copy(p);
    for (let k = 0; k < 3; k++) {
      if (k < F.lens.length) {
        a += curls[k];
        p.addScaledVector(dir(a), F.lens[k]);
      }
      U.uJ.value[slot * 4 + k + 1].copy(p);
    }
  }

  return {
    root,
    // hand: where the hand is. shoulder: where the arm starts (both in the parent's space). curl: how closed (a fist is
    // L.slam.curl); open: 0..1 spread open; pitch: how far it tips down. near: 0..1 how near the court (sheen).
    pose(hand, shoulder, curl, open, pitch, near) {
      // The arm: shoulder, elbow (solved), wrist (the hand).
      const d = hand.clone().sub(shoulder);
      const dir = d.clone().normalize();
      const len = Math.min(d.length(), L.upper + L.fore - 0.01);
      const a = (L.upper * L.upper - L.fore * L.fore + len * len) / (2 * len);
      const h = Math.sqrt(Math.max(0, L.upper * L.upper - a * a));
      const pole = new THREE.Vector3(...L.pole).normalize();
      pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const elbow = shoulder.clone().addScaledVector(dir, a).addScaledVector(pole, h);
      const fore = hand.clone().sub(elbow).normalize();
      const z = fore.clone().multiplyScalar(1 - pitch * L.pitchK).add(new THREE.Vector3(0, -pitch * L.pitchK, 0)).normalize();
      let y0 = UP.clone();
      if (Math.abs(z.dot(y0)) > 0.95) y0 = new THREE.Vector3(fore.x, 0, fore.z).normalize().negate();
      const x = new THREE.Vector3().crossVectors(y0, z).normalize();
      const y = new THREE.Vector3().crossVectors(z, x);
      root.quaternion.setFromRotationMatrix(m4.makeBasis(x, y, z));
      root.position.copy(hand);
      root.updateMatrix();
      // hand, shoulder and elbow are in the glove's parent's space (the scene in the game; a shrunken group on
      // the art board), so they go into the hand's own space through its local matrix.
      const inv = m4.copy(root.matrix).invert();
      const El = elbow.clone().applyMatrix4(inv);
      const Sl = shoulder.clone().applyMatrix4(inv);
      U.uE.value.copy(El);
      U.uS.value.copy(Sl);
      // Fit the trace box: the hand, plus the arm toward the elbow and on toward the shoulder, `arm` hand units
      // of it in all (so its cut end lies off the screen, not mid-court).
      const B = L.box;
      const W = new THREE.Vector3(0, 0, -0.25);
      const toElbow = Math.min(B.arm, El.distanceTo(W));
      const far = W.clone().addScaledVector(El.clone().sub(W).normalize(), toElbow);
      const up = toElbow < B.arm ? El.clone().addScaledVector(Sl.clone().sub(El).normalize(), Math.min(B.arm - toElbow, Sl.distanceTo(El))) : far;
      const mn = new THREE.Vector3(...B.min).min(far.clone().subScalar(B.pad)).min(up.clone().subScalar(B.pad));
      const mx = new THREE.Vector3(...B.max).max(far.clone().addScalar(B.pad)).max(up.clone().addScalar(B.pad));
      const size = mx.clone().sub(mn);
      const c = mn.clone().add(mx).multiplyScalar(0.5);
      box.position.copy(c);
      box.scale.copy(size);
      U.uBoxC.value.copy(c);
      U.uBoxS.value.copy(size);
      U.uMaxT.value = size.length();
      // Fingers.
      for (const F of fingers) {
        const k = lerp(curl, L.openCurl, open);
        fingerJoints(F, L.curls.map((s) => k * s), F.i);
      }
      const T = L.thumbCurl;
      fingerJoints(thumb, [T.base[0] + lerp(curl, T.open[0], open) * T.k[0], T.base[1] + lerp(curl, T.open[1], open) * T.k[1]], 4);
      U.uSheen.value = lerp(L.sheen[0], L.sheen[1], near);
      U.uCol.value.copy(colour).multiplyScalar(lerp(L.dim, 1, near));
    },
    // Each frame before drawing: the camera and the key light, in the hand's own space.
    view(camera, lightDir) {
      root.updateMatrixWorld(true);
      U.uCam.value.copy(camera.position);
      root.worldToLocal(U.uCam.value);
      root.getWorldQuaternion(q).invert();
      U.uLight.value.copy(lightDir).normalize().applyQuaternion(q);
      U.uM.value.copy(root.matrixWorld);
      U.uPV.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    },
  };
}

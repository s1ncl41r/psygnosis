// The giant's two eyes (WO14, from the giant study): sclera, iris, pupil and cornea cut by the eye opening, and
// two catch-lights. Built as children of his head; posed each frame from the acting module's pose.
import * as THREE from 'three';
import { hsl } from '../materials/giant.js';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// A cap of a sphere (the iris, the pupil), facing +z. flatUV: map the texture flat across it.
function capGeometry(r, theta, segs, flatUV) {
  const g = new THREE.SphereGeometry(r, segs[0], segs[1], 0, Math.PI * 2, 0, theta);
  if (flatUV) {
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    const m = r * Math.sin(theta);
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) / m + 1) / 2, (p.getZ(i) / m + 1) / 2);
  }
  g.rotateX(Math.PI / 2);
  return g;
}

// head: the group they hang on. G: src/tuning/giant.js. gm: the giant's materials. rng: a looks stream.
export function buildEyes(head, G, gm, rng) {
  const E = G.eyes;
  const S = E.segments;
  const sclGeo = new THREE.SphereGeometry(1, S.sclera[0], S.sclera[1]);
  const corneaGeo = new THREE.SphereGeometry(1, S.cornea[0], S.cornea[1]);
  const irisGeo = capGeometry(E.irisLift, E.irisCap, S.cap, true);
  const pupGeo = capGeometry(E.pupilLift, E.pupilCap, S.cap, false);
  const glintGeo = new THREE.SphereGeometry(1, S.glint[0], S.glint[1]);
  const red = hsl(E.red.h / 360, E.red.s, E.red.l);
  // This head's catch-lights (each head fades its own).
  const glintMat = gm.glint.clone();
  const eyes = [-1, 1].map((s) => {
    const U = { ap: { value: new THREE.Matrix4() }, top: { value: 0.7 }, bot: { value: -0.85 }, k: { value: 0 }, arch: { value: 0 }, droop: { value: 0 } };
    const mats = gm.eye(U);
    const g = new THREE.Group();
    head.add(g);
    const scale = new THREE.Group();
    g.add(scale);
    const look = new THREE.Group();
    scale.add(look);
    look.add(new THREE.Mesh(sclGeo, mats.sclera), new THREE.Mesh(irisGeo, mats.iris));
    const pup = new THREE.Mesh(pupGeo, mats.pupil);
    look.add(pup);
    const cornea = new THREE.Mesh(corneaGeo, mats.cornea);
    cornea.scale.set(...E.cornea.scale);
    cornea.position.z = E.cornea.z;
    look.add(cornea);
    const glints = E.glints.map((q) => {
      const m = new THREE.Mesh(glintGeo, glintMat);
      m.scale.setScalar(q.size);
      m.position.set(...q.at);
      scale.add(m);
      return m;
    });
    for (const m of [g, ...g.children]) m.renderOrder = 1;
    return { s, g, scale, look, pup, glints, U, mats };
  });
  const lp = new THREE.Vector3();

  return {
    eyes,
    // pose: from the acting module. target: where they look (world). light: 0..1, how much light they catch.
    update(pose, target, light) {
      const { M, P, blink } = pose;
      const L = E.lids;
      const tr = Math.max(0, M.trem);
      const red01 = clamp(M.red, 0, 1);
      const cheek = clamp(M.cheek, 0, G.face.cheek.max);
      const squeeze = Math.max(0, M.squeeze);
      for (const [i, e] of eyes.entries()) {
        const pe = P[i];
        // Brightness: the light they catch, bloodshot with fury.
        e.mats.sclera.color.setRGB(1, 1, 1).lerp(red, red01 * E.red.mix).multiplyScalar(lerp(E.dim, 1, light));
        e.mats.sclera.emissiveIntensity = lerp(E.scleraGlow[0], E.scleraGlow[1], light);
        e.mats.iris.emissiveIntensity = lerp(E.iris.emissive[0], E.iris.emissive[1], light);
        const es = E.radius * Math.max(E.minScale, M.size);
        e.g.position.set(e.s * E.spacing + (rng.next() - 0.5) * tr * E.tremble, -M.sag * E.radius * E.sag + (rng.next() - 0.5) * tr * E.tremble, M.z * E.radius * E.bulge);
        e.scale.scale.set(es * Math.max(E.minScale, M.sx + pe.sx), es * Math.max(E.minScale, M.sy + pe.sy), es);
        e.g.updateMatrixWorld(true);
        e.g.worldToLocal(lp.copy(target));
        e.look.rotation.set(
          clamp(-Math.atan2(lp.y, Math.hypot(lp.x, lp.z)), -E.look.pitch, E.look.pitch),
          clamp(Math.atan2(lp.x, lp.z), -E.look.yaw, E.look.yaw),
          0,
        );
        const pu = clamp(M.pupil + pe.pupil, E.pupilRange[0], E.pupilRange[1]);
        e.pup.scale.set(pu, pu, 1);
        e.glints[0].scale.setScalar(E.glints[0].size * (1 + E.glintGrow * Math.min(1.5, cheek)));
        // The opening: heavy lids, blinks, squeezes, per-eye squints; slant for anger; droop for sadness;
        // crescents for joy.
        const lu = clamp(M.lidU + pe.lidU + blink + squeeze * L.squeezeU, 0, 1);
        const ll = clamp(M.lidL + pe.lidL + blink * L.blinkLower + squeeze * L.squeezeL, 0, 1);
        e.U.top.value = lerp(L.open[0], L.open[1], lu) - Math.min(L.cheekMax, cheek) * L.cheekTop;
        e.U.bot.value = lerp(L.bottom[0], L.bottom[1], ll);
        e.U.k.value = e.s * M.slant * L.slant;
        e.U.droop.value = Math.max(0, -M.slant) * L.droopWorry + Math.max(0, M.sag) * L.droopSag;
        e.U.arch.value = Math.min(L.archMax, cheek) * L.arch;
        e.scale.updateMatrixWorld(true);
        e.U.ap.value.copy(e.scale.matrixWorld).invert();
      }
      glintMat.opacity = lerp(E.glintOpacity[0], E.glintOpacity[1], light);
    },
    // Where each eye's centre is (world), for the render check.
    centres: () => eyes.map((e) => e.g.getWorldPosition(new THREE.Vector3())),
  };
}

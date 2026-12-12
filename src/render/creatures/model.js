// (WO30) The generated player model: a GLB made from Sinclair's reference art (public/models/), dressed over a built
// creature. Ported from reference/model-lab.html: faceSetup, faceLayout and rayFront (the model's points recorded in
// its own space, the eyes placed in its sockets by a ray from the front) and rigSetup, rigBuild, solveLeg, rigDeform
// and rigUpdate's stalk springs and "always reach the floor" (leg bones found from the mesh, weighted, solved with two
// bones each frame, the points moved). Not ported: the lab's opening mouth (shelved), its eyes (the creature's own
// are moved into the sockets) and its own stepping (the game's stepping drives the feet).
//
// Model space: the model's feet at y 0, centred in x and z, its front toward +z (the creature's forward). Every size
// is a share of the model's height sy or width sx (looks.playerModel), so another model needs only new numbers.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { footToAnkle } from './animate.js';

const PI = Math.PI;
const V3 = THREE.Vector3;
const Y = new V3(0, 1, 0);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// One load per file, shared by the game and the art board.
const loads = new Map();
export function loadModel(url) {
  if (!loads.has(url)) loads.set(url, new Promise((ok, fail) => new GLTFLoader().load(url, ok, undefined, fail)));
  return loads.get(url);
}

// The average colour of a texture (for the lids), or null if it can't be read.
function averageColor(tex) {
  try {
    const im = tex?.image;
    if (!im) return null;
    const n = 32;
    const cv = document.createElement('canvas');
    cv.width = cv.height = n;
    const g = cv.getContext('2d');
    g.drawImage(im, 0, 0, n, n);
    const d = g.getImageData(0, 0, n, n).data;
    let r = 0;
    let gg = 0;
    let b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
    const k = 255 * (d.length / 4);
    return new THREE.Color().setRGB(r / k, gg / k, b / k, THREE.SRGBColorSpace);
  } catch {
    return null;
  }
}

// Two-bone IK in model space (the lab's solveLeg): the knee bends toward +z for bend >= 0. Sets L.K, L.A and the
// thigh and shin turns qT, qS.
const s1 = new V3();
const s2 = new V3();
const s3 = new V3();
const s4 = new V3();
function solveLeg(L, A, bend) {
  const D = s1.subVectors(A, L.H0);
  const d = clamp(D.length(), Math.abs(L.la - L.lb) + 1e-4, L.la + L.lb - 1e-4);
  D.normalize();
  const perp = s2.set(0, 0, bend >= 0 ? 1 : -1);
  perp.addScaledVector(D, -perp.dot(D));
  if (perp.lengthSq() < 1e-8) perp.set(0, 0, 1);
  perp.normalize();
  const ca = clamp((L.la * L.la + d * d - L.lb * L.lb) / (2 * L.la * d), -1, 1);
  const sa = Math.sqrt(1 - ca * ca) * Math.max(Math.abs(bend), 0.15);
  L.K.copy(L.H0).addScaledVector(D, ca * L.la).addScaledVector(perp, sa * L.la);
  // The ankle along the reach, then the shin kept its rest length.
  s3.copy(L.H0).addScaledVector(D, d).sub(L.K).normalize().multiplyScalar(L.lb);
  L.A.copy(L.K).add(s3);
  L.qT.setFromUnitVectors(s3.subVectors(L.K0, L.H0).normalize(), s4.subVectors(L.K, L.H0).normalize());
  L.qS.setFromUnitVectors(s3.subVectors(L.A0, L.K0).normalize(), s4.subVectors(L.A, L.K).normalize());
}

// Dress creature c (built from the player recipe) in the parsed GLB. M: looks.playerModel.
// Returns { update(dt): call after animate() each frame; crown(out): the top of the model's body (world);
// stats(): what the last frame did, for checks }.
export function dressCreature(c, gltf, M) {
  const T = c.T;
  const E = M.eyes;
  const LG = M.legs;
  const SK = M.stalks;
  const F = M.find;

  // The model, with geometry of its own (its points are moved every frame), in model space under the pivot.
  const root = gltf.scene.clone(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry = o.geometry.clone();
    c.geos.push(o.geometry);
    o.castShadow = false;
    o.receiveShadow = false;
    o.frustumCulled = false; // its points move: the stored bounds would go stale
  });
  const pivot = new THREE.Group();
  pivot.add(root);
  pivot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new V3());
  const ctr = box.getCenter(new V3());
  root.position.x -= ctr.x;
  root.position.y -= box.min.y;
  root.position.z -= ctr.z;
  pivot.updateMatrixWorld(true); // the pivot has no parent yet: its world is model space
  const sx = size.x;
  const sy = size.y;
  const sz = size.z;

  // Every mesh's points and normals in model space, once (the lab's faceSetup).
  const parts = [];
  let skin = null;
  const v = new V3();
  const n = new V3();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const Mm = o.matrixWorld.clone();
    const Mi = Mm.clone().invert();
    const Nm = new THREE.Matrix3().getNormalMatrix(Mm);
    const Ni = new THREE.Matrix3().getNormalMatrix(Mi);
    const pos = o.geometry.attributes.position;
    const nor = o.geometry.attributes.normal;
    const cnt = pos.count;
    const P = new Float32Array(cnt * 3);
    const N = nor ? new Float32Array(cnt * 3) : null;
    for (let i = 0; i < cnt; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(Mm);
      P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
      if (nor) {
        n.fromBufferAttribute(nor, i).applyMatrix3(Nm).normalize();
        N[i * 3] = n.x; N[i * 3 + 1] = n.y; N[i * 3 + 2] = n.z;
      }
    }
    pos.setUsage(THREE.DynamicDrawUsage);
    if (nor) nor.setUsage(THREE.DynamicDrawUsage);
    const mt = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!skin && mt?.map) skin = averageColor(mt.map);
    parts.push({ o, P, N, Mi, Ni, cnt, leg: new Int8Array(cnt), wT: new Float32Array(cnt), wS: new Float32Array(cnt), wF: new Float32Array(cnt), stk: new Int8Array(cnt), wK: new Float32Array(cnt) });
  });
  const eachPoint = (fn) => {
    for (const p of parts) for (let i = 0; i < p.cnt; i++) fn(p, i, p.P[i * 3], p.P[i * 3 + 1], p.P[i * 3 + 2]);
  };

  // --- Legs (the lab's rigBuild): hips, ankles and knees found from the points; leg 0 is the -x side. ---
  const hipY = LG.hip * sy;
  const legs = [-1, 1].map((sd) => {
    const h = new V3();
    const a = new V3();
    let nh = 0;
    let na = 0;
    eachPoint((p, i, x, y, z) => {
      if (sd * x <= 0 || Math.abs(x) > F.middle * sx || Math.abs(z) > F.depth * sz) return;
      if (y > hipY - F.hipBand[1] * sy && y < hipY - F.hipBand[0] * sy) { h.x += x; h.y += y; h.z += z; nh++; }
      if (y > F.ankleBand[0] * sy && y < F.ankleBand[1] * sy) { a.x += x; a.y += y; a.z += z; na++; }
    });
    if (!nh || !na) return null;
    h.divideScalar(nh);
    a.divideScalar(na);
    h.y = hipY;
    const k = new V3().lerpVectors(h, a, LG.knee);
    return { sd, H0: h, K0: k, A0: a, la: h.distanceTo(k), lb: k.distanceTo(a), K: k.clone(), A: a.clone(), qT: new THREE.Quaternion(), qS: new THREE.Quaternion(), target: new V3() };
  });
  const ok = !!(legs[0] && legs[1]);
  // Stalks: everything above the stalk base line, one per side.
  const baseY = SK.base * sy;
  const stalks = [-1, 1].map((sd) => {
    const b = new V3();
    let nb = 0;
    let tip = null;
    eachPoint((p, i, x, y, z) => {
      if (sd * x <= 0 || y < baseY) return;
      if (y < baseY + F.stalkBand * sy) { b.x += x; b.y += y; b.z += z; nb++; }
      if (!tip || y > tip.y) tip = new V3(x, y, z);
    });
    if (!nb || !tip) return null;
    b.divideScalar(nb);
    return { B: b, len: Math.max(tip.y - b.y, 1e-4), axis: new V3(1, 0, 0), ang: 0, a: new THREE.Vector2(), v: new THREE.Vector2(), ph: c.phase * (sd + 2) };
  });
  // Weights: thigh near the hip, shin past the knee, the foot at the bottom; the top of the leg partly with the body.
  const legR = F.legR * sx;
  const seg = new V3();
  const rel = new V3();
  let nLeg = 0;
  let nSt = 0;
  eachPoint((p, i, x, y, z) => {
    if (ok && y < hipY + F.legTop * sy) {
      const L = legs[x < 0 ? 0 : 1];
      if (y < L.A0.y + F.footBand * sy) {
        const dx = x - L.A0.x;
        const dz = z - L.A0.z;
        if (dx * dx + dz * dz < (F.footR * sx) ** 2) { p.leg[i] = x < 0 ? 1 : 2; p.wF[i] = 1; nLeg++; }
      } else {
        seg.subVectors(L.A0, L.H0);
        rel.set(x - L.H0.x, y - L.H0.y, z - L.H0.z);
        const t = rel.dot(seg) / seg.lengthSq();
        const d = rel.addScaledVector(seg, -t).length();
        if (d < legR && t > F.tRange[0] && t < F.tRange[1]) {
          const wt = 1 - smooth(LG.knee - F.kneeBlend, LG.knee + F.kneeBlend, t);
          const f = smooth(F.footFrom[0], F.footFrom[1], t);
          const body = 1 - smooth(F.bodyBlend[0], F.bodyBlend[1], t);
          p.leg[i] = x < 0 ? 1 : 2;
          p.wF[i] = f;
          p.wT[i] = wt * (1 - f) * (1 - body);
          p.wS[i] = (1 - wt) * (1 - f) * (1 - body);
          nLeg++;
        }
      }
    }
    if (y >= baseY) {
      const S = stalks[x < 0 ? 0 : 1];
      if (S) { p.stk[i] = x < 0 ? 1 : 2; p.wK[i] = smooth(0, S.len, y - S.B.y); nSt++; }
    }
  });
  // Only these points move; the rest stay as loaded.
  for (const p of parts) {
    const idx = [];
    for (let i = 0; i < p.cnt; i++) if (p.leg[i] || p.stk[i]) idx.push(i);
    p.moving = Uint32Array.from(idx);
  }

  // --- Eyes in the sockets (the lab's faceLayout and rayFront): the creature's own eyes, moved and resized. ---
  const ray = new THREE.Raycaster();
  const rayFront = (x, y) => {
    ray.set(new V3(x, y, sz * 2), new V3(0, 0, -1));
    const hits = ray.intersectObject(root, true);
    return hits.length ? hits[0].point : null;
  };
  const es = E.size * sy;
  const ey = E.height * sy;
  const Ce = T.eyes;
  c.eyes.forEach((e, i) => {
    const side = i ? 1 : -1;
    const x = side * E.spacing * sx;
    const hit = rayFront(x, ey);
    const z = hit ? hit.z : sz * E.missDepth;
    e.g.removeFromParent();
    pivot.add(e.g);
    e.g.position.set(x, ey, z - es * E.depth);
    e.er = es;
    e.n.set(0, 0, 1);
    e.axis.crossVectors(Y, e.n).normalize();
    const glint = e.pu.children[0];
    glint?.position.copy(e.n).multiplyScalar(Ce.glintOut).add(new V3(...Ce.glintOffset));
    e.ir.material.color.setHSL(E.iris / 360, T.color.iris.s, T.color.iris.l);
    e.ir.material.emissive.copy(e.ir.material.color);
  });
  // Lids in the model's skin colour; at rest at the lab's lid edge (lidRest), expressions shifted from there.
  if (skin) {
    c.lidM.color.copy(skin).multiplyScalar(E.lidShade);
    c.lidM.emissive.copy(skin);
  }
  const labLid = E.labLid[0] + (E.labLid[1] - E.labLid[0]) * E.lidRest;
  c.lidShift = PI / 2 + labLid - Ce.lidArc * PI - T.expressions.rest.lid;

  // --- Placing it: its body (feet to the stalk base) as tall as the drawn player; its feet on the court. ---
  const kRoot = (c.stand + c.H * c.S) / baseY;
  const holder = new THREE.Group();
  holder.scale.setScalar(kRoot / c.S);
  holder.position.y = -c.stand / c.S;
  holder.add(pivot);
  // (WO31) Between the body and the holder: unsquash undoes the body's squash (first, so there is no shear), unlean
  // takes back all but leanKeep of the body's lean (about the body's origin), and squash puts back squashKeep of the
  // squash, upright, about centreAt of the way up the model's body (raised there, its content lowered back).
  const BD = M.body;
  const unsquash = new THREE.Group();
  const unlean = new THREE.Group();
  const squash = new THREE.Group();
  const squashed = new THREE.Group();
  const centreY = (-c.stand + BD.centreAt * (c.stand + c.H * c.S)) / c.S;
  squash.position.y = centreY;
  squashed.position.y = -centreY;
  unsquash.add(unlean);
  unlean.add(squash);
  squash.add(squashed);
  squashed.add(holder);
  const bodyGroups = () => {
    const bs = c.body.scale;
    unsquash.scale.set(c.S / bs.x, c.S / bs.y, c.S / bs.z);
    unlean.rotation.x = -(1 - BD.leanKeep) * c.body.rotation.x;
    const q = 1 + (bs.y / c.S - 1) * BD.squashKeep;
    const w = 1 / Math.sqrt(Math.max(q, 1e-3));
    squash.scale.set(w, q, w);
  };
  // Hide the creature's own drawn parts, except the eyes (now in the pivot); the animator shows the mouth again
  // every frame, so they are hidden again after it.
  const hidden = c.body.children.slice();
  for (const l of c.legs) hidden.push(...[l.up, l.lo, l.knee, l.footM, l.ta, l.ank].filter(Boolean));
  const hide = () => { for (const o of hidden) o.visible = false; };
  hide();
  c.body.add(unsquash);

  // Where the game's rest stance puts each ankle, and where the model's own stance does (root frame, lab units): the
  // game's feet are moved by the difference, so the model keeps its own stance and the game's stepping.
  const fwd0 = new V3(0, 0, 1);
  const stance = c.legs.map((l, i) => {
    const L = legs[i];
    if (!L) return new V3();
    const g = footToAnkle(c, l, T.legs, fwd0, l.dir, new V3(), l.home);
    return new V3(L.A0.x * kRoot - g.x, 0, L.A0.z * kRoot - g.z);
  });
  const legLen = ok ? Math.min(legs[0].la + legs[0].lb, legs[1].la + legs[1].lb) : 0;
  const crouch = LG.crouch * legLen;
  let drop = 0;
  let time = 0;
  let lastY = null;
  let lastVy = 0;
  const out = legs.map(() => ({ planted: false, soleY: 0, courtY: 0, footY: 0, ankleErr: 0, knee: 0 }));
  const fwd = new V3();
  const dir = new V3();
  const w = new V3();
  const w2 = new V3();
  const tmp = new V3();
  const ankleOf = (l, i, outV) => {
    // The game's ankle across and along (footToAnkle), on the game's foot height, moved to the model's stance.
    // (WO32) A planted foot goes on the court itself, whatever height the game's foot was lifted to; the sink
    // makes up any shortfall.
    footToAnkle(c, l, T.legs, fwd, dir.copy(l.dir).applyAxisAngle(Y, c.heading), outV);
    const st = c.legStats?.[i];
    outV.y = st && st.step === -1 && st.mode === 'step' ? c.groundY ?? l.foot.y : l.foot.y;
    outV.add(w.copy(stance[i]).applyAxisAngle(Y, c.heading));
    c.world.localToWorld(outV);
    pivot.worldToLocal(outV);
    outV.y += legs[i].A0.y;
    return outV;
  };

  // Move the points (the lab's rigDeform): thigh, shin and foot moves blended by their weights; stalks bent.
  const acc = new V3();
  const nacc = new V3();
  const t = new V3();
  const qq = new THREE.Quaternion();
  function deform() {
    for (const p of parts) {
      const pos = p.o.geometry.attributes.position;
      const nor = p.o.geometry.attributes.normal;
      const { P, N } = p;
      for (const i of p.moving) {
        const x = P[i * 3];
        const y = P[i * 3 + 1];
        const z = P[i * 3 + 2];
        const lg = p.leg[i];
        if (lg) {
          const L = legs[lg - 1];
          const wT = p.wT[i];
          const wS = p.wS[i];
          const wF = p.wF[i];
          const wB = 1 - wT - wS - wF;
          acc.set(x * wB, y * wB, z * wB);
          if (N) nacc.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]).multiplyScalar(wB + wF);
          if (wT > 0) {
            acc.addScaledVector(t.set(x, y, z).sub(L.H0).applyQuaternion(L.qT).add(L.H0), wT);
            if (N) nacc.addScaledVector(t.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]).applyQuaternion(L.qT), wT);
          }
          if (wS > 0) {
            acc.addScaledVector(t.set(x, y, z).sub(L.K0).applyQuaternion(L.qS).add(L.K), wS);
            if (N) nacc.addScaledVector(t.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]).applyQuaternion(L.qS), wS);
          }
          if (wF > 0) acc.addScaledVector(t.set(x - L.A0.x + L.A.x, y - L.A0.y + L.A.y, z - L.A0.z + L.A.z), wF);
        } else {
          const S = stalks[p.stk[i] - 1];
          qq.setFromAxisAngle(S.axis, S.ang * p.wK[i]);
          acc.set(x, y, z).sub(S.B).applyQuaternion(qq).add(S.B);
          if (N) nacc.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]).applyQuaternion(qq);
        }
        acc.applyMatrix4(p.Mi);
        pos.setXYZ(i, acc.x, acc.y, acc.z);
        if (N) {
          nacc.applyMatrix3(p.Ni).normalize();
          nor.setXYZ(i, nacc.x, nacc.y, nacc.z);
        }
      }
      pos.needsUpdate = true;
      if (nor) nor.needsUpdate = true;
    }
  }

  function update(dt) {
    hide();
    bodyGroups();
    time += dt;
    const h = Math.min(dt, T.maxFrame);
    fwd.set(Math.sin(c.heading), 0, Math.cos(c.heading));
    c.space.updateMatrixWorld(true);

    // Legs: the ankles to the game's feet; whenever a foot can't reach, the model sinks inside the body until it can,
    // and eases back up when none needs it (the lab's two passes).
    if (ok) {
      for (let pass = 0; pass < 2; pass++) {
        pivot.position.y = -crouch - drop;
        pivot.updateMatrixWorld(true);
        let need = 0;
        c.legs.forEach((l, i) => {
          if (i > 1) return;
          const L = legs[i];
          const A = ankleOf(l, i, L.target);
          const r = LG.reach * (L.la + L.lb);
          const dx = A.x - L.H0.x;
          const dz = A.z - L.H0.z;
          const h2 = dx * dx + dz * dz;
          const want = h2 < r * r ? Math.sqrt(r * r - h2) : 0;
          const dy = L.H0.y - A.y;
          if (dy > want) need = Math.max(need, dy - want);
        });
        if (pass === 0) drop = need > 0 ? drop + need : drop * Math.exp(-h * LG.dropEase);
      }
      legs.forEach((L, i) => {
        solveLeg(L, L.target, LG.bend);
        // For checks: the ankle against its target, the sole against the court, the knee's bend (degrees), world.
        const o = out[i];
        const sc = pivot.matrixWorld;
        o.ankleErr = w.copy(L.A).applyMatrix4(sc).distanceTo(w2.copy(L.target).applyMatrix4(sc));
        o.soleY = w.copy(L.A).setY(L.A.y - L.A0.y).applyMatrix4(sc).y;
        const l = c.legs[i];
        o.footY = c.world.localToWorld(w.copy(l.foot)).y;
        o.courtY = c.space.localToWorld(w.set(0, c.groundY ?? 0, 0)).y;
        const st = c.legStats?.[i];
        o.planted = !!st && st.step === -1 && st.mode === 'step';
        o.knee = (w.subVectors(L.K, L.H0).angleTo(w2.subVectors(L.A, L.K)) * 180) / PI;
      });
    }

    // Stalks: springs pulled back by speed, kicked by the body's bounce, landings and jumps, swaying slowly; standing
    // up on a surprised face and leaning forward on an angry one (the lab's rigUpdate).
    const bodyY = c.body.getWorldPosition(tmp).y;
    let kick = 0;
    if (lastY !== null && dt > 0) {
      const vy = (bodyY - lastY) / dt;
      kick = clamp((vy - lastVy) * SK.kick, -SK.kickMax, SK.kickMax);
      lastVy = vy;
    }
    lastY = bodyY;
    const speed = Math.hypot(c.vx ?? 0, c.vz ?? 0) * (c.fit ?? 1);
    const vb = Math.min(speed / SK.pullAt, 1);
    const wob = SK.wobble;
    const steps = Math.max(1, Math.ceil(h / T.subStep));
    const hs = h / steps;
    stalks.forEach((S, j) => {
      if (!S) return;
      const sd = j ? 1 : -1;
      let tx = -vb * SK.pull * wob + SK.sway[0] * wob * Math.sin(time * SK.sway[1] + S.ph);
      let tz = sd * SK.side[0] * wob * Math.sin(time * SK.side[1] + S.ph * 2);
      if (SK.surprised.exprs.includes(c.expr)) { tx = SK.surprised.tilt[0]; tz = sd * SK.surprised.tilt[1]; }
      else if (SK.angry.exprs.includes(c.expr)) tx = SK.angry.tilt * wob;
      S.v.x += kick;
      for (let k = 0; k < steps; k++) {
        S.v.x += ((tx - S.a.x) * SK.stiffness - S.v.x * SK.damping) * hs;
        S.v.y += ((tz - S.a.y) * SK.stiffness - S.v.y * SK.damping) * hs;
        S.a.x += S.v.x * hs;
        S.a.y += S.v.y * hs;
      }
      S.ang = Math.hypot(S.a.x, S.a.y);
      if (S.ang > 1e-6) S.axis.set(S.a.x, 0, S.a.y).divideScalar(S.ang);
    });
    deform();
  }

  const model = {
    update,
    // The top of the model's body: the stalk base line, in the middle (world).
    crown(o) {
      o.set(0, baseY, 0);
      return pivot.localToWorld(o);
    },
    // drop: how far the model is sunk inside the body (world units, unsquashed).
    stats: () => ({ ok, nLeg, nSt, drop: drop * kRoot * (c.fit ?? 1), legs: out.map((o) => ({ ...o })) }),
  };
  c.model = model;
  return model;
}

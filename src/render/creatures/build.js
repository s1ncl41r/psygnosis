// Builds a creature from a recipe and a seed, as the creature lab's build(): lathed body, shell cap, eyes with
// iris, pupil, glint and lids, mouth line and open mouth, arms with hands, knobs, antennae, fuzz, spines,
// skirt, soft or wiry legs. Everything is in lab units; the caller scales the whole creature to fit (c.space).
//
// Returned creature c: c.space (add to the scene) holds c.root (moves and turns with the creature; holds
// c.body) and c.world (legs and antennae, placed in lab space each frame). c.mats lists every skin whose glow
// and detail animate. Looks randomness comes from c.rng, its own seeded stream.
import * as THREE from 'three';
import { makeRng } from '../../rng.js';

const PI = Math.PI;
const TAU = PI * 2;
const Y = new THREE.Vector3(0, 1, 0);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const hsl = (h, s, l) => new THREE.Color().setHSL(((h % 1) + 1) % 1, clamp(s, 0, 1), clamp(l, 0, 1));

// The body's radius at height fraction t (0 bottom, 1 top).
export function profile(sh, t, bandDepth) {
  t = clamp(t, 0, 1);
  const u = t ** sh.p;
  let r = sh.W * Math.max(4 * u * (1 - u), 0) ** sh.q;
  if (sh.bands) r *= 1 + bandDepth * Math.sin(TAU * sh.bands * t - PI / 2) * Math.sin(PI * t);
  return r;
}

function lathe(T, sh, t0, t1, mul, lip) {
  const pts = [];
  const N = T.lathePoints;
  if (lip) pts.push(new THREE.Vector2(profile(sh, t0, T.bandDepth) * T.lipIn, sh.H * t0 - T.lipDrop));
  for (let i = 0; i <= N; i++) {
    const t = lerp(t0, t1, i / N);
    pts.push(new THREE.Vector2(Math.max(profile(sh, t, T.bandDepth) * mul, 0.0005), sh.H * t));
  }
  return new THREE.LatheGeometry(pts, T.latheSegments);
}

function limbGeo(T, r0, r1, bulge, flare) {
  const L = T.legs;
  const lp = [];
  for (let j = 0; j <= L.profile; j++) {
    const lt = j / L.profile;
    lp.push(new THREE.Vector2(Math.max(lerp(r0, r1, lt) * (1 + bulge * Math.sin(PI * lt) ** 2) * (1 + flare * (1 - lt) ** 4), 0.002), lt - 0.5));
  }
  return new THREE.LatheGeometry(lp, L.sides);
}

// (WO22) The bomb's cracks: count jagged white lines on a clear canvas, seeded, in the body's lathe UVs (u round
// the body, the face at u = 0; v up it). They start anywhere round it and wander up and down the shell.
function crackTexture(X, count, rng) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = X.size;
  const g = cv.getContext('2d');
  g.strokeStyle = '#ffffff';
  g.lineWidth = X.width;
  g.lineJoin = 'round';
  g.shadowColor = '#ffffff';
  g.shadowBlur = X.width * 2;
  for (let i = 0; i < count; i++) {
    let u = rng.next();
    let v = X.area[0] + rng.next() * X.area[1];
    const du = (rng.next() - 0.5) * X.jitter * 2;
    const dv = (rng.next() < 0.5 ? -1 : 1) * X.jitter;
    g.beginPath();
    g.moveTo(u * X.size, (1 - v) * X.size);
    for (let s = 0; s < X.steps; s++) {
      u += du + (rng.next() - 0.5) * X.jitter;
      v += dv + (rng.next() - 0.5) * X.jitter;
      g.lineTo(u * X.size, (1 - v) * X.size);
    }
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

// Shared, made once per renderer: a unit sphere.
export function createCreatureKit(T) {
  const unitSphere = new THREE.SphereGeometry(1, T.eyes.sphere[0], T.eyes.sphere[1]);
  return { unitSphere };
}

// recipe: one of creatures.recipes. seed: anything makeRng takes. skins: from materials/skins.js.
// kit: from createCreatureKit. T: src/tuning/creatures.js.
// opts: { cracks } (WO22): how many cracks the bomb's cracks shell has (looks.down.bomb.cracks.count);
// { shieldArc } (WO24): the shield's arc in degrees (rules.shielder.shieldArc).
export function buildCreature(recipe, seed, skins, kit, T, opts = {}) {
  const rc = recipe;
  const rng = makeRng(`creature:${rc.name}:${seed}`);
  const rand = () => rng.next();
  const sh = T.shapes[rc.body.shape];
  const S = rc.body.size;
  const H = sh.H;
  const shell = rc.parts.shell;
  const cut = T.shellCut;
  const C = T.color;
  const K = T.skin;
  const unit = kit.unitSphere;
  const c = {
    rc, T, rng, S, H, sh,
    space: new THREE.Group(), root: new THREE.Group(), body: new THREE.Group(), world: new THREE.Group(),
    legs: [], ants: [], eyes: [], mats: [], spines: [], arms: [], geos: [], solids: [],
  };
  c.space.add(c.root, c.world);
  c.root.add(c.body);
  c.phase = rand() * TAU;
  const P = (t) => profile(sh, t, T.bandDepth);
  const surf = (t) => P(t) * (shell && t > cut ? T.shellScale : 1);
  const geo = (g) => { c.geos.push(g); return g; };
  const solid = (opts) => { const m = new THREE.MeshStandardMaterial(opts); c.solids.push(m); return m; };
  const add = (parent, mesh) => { parent.add(mesh); return mesh; };

  const h = rc.body.hue / 360;
  // (WO22) body.s and body.l, when a recipe gives them, replace the shared body colour.
  const bodyS = rc.body.s ?? (shell ? C.bodyShelled.s : C.body.s);
  const bodyL = rc.body.l ?? (shell ? C.bodyShelled.l : C.body.l);
  const bodyC = hsl(h, bodyS, bodyL);
  const shellC = hsl(h + C.shell.hueShift, C.shell.s, C.shell.l);
  // (WO22) A dark body's limbs follow the body; its grin is drawn in the accent hue so it reads.
  const dark = bodyL < C.darkBody;
  const accH = rc.body.accent != null ? rc.body.accent / 360 : h;
  const rimC = dark ? hsl(h, bodyS, bodyL * C.limbOfBody) : hsl(h, C.rim.s, C.rim.l);
  const inkC = dark ? hsl(accH, C.inkOnDark.s, C.inkOnDark.l) : hsl(h, C.ink.s, C.ink.l);
  const warm = h < C.warmBelow || h > C.warmAbove;
  const footC = new THREE.Color(warm ? C.footWarm : C.footCool);
  const inkM = solid({ color: inkC, roughness: K.ink.rough });
  const rimM = skins.gummy(rimC, c.phase, K.rim);
  const limbM = skins.gummy(rimC, c.phase, K.limb);
  c.mats.push(rimM, limbM);

  // Body.
  const skin = rc.body.skin || 'smooth';
  const glass = skin === 'translucent';
  const furry = skin === 'furry';
  const B = K.body;
  const wet = rc.body.wet ?? B.wetDefault;
  const bodyM = skins.gummy(furry ? rimC : bodyC, c.phase, {
    rough: K.defaults.rough - (wet - B.wetDefault) * B.wetRough, amp: B.amp, br: B.br, H,
    // (WO22) A dark body reflects less, so it stays near-black with a lacquer highlight.
    ...(dark ? { env: B.darkEnv } : {}),
    nuc: skin === 'smooth' ? sh.W * B.nucleusOfW : 0, rim: shell ? null : rimC, glass: glass ? B.glass : null,
  });
  c.mats.push(bodyM);
  c.bodyM = bodyM;
  const bodyG = geo(lathe(T, sh, 0, 1, 1));
  const mesh = add(c.body, new THREE.Mesh(bodyG, bodyM));
  if (glass) {
    // The far wall, seen through the body, then a nucleus and drifting specks inside.
    const backM = skins.gummy(hsl(h, C.back.s, C.back.l), c.phase, { ...K.back, H, back: true });
    c.mats.push(backM);
    const bm = add(c.body, new THREE.Mesh(bodyG, backM));
    bm.renderOrder = 2;
    mesh.renderOrder = 3;
    const nucM = skins.gummy(hsl(h + C.nucleus.hueShift, C.nucleus.s, C.nucleus.l), c.phase, K.nucleus);
    c.mats.push(nucM);
    c.nucMesh = add(c.body, new THREE.Mesh(unit, nucM));
    const ns = K.nucleus.scale;
    c.nucMesh.scale.set(sh.W * ns[0], sh.W * ns[1], sh.W * ns[2]);
    c.specks = new THREE.Group();
    const spM = solid({ color: C.speck, emissive: C.speck, emissiveIntensity: K.speck.emissive, roughness: K.speck.rough });
    const Sp = T.specks;
    for (let q = 0; q < Sp.count; q++) {
      const qt = lerp(Sp.t[0], Sp.t[1], rand());
      const qa = rand() * TAU;
      const qr = P(qt) * lerp(Sp.r[0], Sp.r[1], rand());
      const sk = add(c.specks, new THREE.Mesh(unit, spM));
      sk.scale.setScalar(lerp(Sp.size[0], Sp.size[1], rand()));
      sk.position.set(Math.sin(qa) * qr, H * (qt - K.nucleusAt), Math.cos(qa) * qr);
    }
    c.specks.position.y = H * K.nucleusAt;
    c.body.add(c.specks);
  }
  if (furry) {
    c.fur = { len: { value: T.fur.len }, lag: { value: new THREE.Vector3() }, faceY: { value: H * rc.eyes.height }, dens: { value: T.fur.density } };
    const furG = shell ? geo(lathe(T, sh, 0, cut, 1)) : bodyG;
    const n = Math.max(0, Math.round(T.furShells));
    for (let fi = 1; fi <= n; fi++) {
      const fm = skins.fur(bodyC, c.phase, fi / n, c.fur);
      c.mats.push(fm);
      add(c.body, new THREE.Mesh(furG, fm));
    }
  }
  // (WO22) The cracks shell: a copy of the body, a little larger, with glowing cracks drawn in code. Hidden until
  // the animator opens it (c.cracks.visible, c.cracksM.opacity).
  if (rc.parts.fuse) {
    c.cracksM = new THREE.MeshBasicMaterial({
      map: crackTexture(T.crackTex, opts.cracks ?? 0, rng), color: C.crack, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    c.solids.push(c.cracksM);
    c.cracks = add(c.body, new THREE.Mesh(bodyG, c.cracksM));
    c.cracks.scale.setScalar(T.crackTex.shell);
    c.cracks.visible = false;
    c.cracks.renderOrder = 4;
  }
  if (shell) {
    const shM = skins.gummy(shellC, c.phase, { ...K.shell, H });
    c.mats.push(shM);
    c.shellM = shM;
    add(c.body, new THREE.Mesh(geo(lathe(T, sh, cut, 1, T.shellScale, true)), shM));
  }
  const normalAt = (t, phi) => {
    const e = 0.012;
    const dr = (P(Math.min(t + e, 1)) - P(Math.max(t - e, 0))) / (2 * e * H);
    return new THREE.Vector3(Math.sin(phi), -dr, Math.cos(phi)).normalize();
  };

  // Eyes: a real eyeball each: sclera, iris, pupil, glint, lid.
  const E = T.eyes;
  const n = rc.eyes.count;
  const er = rc.eyes.size * (n === 1 ? E.singleScale : 1);
  const et = rc.eyes.height;
  const whiteM = solid({ color: C.sclera, emissive: C.sclera, emissiveIntensity: K.sclera.emissive, roughness: K.sclera.rough });
  const irisC = rc.eyes.iris != null ? hsl(rc.eyes.iris / 360, C.iris.s, C.iris.l) : hsl(h + C.irisAuto.hueShift, C.irisAuto.s, C.irisAuto.l);
  const irisM = solid({ color: irisC, emissive: irisC, emissiveIntensity: K.iris.emissive, roughness: K.iris.rough });
  const pupilM = solid({ color: C.pupil, roughness: K.pupil.rough });
  const glintM = new THREE.MeshBasicMaterial({ color: C.glint });
  c.solids.push(glintM);
  const socketM = solid({ color: hsl(h + C.socket.hueShift, C.socket.s, C.socket.l), roughness: K.socket.rough });
  const lidC = shell && et > cut ? shellC : bodyC;
  c.lidM = solid({ color: lidC.clone().multiplyScalar(C.lidDim), emissive: lidC, emissiveIntensity: K.lid.emissive, roughness: K.lid.rough, side: THREE.DoubleSide });
  const lidG = geo(new THREE.SphereGeometry(E.lidRadius, E.lidSegments[0], E.lidSegments[1], 0, TAU, 0, PI * E.lidArc));
  for (let i = 0; i < n; i++) {
    const phi = n === 1 ? 0 : (i ? 1 : -1) * rc.eyes.spacing;
    const nv = normalAt(et, phi);
    const r = surf(et);
    const g = new THREE.Group();
    g.position.set(Math.sin(phi) * r, H * et, Math.cos(phi) * r).addScaledVector(nv, -er * E.inset);
    if (rc.eyes.rimmed) {
      const so = add(g, new THREE.Mesh(unit, socketM));
      so.scale.setScalar(E.socketScale);
      so.position.copy(nv).multiplyScalar(-E.socketBack);
    }
    add(g, new THREE.Mesh(unit, whiteM));
    const ir = add(g, new THREE.Mesh(unit, irisM));
    ir.scale.setScalar(E.iris);
    const pu = add(g, new THREE.Mesh(unit, pupilM));
    const gl = add(pu, new THREE.Mesh(unit, glintM));
    gl.scale.setScalar(E.glint);
    gl.position.copy(nv).multiplyScalar(E.glintOut).add(new THREE.Vector3(...E.glintOffset));
    const lid = add(g, new THREE.Mesh(lidG, c.lidM));
    c.body.add(g);
    c.eyes.push({ g, pu, ir, lid, axis: new THREE.Vector3().crossVectors(Y, nv).normalize(), n: nv, er });
  }

  // Mouth: an open mouth (a flattened ball) and, for a curved mouth, a line shown while it is shut.
  const M = T.mouth;
  const mt = Math.max(et - (er * M.below[0] + M.below[1]) / H, M.minT);
  c.mouth = add(c.body, new THREE.Mesh(unit, inkM));
  c.mouth.position.set(0, H * mt, surf(mt) * M.onSurface);
  if (rc.mouth?.curve) {
    const mw0 = Math.min((M.halfWidth * (rc.mouth.width || 1) * sh.W) / surf(mt), M.maxArc);
    const mp = [];
    for (let j = 0; j <= M.points; j++) {
      const ma = lerp(-mw0, mw0, j / M.points);
      const mu = ma / mw0;
      const mtt = mt + rc.mouth.curve * (M.curve[0] * mu * mu + M.curve[1] * mu) * (M.curveScale / H);
      mp.push(new THREE.Vector3(Math.sin(ma) * surf(mtt) * M.lineOnSurface, H * mtt, Math.cos(ma) * surf(mtt) * M.lineOnSurface));
    }
    c.mouthLine = add(c.body, new THREE.Mesh(geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mp), M.tubeSegments, M.tube, M.tubeSides)), inkM));
  }

  // Skirt: a hem of soft nubs.
  if (rc.parts.skirt) {
    const Sk = T.skirt;
    for (let i = 0; i < Sk.count; i++) {
      const a = (i / Sk.count) * TAU;
      const nb = add(c.body, new THREE.Mesh(unit, rimM));
      nb.scale.set(...Sk.scale);
      nb.position.set(Math.sin(a) * P(Sk.t) * Sk.inset, H * Sk.t - Sk.drop, Math.cos(a) * P(Sk.t) * Sk.inset);
    }
  }
  // Spines: soft, kept off the face.
  if (rc.parts.spines) {
    const Sp = T.spines;
    const cone = geo(new THREE.ConeGeometry(Sp.radius, Sp.length, 6).translate(0, Sp.length / 2, 0));
    for (let i = 0; i < Sp.count; i++) {
      const t = lerp(Sp.t[0], Sp.t[1], rand());
      const ph = (rand() - 0.5) * TAU;
      if (Math.abs(ph) < Sp.faceClear[0] && t < et + Sp.faceClear[1]) continue;
      const sp = add(c.body, new THREE.Mesh(cone, limbM));
      sp.position.set(Math.sin(ph) * surf(t), H * t, Math.cos(ph) * surf(t));
      sp.quaternion.setFromUnitVectors(Y, normalAt(t, ph));
      sp.scale.setScalar(lerp(Sp.scale[0], Sp.scale[1], rand()));
      c.spines.push(sp);
    }
  }
  // Fuzz: sparse fine hairs, kept off the face.
  const hairM = solid({ color: hsl(h, C.hair.s, C.hair.l), roughness: K.hair.rough });
  if (rc.parts.fuzz) {
    const F = T.fuzz;
    const fz = geo(new THREE.ConeGeometry(F.radius, 1, 4).translate(0, 0.5, 0));
    for (let i = 0; i < F.count; i++) {
      const ft = lerp(F.t[0], F.t[1], rand());
      const fp = (rand() - 0.5) * TAU;
      if (Math.abs(fp) < F.faceClear[0] && Math.abs(ft - et) < F.faceClear[1]) continue;
      const fn = normalAt(ft, fp);
      fn.x += (rand() - 0.5) * F.jitter;
      fn.y += (rand() - 0.5) * F.jitter;
      fn.z += (rand() - 0.5) * F.jitter;
      fn.normalize();
      const hm = add(c.body, new THREE.Mesh(fz, hairM));
      hm.position.set(Math.sin(fp) * surf(ft) * F.inset, H * ft, Math.cos(fp) * surf(ft) * F.inset);
      hm.quaternion.setFromUnitVectors(Y, fn);
      hm.scale.set(1, lerp(F.length[0], F.length[1], rand()), 1);
    }
  }

  // Legs.
  const L = T.legs;
  const N = rc.legs.count;
  const wiry = rc.legs.style === 'wiry';
  const pairs = N / 2;
  const bip = wiry && N === 2;
  const len = rc.legs.length * S * (wiry ? (bip ? L.lengthWiryBiped : L.lengthWiry) : L.lengthSoft);
  Object.assign(c, { bip, wiry, L: len });
  c.l1 = len * (wiry ? L.upperWiry : L.upperSoft);
  c.l2 = len * (wiry ? L.lowerWiry : L.lowerSoft);
  c.tars = len * L.tarsus;
  const hipT = wiry && !bip ? L.hipWiry : L.hipOther;
  const rh = P(hipT) * L.hipIn;
  // (WO24) No legs (a mite): it sits on the court.
  c.stand = N === 0 ? 0 : bip
    ? (c.l1 + c.l2) * L.standBiped + c.tars * L.standBipedTarsus - H * hipT * S
    : wiry ? len * L.standWiry : (c.l1 + c.l2) * L.standSoft - H * hipT * S;
  c.stepLen = wiry ? L.stepWiry * len : L.stepSoft[0] * len + L.stepSoft[1];
  c.stepDur = wiry ? L.stepTimeWiry : L.stepTimeSoft;
  c.lift = L.lift * len;
  const thin = N > 4 ? L.thinMany : 1;
  const rad = (bip ? L.radiiBiped : wiry ? L.radiiWiry : L.radiiSoft).map((v) => v * S * (wiry ? 1 : thin));
  const ah = rc.body.accent != null ? rc.body.accent / 360 : h;
  const accM = rc.body.accent != null ? solid({ color: hsl(ah, C.accent.s, C.accent.l), roughness: K.ink.rough }) : inkM;
  let legM = limbM;
  let tipM = limbM;
  // (WO22) A dark body's soft feet are in its accent colour (the bomb's copper feet).
  let softFootM = limbM;
  if (!wiry && dark && rc.body.accent != null) {
    softFootM = skins.gummy(hsl(accH, C.feetAccent.s, C.feetAccent.l), c.phase, K.feet);
    c.mats.push(softFootM);
  }
  if (wiry) {
    legM = skins.gummy(hsl(ah, C.legWiry.s, C.legWiry.l), c.phase, { ...K.legWiry, rim: inkC });
    tipM = bip ? legM : skins.gummy(footC, c.phase, K.footWiry);
    c.mats.push(legM);
    if (!bip) c.mats.push(tipM);
  }
  const upG = geo(limbGeo(T, rad[0], rad[1], wiry ? L.bulgeWiry : L.bulgeSoft, L.flare));
  const loG = geo(limbGeo(T, rad[1] * L.lowerTaper, rad[2], wiry ? L.lowerBulgeWiry : L.lowerBulgeSoft, 0));
  const taG = bip
    ? geo(limbGeo(T, rad[2] * L.tarsusBiped[0], rad[2] * L.tarsusBiped[1], L.tarsusBiped[2], 0))
    : wiry ? geo(limbGeo(T, rad[2] * L.tarsusWiry, rad[3], 0, 0)) : null;
  const brG = geo(new THREE.ConeGeometry(L.bristle[0] * S, L.bristle[1] * S, 4).translate(0, (L.bristle[1] * S) / 2, 0));
  for (let i = 0; i < N; i++) {
    const side = i % 2 ? 1 : -1;
    const pair = Math.floor(i / 2);
    const ang = pairs === 1 ? PI / 2 : lerp(L.fanFrom, PI - L.fanFrom, pair / (pairs - 1));
    const dir = new THREE.Vector3(side * Math.sin(ang), 0, Math.cos(ang));
    const hipR = pairs === 1 ? rh * (wiry ? L.hipPairWiry : L.hipPairSoft) : rh;
    const reach = wiry && !bip ? rh * S + len * L.reachWiry : hipR * S * (pairs === 1 ? 1 : L.reachPairs);
    const leg = {
      dir, g: (pair + (side > 0 ? 1 : 0)) % 2,
      hipLocal: new THREE.Vector3(dir.x * hipR, H * hipT, dir.z * hipR),
      home: dir.clone().multiplyScalar(reach),
      foot: new THREE.Vector3(), from: new THREE.Vector3(), step: -1, land: 0,
      up: new THREE.Mesh(upG, legM), lo: new THREE.Mesh(loG, legM), knee: new THREE.Mesh(unit, legM),
      footM: new THREE.Mesh(unit, wiry ? tipM : softFootM), fr: wiry ? rad[3] * L.footWiry : rad[2] * L.footSoft,
    };
    leg.knee.scale.setScalar(rad[1] * (bip ? L.kneeBiped : wiry ? L.kneeWiry : L.kneeSoft));
    c.world.add(leg.up, leg.lo, leg.knee, leg.footM);
    if (wiry) {
      leg.ta = new THREE.Mesh(taG, tipM);
      leg.ank = new THREE.Mesh(unit, legM);
      leg.ank.scale.setScalar(rad[2] * L.ankle);
      leg.footM.scale.setScalar(leg.fr);
      c.world.add(leg.ta, leg.ank);
      for (let b = 0; b < L.bristles; b++) {
        const br = add(leg.lo, new THREE.Mesh(brG, hairM));
        br.position.set(0, L.bristleFrom + b * L.bristleStep + rand() * L.bristleJitter, 0);
        br.rotation.set(0, rand() * TAU, 0);
        br.rotateZ(L.bristleTilt[0] + rand() * L.bristleTilt[1]);
        br.scale.setScalar(L.bristleSize[0] + rand() * L.bristleSize[1]);
      }
    } else {
      for (const [tx, tz] of L.toes) {
        const toe = add(leg.footM, new THREE.Mesh(unit, softFootM));
        toe.scale.setScalar(L.toeScale);
        toe.position.set(tx, -L.toeDrop, tz);
      }
    }
    c.legs.push(leg);
  }

  // Knobs: short stalks with a dark bulb, round the crown. The very top stays clear: the stack sits there.
  if (rc.parts.knobs) {
    const Kn = T.knobs;
    const kG = geo(limbGeo(T, ...Kn.stalk));
    let kn = 0;
    for (let tries = 0; kn < Kn.max && tries < Kn.tries; tries++) {
      const kt = lerp(Kn.t[0], Kn.t[1], rand());
      const kp = (rand() - 0.5) * TAU;
      if (Math.abs(kp) < Kn.faceClear[0] && kt < et + Kn.faceClear[1]) continue;
      const kg = new THREE.Group();
      kg.position.set(Math.sin(kp) * surf(kt) * Kn.inset, H * kt, Math.cos(kp) * surf(kt) * Kn.inset);
      kg.quaternion.setFromUnitVectors(Y, normalAt(kt, kp));
      const kl = lerp(Kn.length[0], Kn.length[1], rand());
      const st = add(kg, new THREE.Mesh(kG, limbM));
      st.scale.set(1, -kl, 1);
      st.position.y = kl * 0.5;
      const kb = add(kg, new THREE.Mesh(unit, accM));
      kb.scale.setScalar(Kn.bulb);
      kb.position.y = kl + Kn.bulbUp;
      c.body.add(kg);
      kn++;
    }
  }
  // Arms: two thin arms with small hands; they act out state.
  if (rc.parts.arms) {
    const A = T.arms;
    const armM = skins.gummy(dark ? rimC : hsl(h, C.arm.s, C.arm.l), c.phase, K.arm);
    c.mats.push(armM);
    const auG = geo(limbGeo(T, ...A.upper));
    const afG = geo(limbGeo(T, ...A.lower));
    const al = A.length;
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      const sg = new THREE.Group();
      sg.position.set(side * surf(A.at) * A.out, H * A.at, surf(A.at) * A.forward);
      const um = add(sg, new THREE.Mesh(auG, armM));
      um.scale.y = al;
      um.position.y = -al * 0.5;
      const eg = add(sg, new THREE.Group());
      eg.position.y = -al;
      const fm = add(eg, new THREE.Mesh(afG, armM));
      fm.scale.y = al * A.lowerLength;
      fm.position.y = (-al * A.lowerLength) / 2;
      const hd = add(eg, new THREE.Mesh(unit, armM));
      hd.scale.set(...A.hand);
      hd.position.y = -al * A.lowerLength - A.handAt;
      for (const fj of [-1, 0, 1]) {
        const fg = add(eg, new THREE.Mesh(unit, armM));
        fg.scale.set(...A.finger);
        fg.position.set(fj * A.fingerSpread, -al * A.lowerLength - A.fingerAt, 0);
        fg.rotation.z = fj * A.fingerFan;
      }
      c.body.add(sg);
      c.arms.push({ side, sg, eg });
    }
  }
  // Antennae: two springy segments each, with a bulb tip.
  if (rc.parts.antennae) {
    const An = T.antennae;
    const aG = geo(new THREE.CylinderGeometry(An.base[0] * S, An.base[1] * S, 1, An.sides));
    const aG2 = geo(new THREE.CylinderGeometry(An.tip[0] * S, An.tip[1] * S, 1, An.sides));
    const brGa = geo(new THREE.ConeGeometry(An.bristle[0] * S, An.bristle[1] * S, 4).translate(0, (An.bristle[1] * S) / 2, 0));
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      const an = {
        side,
        baseLocal: new THREE.Vector3(side * surf(An.at) * An.out, H * An.at, surf(An.at) * An.forward),
        mid: new THREE.Vector3(), tip: new THREE.Vector3(), mv: new THREE.Vector3(), tv: new THREE.Vector3(),
        s1: new THREE.Mesh(aG, inkM), s2: new THREE.Mesh(aG2, inkM), bulb: new THREE.Mesh(unit, inkM), init: false,
      };
      an.bulb.scale.setScalar(An.bulb * S);
      c.world.add(an.s1, an.s2, an.bulb);
      for (let b = 0; b < An.bristles; b++) {
        const ab = add(an.s2, new THREE.Mesh(brGa, inkM));
        ab.position.set(0, An.bristleFrom + b * An.bristleStep, 0);
        ab.rotation.set(0, rand() * TAU, 0);
        ab.rotateZ(An.bristleTilt);
        ab.scale.setScalar(An.bristleSize[0] + rand() * An.bristleSize[1]);
      }
      c.ants.push(an);
    }
  }

  // (WO22) Cap: a short metal collar on the crown, with a raised rim. Fuse: a cord out of the cap, curving up and
  // over to one side, with a glowing spark at its tip. The fuse turns about its base (c.fuse, swayed by the
  // animator on the antennae's tip spring) and burns shorter by its scale; the spark is c.sparkCore.
  const crownY = H - T.cap.sink;
  if (rc.parts.cap) {
    const Cp = T.cap;
    const metalM = skins.metal(hsl(accH, C.capMetal.s, C.capMetal.l), K.metal);
    c.solids.push(metalM);
    // An open collar (a metal top would mirror the sky), closed by a dark plug the fuse comes out of.
    const cap = add(c.body, new THREE.Mesh(geo(new THREE.CylinderGeometry(Cp.radius, Cp.radius, Cp.height, Cp.sides, 1, true)), metalM));
    cap.position.y = crownY + Cp.height / 2;
    const plugM = solid({ color: hsl(accH, C.fuse.s, C.fuse.l), roughness: K.fuse.rough, side: THREE.DoubleSide });
    const plug = add(c.body, new THREE.Mesh(geo(new THREE.CircleGeometry(Cp.radius, Cp.sides).rotateX(-PI / 2)), plugM));
    plug.position.y = crownY + Cp.height * Cp.plug;
    const rim = add(c.body, new THREE.Mesh(geo(new THREE.TorusGeometry(Cp.radius, Cp.rim, Cp.sides / 3, Cp.sides).rotateX(PI / 2)), metalM));
    rim.position.y = crownY + Cp.height;
  }
  if (rc.parts.fuse) {
    const Fz = T.fuse;
    const pts = [];
    for (let i = 0; i <= Fz.segments; i++) {
      const t = i / Fz.segments;
      pts.push(new THREE.Vector3(Fz.bend * Fz.length * t * t, Fz.length * t, 0));
    }
    const fuseM = solid({ color: hsl(accH, C.fuse.s, C.fuse.l), roughness: K.fuse.rough });
    c.fuse = new THREE.Group();
    c.fuse.position.y = crownY + (rc.parts.cap ? T.cap.height : 0);
    add(c.fuse, new THREE.Mesh(geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Fz.segments * 2, Fz.radius, Fz.sides)), fuseM));
    const coreM = new THREE.MeshBasicMaterial({ color: new THREE.Color(C.sparkCore).multiplyScalar(T.spark.glow) });
    c.solids.push(coreM);
    c.sparkCore = add(c.fuse, new THREE.Mesh(unit, coreM));
    c.sparkCore.position.copy(pts[pts.length - 1]);
    c.sparkCore.scale.setScalar(T.spark.core);
    c.fuseTipLocal = pts[pts.length - 1].clone();
    c.body.add(c.fuse);
    c.fuseState = { tip: new THREE.Vector3(), v: new THREE.Vector3(), init: false, burn: 1, spark: 1 };
  }

  // (WO24) Snout: a short tube mouth out of the face (the spitter). The animator puffs it out on the wind-up and
  // recoils it on the spit (c.snout's scale along its length).
  if (rc.parts.snout) {
    const Sn = T.snout;
    c.snout = new THREE.Group();
    c.snout.position.set(0, H * mt, surf(mt) * Sn.inset);
    // Its own limb skin, seen from inside too (the tube is open).
    const snoutM = skins.gummy(rimC, c.phase, K.limb);
    snoutM.side = THREE.DoubleSide;
    c.mats.push(snoutM);
    add(c.snout, new THREE.Mesh(geo(new THREE.CylinderGeometry(Sn.radius[1], Sn.radius[0], Sn.length, Sn.sides, 1, true)
      .rotateX(PI / 2).translate(0, 0, Sn.length / 2)), snoutM));
    const lip = add(c.snout, new THREE.Mesh(geo(new THREE.TorusGeometry(Sn.radius[1], Sn.lip, Sn.sides / 3, Sn.sides)), rimM));
    lip.position.z = Sn.length;
    const hole = add(c.snout, new THREE.Mesh(geo(new THREE.CircleGeometry(Sn.radius[1] * Sn.hole, Sn.sides)), inkM));
    hole.position.z = Sn.length - Sn.lip;
    c.body.add(c.snout);
  }
  // (WO24) Seam: a line down the middle, front and back over the crown (the splitter). It glows when it's about
  // to split (c.seamM.emissiveIntensity, from the animator).
  if (rc.parts.seam) {
    const Sm = T.seam;
    const pts = [];
    for (let i = 0; i <= Sm.points; i++) {
      const t = Sm.t[0] + ((Sm.t[1] - Sm.t[0]) * i) / Sm.points;
      pts.push(new THREE.Vector3(0, H * t, surf(t) * Sm.out));
    }
    for (let i = Sm.points; i >= 0; i--) {
      const t = Sm.t[0] + ((Sm.t[1] - Sm.t[0]) * i) / Sm.points;
      pts.push(new THREE.Vector3(0, H * t, -surf(t) * Sm.out));
    }
    c.seamM = solid({ color: hsl(h, C.seam.s, C.seam.l), emissive: new THREE.Color(C.seamGlow), emissiveIntensity: 0, roughness: K.ink.rough });
    add(c.body, new THREE.Mesh(geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), Sm.points * 4, Sm.radius, Sm.sides, true)), c.seamM));
  }
  // (WO24) Shield: a curved, slightly dented metal plate round the front (the shielder), warm-tinted. It flashes
  // when it blocks (c.shieldM.emissiveIntensity, from the animator). Its arc is drawn as the sim's shieldArc.
  if (rc.parts.shield) {
    const Sd = T.shield;
    const R = sh.W * Sd.out;
    const arc = (opts.shieldArc ?? Sd.arcDefault) * (PI / 180);
    const g = new THREE.CylinderGeometry(R, R, H * Sd.height, Sd.sides, Sd.rows, true, -arc / 2, arc);
    // Dents: a few smooth dips pressed into the plate at seeded spots.
    const dents = [];
    for (let i = 0; i < Sd.dents; i++) dents.push([(rand() - 0.5) * arc, (rand() - 0.5) * H * Sd.height]);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const th = Math.atan2(x, z);
      let k = 1;
      for (const [dt, dy] of dents) k -= Sd.dentDepth * Math.exp(-(((th - dt) * R) ** 2 + (y - dy) ** 2) / (Sd.dentSize * Sd.dentSize));
      pos.setXYZ(i, x * k, y, z * k);
    }
    g.computeVertexNormals();
    c.shieldM = skins.metal(hsl(accH, C.shieldMetal.s, C.shieldMetal.l), K.metal);
    c.shieldM.side = THREE.DoubleSide;
    c.shieldM.emissive = new THREE.Color(C.shieldFlash);
    c.shieldM.emissiveIntensity = 0;
    c.solids.push(c.shieldM);
    const plate = add(c.body, new THREE.Mesh(geo(g), c.shieldM));
    plate.position.y = H * Sd.at;
    const rim = add(c.body, new THREE.Mesh(geo(new THREE.TorusGeometry(R, Sd.rim, 6, Sd.sides, arc).rotateX(PI / 2).rotateY(PI / 2 - arc / 2)), c.shieldM));
    rim.position.y = H * (Sd.at + Sd.height / 2);
  }

  // No shadow-map shadows from creatures: their blob shadow replaces them.
  c.space.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
  // Blob shadow radius (lab units) and the half-width used to fit the creature to its collision shape.
  c.shadowR = sh.W * S + (wiry ? len * L.shadowShare : 0);
  c.halfWidth = sh.W * S * (shell ? T.shellScale : 1);
  // Where the body's centre and crown sit above the root (lab units, before squash).
  c.centreY = () => c.body.position.y + H * S * 0.5;

  // Motion and expression state (animate.js keeps these).
  c.e = { ...T.expressions.rest };
  c.expr = 'rest';
  Object.assign(c, {
    sq: 1, sqV: 0, bob: 0, bobV: 0, walkPh: 0, lean: 0, standMul: 1, blink: 0, blinkT: 1 + rand() * 3, detail: 0,
    nuc: new THREE.Vector3(0, H * K.nucleusAt, 0), nucV: new THREE.Vector3(), gaze: new THREE.Vector3(0, 0, 1),
    glance: new THREE.Vector3(0, 0, 1), glanceT: 0, placed: false, tumble: 0, tumbleQ: new THREE.Quaternion(),
    x: 0, y: 0, z: 0, heading: 0, wasGrounded: true,
  });
  return c;
}

// Free a creature's own geometries and materials (shared kit pieces stay).
export function disposeCreature(c) {
  for (const g of c.geos) g.dispose();
  for (const m of c.mats) m.dispose();
  for (const m of c.solids) m.dispose();
}

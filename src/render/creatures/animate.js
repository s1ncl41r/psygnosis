// Animates a built creature, as the creature lab's update(), except that where it is, how fast it goes, its
// height and its heading come from the sim (through `pose`) instead of wandering. Lab units throughout.
//
// pose: {
//   x, y, z:    the ground point under the creature (three.js axes, lab units)
//   cx, cy, cz: the collision shape's centre, and r: its half-height (lab units)
//   vx, vy, vz: velocity (three.js axes, lab units per second); heading: lab heading (+z is 0)
//   grounded, expr (an expression name), tumble: a THREE.Quaternion while tumbling under physics, else null
//   sq: a squash value to use instead of the jelly spring (the player's WO2 spring), lean: extra forward lean
//   shake: [x, z] wind-up shake, glow: multiplier on the state's glow (the wind-up pulse)
// }
import * as THREE from 'three';

const PI = Math.PI;
const Y = new THREE.Vector3(0, 1, 0);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ease = (rate, dt) => 1 - Math.exp(-dt * rate);
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const v4 = new THREE.Vector3();
const v5 = new THREE.Vector3();
const v6 = new THREE.Vector3();
const hip = new THREE.Vector3();
const knee = new THREE.Vector3();
const home = new THREE.Vector3();
const qUp = new THREE.Quaternion();
const qYaw = new THREE.Quaternion();

function seg(m, a, b) {
  v4.subVectors(b, a);
  const len = v4.length() || 1e-4;
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.scale.set(1, len, 1);
  m.quaternion.setFromUnitVectors(Y, v4.multiplyScalar(1 / len));
}

// Switch expression; some give the body a kick, as the lab's setState().
export function setExpression(c, name) {
  if (c.expr === name) return;
  const K = c.T.kicks;
  c.expr = name;
  c.exprT = 0;
  if (name === 'hit') {
    c.sqV += K.hit;
    c.nucV.set((c.rng.next() - 0.5) * K.nucleusHit[0], K.nucleusHit[1], (c.rng.next() - 0.5) * K.nucleusHit[0]);
  }
  if (name === 'stomp') c.sqV += K.stomp;
}

// Turn every expression value straight to its target (the art board's frozen poses).
export function snapExpression(c, name) {
  c.expr = name;
  Object.assign(c.e, c.T.expressions[name]);
}

// One frame. dt: real seconds. time: seconds since start (for idle motion). camera: the view's camera.
export function animate(c, pose, dt, time, camera) {
  const T = c.T;
  const S = c.S;
  const rc = c.rc;
  setExpression(c, pose.expr);
  c.exprT = (c.exprT ?? 0) + dt;
  const st = c.expr;
  const E = T.expressions[st];
  const k = ease(st === 'rest' ? T.blend.rest : T.blend.other, dt);
  for (const key in c.e) c.e[key] += (E[key] - c.e[key]) * k;

  const speed = Math.hypot(pose.vx, pose.vz);
  const moving = speed > T.walkSpeedMin && pose.grounded && !pose.tumble;
  c.heading = pose.heading;
  c.vx = pose.vx;
  c.vz = pose.vz;
  c.vy = pose.vy;

  // Landing squash (the lab kicks the spring when it lands falling fast).
  if (pose.grounded && !c.wasGrounded && c.lastVy < -T.kicks.landSpeed) c.sqV += T.kicks.land;
  c.wasGrounded = pose.grounded;
  c.lastVy = pose.vy;
  if (pose.grounded) c.groundY = pose.y;
  if (c.groundY === undefined) c.groundY = pose.y;

  // The jelly spring: squash keeps volume. The player uses its WO2 spring instead.
  // Springs run in substeps (n of h seconds), so a slow frame can't blow them up.
  const n = Math.max(1, Math.ceil(Math.min(dt, T.maxFrame) / T.subStep));
  const h = Math.min(dt, T.maxFrame) / n;
  const J = T.jelly;
  if (pose.sq != null) {
    c.sq = pose.sq;
    c.sqV = 0;
  } else {
    const sqT = J.targets[st] ?? 1;
    for (let i = 0; i < n; i++) {
      c.sqV += ((sqT - c.sq) * J.stiffness - c.sqV * J.damping) * h;
      c.sq = clamp(c.sq + c.sqV * h, J.min, J.max);
    }
  }
  const Sd = T.stand;
  c.standMul = lerp(c.standMul, st === 'stomp' ? Sd.stomp : st === 'windup' ? Sd.windup : 1, ease(Sd.rate, dt));
  const Bb = T.bob;
  for (let i = 0; i < n; i++) {
    c.bobV += (-c.bob * Bb.stiffness - c.bobV * Bb.damping) * h;
    c.bob += c.bobV * h;
  }
  const Ln = T.lean;
  const leanT = st === 'windup' ? Ln.windup : st === 'lunge' ? Ln.lunge
    : st === 'cling' ? Ln.cling + Math.sin(time * Ln.clingWobble[0]) * Ln.clingWobble[1]
    : st === 'steal' ? Ln.steal : moving ? Ln.moving : 0;
  c.lean = lerp(c.lean, leanT, ease(Ln.rate, dt));

  // Tumbling under physics, and the hand-over back to standing.
  const wasTumbling = c.tumble >= 1;
  if (pose.tumble) {
    if (!wasTumbling) c.tumbleYaw = c.heading;
    c.tumble = 1;
    c.tumbleQ.copy(pose.tumble);
  } else if (c.tumble > 0) {
    c.tumble = Math.max(0, c.tumble - dt / T.uprightTime);
    if (wasTumbling) for (const l of c.legs) { l.step = 0; l.from.copy(l.foot); }
  }
  place(c, pose, time);

  // Legs: each foot plants, and steps in an arc when it trails too far; while tumbling they flail.
  const L = T.legs;
  const splay = L.splay[st] ?? 1;
  const stepping = [0, 0];
  for (const l of c.legs) if (l.step >= 0) stepping[l.g]++;
  const fwd = v6.set(Math.sin(c.heading), 0, Math.cos(c.heading)).clone();
  c.legs.forEach((l, i) => {
    home.copy(l.home).multiplyScalar(splay).applyAxisAngle(Y, c.heading);
    home.x += c.x + c.vx * L.lead;
    home.z += c.z + c.vz * L.lead;
    home.y = c.groundY;
    if (!c.placed) l.foot.copy(home); // first frame: feet start planted, not walking in from the origin
    if (c.tumble > 0 && pose.tumble) {
      const F = T.flail;
      const ph = time * F.rate + i * F.legPhase;
      v1.copy(l.dir).multiplyScalar(l.home.length() * (1 + F.reach * Math.sin(ph)));
      v1.y = c.H * S * F.ride - c.stand * F.lift * (1 + Math.cos(ph * F.bobRate));
      v1.applyQuaternion(c.root.quaternion).add(c.root.position);
      l.foot.lerp(v1, ease(L.tuck, dt));
      l.step = -1;
    } else if (!pose.grounded) {
      v1.set(home.x, c.groundY + (c.y - c.groundY) * L.tuckHeight, home.z);
      l.foot.lerp(v1, ease(L.tuck, dt));
      l.step = -1;
    } else if (l.step >= 0) {
      l.step += dt / c.stepDur;
      const u = Math.min(l.step, 1);
      l.foot.lerpVectors(l.from, home, u);
      l.foot.y = c.groundY + Math.sin(PI * u) * c.lift;
      if (u >= 1) { l.step = -1; l.foot.y = c.groundY; l.land = 1; c.bobV -= (L.landBob * S) / c.legs.length; }
    } else {
      l.foot.y = Math.max(c.groundY, l.foot.y - dt * L.settle);
      const dx = l.foot.x - home.x;
      const dz = l.foot.z - home.z;
      if (Math.hypot(dx, dz) > c.stepLen * (stepping[1 - l.g] > 0 ? L.otherWait : 1)) {
        l.step = 0;
        l.from.copy(l.foot);
        stepping[l.g]++;
      }
    }
    l.land = Math.max(0, l.land - dt * L.landDecay);
    // Two-bone IK from hip to foot.
    hip.copy(l.hipLocal);
    c.body.localToWorld(hip);
    c.space.worldToLocal(hip);
    v2.copy(l.dir).applyAxisAngle(Y, c.heading);
    v3.copy(l.foot);
    if (c.bip) { v3.y += c.tars * L.bipedFoot[0]; v3.addScaledVector(fwd, -c.tars * L.bipedFoot[1]); }
    else if (c.wiry) { v3.y += c.tars * L.wiryFoot[0]; v3.addScaledVector(v2, -c.tars * L.wiryFoot[1]); }
    else v3.y += l.fr * L.softFoot;
    v1.subVectors(v3, hip);
    const dist = Math.min(v1.length(), (c.l1 + c.l2) * L.maxReach) || 1e-4;
    v1.normalize();
    const a = (c.l1 * c.l1 - c.l2 * c.l2 + dist * dist) / (2 * dist);
    const hh = Math.sqrt(Math.max(c.l1 * c.l1 - a * a, 0));
    if (c.wiry && !c.bip) v2.multiplyScalar(L.poleWiry).add(Y);
    else v2.multiplyScalar(c.bip ? L.poleBiped : L.poleSoft).addScaledVector(fwd, L.poleForward).addScaledVector(Y, L.poleUp);
    v2.addScaledVector(v1, -v2.dot(v1)).normalize();
    knee.copy(hip).addScaledVector(v1, a).addScaledVector(v2, hh);
    seg(l.up, hip, knee);
    seg(l.lo, knee, v3);
    l.knee.position.copy(knee);
    if (c.wiry) {
      v5.copy(l.foot);
      v5.y += l.fr;
      if (c.bip) v5.addScaledVector(fwd, c.tars * L.bipedFoot[2]);
      seg(l.ta, v3, v5);
      l.ank.position.copy(v3);
      l.footM.position.copy(v5);
    } else {
      const Fs = L.footShape;
      l.footM.position.copy(v3);
      l.footM.rotation.y = c.heading;
      l.footM.scale.set(l.fr * Fs[0] * (1 + l.land * L.footLand[0]), l.fr * Fs[1] * (1 - l.land * L.footLand[1]), l.fr * Fs[2] * (1 + l.land * L.footLand[0]));
    }
  });
  c.placed = true;
  if (moving) {
    c.walkPh += dt * speed * Bb.walkRate;
    c.bob += Math.sin(c.walkPh) * Bb.walk * S;
  }

  // Antennae: springy, and they act out state (and whip about while tumbling).
  const An = T.antennae;
  for (const an of c.ants) {
    v1.copy(an.baseLocal);
    c.body.localToWorld(v1);
    c.space.worldToLocal(v1);
    const back = c.e.ant + (st === 'scare' ? Math.sin(time * An.scareShake[0]) * An.scareShake[1] : 0)
      + (pose.tumble ? Math.sin(time * T.flail.rate + an.side) * T.antennaFlail : 0);
    const sp = c.e.spread;
    v2.set(an.side * Math.sin(sp), Math.cos(back) * Math.cos(sp), -Math.sin(back)).normalize().applyQuaternion(c.root.quaternion);
    const AL = An.length * S;
    v3.copy(v1).addScaledVector(v2, AL * 0.5);
    v4.copy(v1).addScaledVector(v2, AL);
    v4.y -= AL * An.droop;
    if (!an.init) { an.mid.copy(v3); an.tip.copy(v4); an.init = true; }
    const [ms, md] = An.midSpring;
    const [ts, td] = An.tipSpring;
    for (let i = 0; i < n; i++) {
      an.mv.x += ((v3.x - an.mid.x) * ms - an.mv.x * md) * h;
      an.mv.y += ((v3.y - an.mid.y) * ms - an.mv.y * md) * h;
      an.mv.z += ((v3.z - an.mid.z) * ms - an.mv.z * md) * h;
      an.mid.addScaledVector(an.mv, h);
      an.tv.x += ((v4.x - an.tip.x) * ts - an.tv.x * td) * h;
      an.tv.y += ((v4.y - an.tip.y) * ts - an.tv.y * td) * h;
      an.tv.z += ((v4.z - an.tip.z) * ts - an.tv.z * td) * h;
      an.tip.addScaledVector(an.tv, h);
    }
    seg(an.s1, v1, an.mid);
    seg(an.s2, an.mid, an.tip);
    an.bulb.position.copy(an.tip);
  }

  // Eyes: look where it is going, stare at the camera when it attacks or is hit, glance about, and blink.
  const Bl = T.blink;
  c.blinkT -= dt;
  if (c.blinkT < 0) { c.blink = 1; c.blinkT = lerp(Bl.every[0], Bl.every[1], c.rng.next()); }
  c.blink = Math.max(0, c.blink - dt * Bl.speed);
  const blinkA = Math.sin(Math.min(c.blink, 1) * PI);
  const G = T.glance;
  c.glanceT -= dt;
  if (c.glanceT < 0) {
    c.glanceT = lerp(G.every[0], G.every[1], c.rng.next());
    c.glance.set((c.rng.next() - 0.5) * G.spread[0], (c.rng.next() - G.spread[2]) * G.spread[1], 1).normalize();
  }
  if (camera && T.stare.includes(st)) {
    v1.copy(camera.position);
    c.body.worldToLocal(v1);
    v1.y -= c.H * rc.eyes.height;
    v1.normalize();
  } else if (moving) v1.set(...G.walking);
  else v1.copy(c.glance);
  c.gaze.lerp(v1, ease(G.rate, dt)).normalize();
  const Pp = T.pupil;
  for (const e of c.eyes) {
    const es = e.er * c.e.eye;
    e.g.scale.set(es, es * c.e.eyeY, es);
    v2.copy(e.n).addScaledVector(c.gaze, Pp.gaze).normalize();
    const pr = Pp.base * c.e.pupil;
    e.ir.position.copy(v2).multiplyScalar(Pp.iris);
    e.pu.position.copy(v2).multiplyScalar(Pp.out - pr);
    e.pu.scale.setScalar(pr);
    e.lid.quaternion.setFromAxisAngle(e.axis, lerp(rc.eyes.lids === false ? T.lid.open : c.e.lid, T.lid.closed, blinkA));
  }
  const As = T.armSwing;
  for (const ar of c.arms) {
    const sw = moving ? Math.sin(c.walkPh + (ar.side > 0 ? PI : 0)) * As.walk : Math.sin(time * As.idle[1] + c.phase + ar.side) * As.idle[0];
    if (st === 'cling') {
      ar.sg.rotation.set(As.cling, 0, ar.side * c.e.arm);
      ar.eg.rotation.set(0, 0, -ar.side * c.e.elb);
      continue;
    }
    ar.sg.rotation.set(sw + (st === 'windup' ? As.windup : 0) + (st === 'hit' ? Math.sin(time * As.hit[0] + ar.side) * As.hit[1] : 0), 0, ar.side * c.e.arm);
    ar.eg.rotation.set(-c.e.elb * (st === 'carry' ? 0 : 1), 0, ar.side * (st === 'carry' ? -c.e.elb : 0));
  }
  const M = T.mouth;
  if (c.mouthLine) {
    const shut = c.e.mh < M.shutBelow;
    c.mouthLine.visible = shut;
    c.mouth.visible = !shut;
  }
  c.mouth.scale.set(c.e.mw * c.sh.W * M.scale * (rc.mouth?.width || 1), c.e.mh * M.scale, M.depth);

  // Glow is a signal: it rises with state. pose.glow pulses it (the bumper's wind-up).
  const Gw = T.glow;
  const gl = Gw.rest + c.e.glow * Gw.scale * (pose.glow ?? 1)
    * (st === 'carry' ? 1 - Gw.carryPulse[1] + Gw.carryPulse[1] * Math.sin(time * Gw.carryPulse[0]) : 1);
  for (const m of c.mats) { m.emissiveIntensity = gl; m.userData.u.uDetail.value = c.detail; }
  c.lidM.emissiveIntensity = gl * Gw.lid;
  c.glowNow = gl;

  // The nucleus lags the body and sloshes.
  const N = T.nucleus;
  v1.set(0, c.H * T.skin.nucleusAt - c.vy * N.fall + (c.sq - 1) * N.squash, (-speed * N.back) / S);
  for (let i = 0; i < n; i++) {
    c.nucV.x += ((v1.x - c.nuc.x) * N.stiffness - c.nucV.x * N.damping) * h;
    c.nucV.y += ((v1.y - c.nuc.y) * N.stiffness - c.nucV.y * N.damping) * h;
    c.nucV.z += ((v1.z - c.nuc.z) * N.stiffness - c.nucV.z * N.damping) * h;
    c.nuc.addScaledVector(c.nucV, h);
  }
  if (c.nucMesh) {
    const Sp = T.speckSpin;
    c.nucMesh.position.copy(c.nuc);
    c.specks.rotation.y = time * Sp.rate + c.phase;
    c.specks.rotation.x = Math.sin(time * Sp.wobbleRate + c.phase) * Sp.wobble;
    const ny = c.H * T.skin.nucleusAt;
    c.specks.position.set(c.nuc.x * Sp.follow, ny + (c.nuc.y - ny) * Sp.follow, c.nuc.z * Sp.follow);
  }
  if (c.fur) {
    const Fl = T.furLag;
    v1.set(0, -c.vy * Fl.fall, (-speed * Fl.back) / S);
    c.fur.lag.value.lerp(v1, ease(Fl.rate, dt));
  }
  const bu = c.bodyM.userData.u;
  bu.uNuc.value.copy(c.nuc);
  if (camera) {
    bu.uCamObj.value.copy(camera.position);
    c.body.worldToLocal(bu.uCamObj.value);
  }
  if (c.shellM) c.shellM.userData.u.uPearl.value = T.pearl;
  if (T.everyOtherSpine) c.spines.forEach((s, i) => { s.visible = i % 2 === 0; });
}

// Position, turn and squash the root and body (the lab's place()).
function place(c, pose, time) {
  const T = c.T;
  const S = c.S;
  const br = 1 + T.breath.amount * Math.sin(time * T.breath.rate + c.phase);
  const sy = c.sq * br;
  const sx = (1 / Math.sqrt(Math.max(c.sq, T.breath.minSquash))) * (2 - br);
  c.body.position.y = c.stand * c.standMul + c.bob;
  c.body.rotation.x = c.lean + (pose.lean ?? 0);
  c.body.scale.set(S * sx, S * sy, S * sx);
  // Upright: turned to its heading. Tumbling: the physics rotation (with the heading it had when it fell).
  qUp.setFromAxisAngle(Y, c.heading);
  if (c.tumble > 0) {
    qYaw.setFromAxisAngle(Y, c.tumbleYaw ?? c.heading);
    qYaw.premultiply(c.tumbleQ);
    c.root.quaternion.copy(qUp).slerp(qYaw, c.tumble);
  } else {
    c.root.quaternion.copy(qUp);
  }
  // Turn about the body's centre: the root sits so that its centre lands where the sim's centre is, raised by
  // the gap between the creature's centre and the collision centre when upright (so falling over doesn't pop).
  const cy = c.stand + c.H * S * 0.5;
  const lift = cy - pose.r;
  v1.set(0, cy, 0).applyQuaternion(c.root.quaternion);
  c.root.position.set(pose.cx - v1.x, pose.cy + lift - v1.y, pose.cz - v1.z);
  if (pose.shake) { c.root.position.x += pose.shake[0]; c.root.position.z += pose.shake[1]; }
  c.x = pose.x;
  c.y = c.root.position.y;
  c.z = pose.z;
  c.space.updateMatrixWorld(true);
}

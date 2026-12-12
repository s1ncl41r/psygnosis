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
//   swell: (WO22) extra body size, drawn only (the bomb's load); burn: (WO22) the fuse's length, of full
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
const carry = new THREE.Vector3();
const qUp = new THREE.Quaternion();
const qYaw = new THREE.Quaternion();
const qFuse = new THREE.Quaternion();
const qNone = new THREE.Quaternion();
const m1 = new THREE.Matrix4();
const m2 = new THREE.Matrix4();
const ONE = new THREE.Vector3(1, 1, 1);

function seg(m, a, b) {
  v4.subVectors(b, a);
  const len = v4.length() || 1e-4;
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.scale.set(1, len, 1);
  m.quaternion.setFromUnitVectors(Y, v4.multiplyScalar(1 / len));
}

// Where the leg's IK aims for a foot: the ankle above (and, for wiry legs, behind) the foot point `at`.
// (WO30) Exported: the generated player model's ankles go where this puts the game's.
export function footToAnkle(c, l, L, fwd, dir, out, at = l.foot) {
  out.copy(at);
  if (c.bip) { out.y += c.tars * L.bipedFoot[0]; out.addScaledVector(fwd, -c.tars * L.bipedFoot[1]); }
  else if (c.wiry) { out.y += c.tars * L.wiryFoot[0]; out.addScaledVector(dir, -c.tars * L.wiryFoot[1]); }
  else out.y += l.fr * L.softFoot;
  return out;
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
  const standing = speed <= T.walkSpeedMin && pose.grounded && !pose.tumble; // (WO32)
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
  if (c.clay) {
    // (WO27) Plastic, not elastic: a kick becomes a held squash that eases away; the squash snaps toward a deeper
    // target and eases back slowly toward a shallower one, with no bounce. A splat squashes it into a lump.
    // (WO28) Clay motion (springs off): targets and kicks pulled toward 1 by squash.amount, a quick way back (back a
    // second), the held squash capped at holdMax, the squash kept between min and maxStretch. The splat is the
    // exception: it still squashes to splat.squash. Springs on: as WO27.
    const CL = c.CL;
    const Q = CL.squash;
    const springs = CL.springs;
    const amt = springs ? 1 : Q.amount;
    c.sqHold += c.sqV * Q.kickSquash * amt;
    c.sqV = 0;
    if (!springs) c.sqHold = Math.max(c.sqHold, -Q.holdMax);
    const back = springs ? CL.easeBack / CL.dentsLast : Q.back;
    let target = 1 + ((pose.sq ?? J.targets[st] ?? 1) - 1) * amt + c.sqHold;
    if (!springs) target = clamp(target, Q.min, Q.maxStretch);
    target = lerp(target, CL.splat.squash, c.splat);
    const rate = Math.abs(target - 1) > Math.abs(c.sq - 1) ? Q.snap : back;
    c.sq = clamp(lerp(c.sq, target, ease(rate, dt)), J.min, J.max);
    c.sqHold *= Math.exp(-dt * back);
  } else if (pose.sq != null) {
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
  // pose.stand overrides the expression's stand height (WO12: a coiled Leaper).
  c.standMul = lerp(c.standMul, pose.stand ?? (st === 'stomp' ? Sd.stomp : st === 'windup' ? Sd.windup : 1), ease(Sd.rate, dt));
  const Bb = T.bob;
  // (WO28) Clay motion: the bob, antennae and fuse springs are critically damped (they settle without bouncing).
  const still = c.clay && !c.CL.springs;
  const damp = (k, d) => (still ? 2 * Math.sqrt(k) : d);
  const bobD = damp(Bb.stiffness, Bb.damping);
  for (let i = 0; i < n; i++) {
    c.bobV += (-c.bob * Bb.stiffness - c.bobV * bobD) * h;
    c.bob += c.bobV * h;
  }
  const Ln = T.lean;
  const leanT = pose.planting ? Ln.plant : st === 'windup' ? Ln.windup : st === 'lunge' ? Ln.lunge
    : st === 'cling' ? Ln.cling + (still ? 0 : Math.sin(time * Ln.clingWobble[0]) * Ln.clingWobble[1])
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
    if (wasTumbling) for (const l of c.legs) { l.step = -1; l.off = true; } // they step down from the flail
  }
  place(c, pose, time);

  // Legs: each foot plants, and steps in an arc when it trails too far; while tumbling they flail.
  // WO7: the lead, the stride and the step time are sized to the leg and to the speed (the lab's fixed values
  // were tuned for creatures wandering at walkRef; in the game they move many times faster in lab units).
  // Fast moves (the tackle, the slide, the charge, or any speed above runAbove) sweep the feet back under the
  // body instead of stepping.
  const L = T.legs;
  const splay = L.splay[st] ?? 1;
  const stepping = [0, 0];
  for (const l of c.legs) if (l.step >= 0) stepping[l.g]++;
  const fwd = v6.set(Math.sin(c.heading), 0, Math.cos(c.heading)).clone();
  const reach = c.l1 + c.l2;
  const leadDist = Math.min(speed * L.lead, L.leadMaxOfReach * reach);
  const lx = speed > 1e-6 ? (pose.vx / speed) * leadDist : 0;
  const lz = speed > 1e-6 ? (pose.vz / speed) * leadDist : 0;
  const stride = Math.max(c.stepLen, Math.min(c.stepLen * speed / L.walkRef, L.strideMaxOfReach * reach));
  const stepTime = speed > 1e-6 ? clamp(c.stepDur * L.walkRef / speed, L.stepTimeMin, c.stepDur) : c.stepDur;
  const dashing = !pose.tumble && (pose.dash || (pose.grounded && speed > L.runAbove));
  const stats = (c.legStats ??= c.legs.map(() => ({ stretch: 0, ahead: 0, starting: false })));
  // Feet that are off the ground (in the air, the fast pose, a tumble) ride along with the body, then ease
  // toward their pose; otherwise a fast body leaves them trailing far behind.
  if (c.lastBase) carry.set(c.x - c.lastBase.x, c.y - c.lastBase.y, c.z - c.lastBase.z);
  else { carry.set(0, 0, 0); c.lastBase = new THREE.Vector3(); }
  c.lastBase.set(c.x, c.y, c.z);
  c.legs.forEach((l, i) => {
    home.copy(l.home).multiplyScalar(splay).applyAxisAngle(Y, c.heading);
    home.x += c.x;
    home.z += c.z;
    home.y = c.groundY;
    hip.copy(l.hipLocal);
    c.body.localToWorld(hip);
    c.space.worldToLocal(hip);
    v2.copy(l.dir).applyAxisAngle(Y, c.heading);
    // How far ahead of the hip this foot stands at rest (legs that fan forward stand ahead), for checks.
    footToAnkle(c, l, L, fwd, v2, v4, home);
    const restAhead = ((v4.x - hip.x) * fwd.x + (v4.z - hip.z) * fwd.z) / reach;
    let starting = false;
    // First frame: feet start planted, not walking in from the origin. Same for a foot left far behind (a
    // teleport, a restart): it is put straight home rather than striding across the court.
    if (!c.placed || l.foot.distanceTo(hip) > L.snapBeyondOfReach * reach) { l.foot.copy(home); l.step = -1; l.off = false; }
    if (c.tumble > 0 && pose.tumble) {
      const F = T.flail;
      const ph = time * F.rate + i * F.legPhase;
      v1.copy(l.dir).multiplyScalar(l.home.length() * (1 + F.reach * Math.sin(ph)));
      v1.y = c.H * S * F.ride - c.stand * F.lift * (1 + Math.cos(ph * F.bobRate));
      v1.applyQuaternion(c.root.quaternion).add(c.root.position);
      l.foot.add(carry).lerp(v1, ease(L.tuck, dt));
      l.step = -1;
      l.off = true;
    } else if (dashing) {
      // The fast pose: feet swept back behind the hips and tucked up, a dive rather than a reach. Heights are
      // from the body's own ground level (c.y), so it holds through the tackle's hop.
      v1.set(hip.x, c.y + c.stand * L.sweepTuck, hip.z).addScaledVector(fwd, -L.sweep * reach);
      v1.x += (home.x - c.x) * L.sweepSpread;
      v1.z += (home.z - c.z) * L.sweepSpread;
      l.foot.add(carry).lerp(v1, ease(L.tuck, dt));
      l.step = -1;
      l.off = true;
    } else if (!pose.grounded) {
      // In the air: tuck toward the hips, with no lead.
      v1.set(home.x, c.groundY + (c.y - c.groundY) * L.tuckHeight, home.z);
      l.foot.add(carry).lerp(v1, ease(L.tuck, dt));
      l.step = -1;
      l.off = true;
    } else {
      home.x += lx;
      home.z += lz;
      // Keep the landing spot within reach: its ankle no farther than landWithin of maxStretchOfReach from the
      // hip (a creature that stands with straight legs, like the player, would otherwise land overstretched).
      footToAnkle(c, l, L, fwd, v2, v4, home);
      const dy = hip.y - v4.y;
      const maxD = L.maxStretchOfReach * L.landWithin * reach;
      const allowed = Math.sqrt(Math.max(0, maxD * maxD - dy * dy));
      const hx = v4.x - hip.x;
      const hz = v4.z - hip.z;
      const hd = Math.hypot(hx, hz);
      if (hd > allowed) { home.x -= hx * (1 - allowed / hd); home.z -= hz * (1 - allowed / hd); }
      // Back on the ground from the air, a tumble or the fast pose: step down from wherever the foot is.
      if (l.off && l.step < 0) { l.step = 0; l.from.subVectors(l.foot, home); l.off = false; }
      if (l.step < 0) {
        l.foot.y = Math.max(c.groundY, l.foot.y - dt * L.settle);
        footToAnkle(c, l, L, fwd, v2, v3);
        const stretched = v3.distanceTo(hip) > L.maxStretchOfReach * reach && (!standing || L.stretchStepsStanding);
        const trail = Math.hypot(l.foot.x - home.x, l.foot.z - home.z);
        if (stretched || trail > stride * (stepping[1 - l.g] > 0 ? L.otherWait : 1)) {
          l.step = 0;
          l.from.subVectors(l.foot, home); // a step is drawn relative to the body, so the foot never falls behind
          stepping[l.g]++;
          starting = true;
        }
      }
      if (l.step >= 0) {
        l.step += dt / stepTime;
        const u = Math.min(l.step, 1);
        l.foot.copy(home).addScaledVector(l.from, 1 - u);
        l.foot.y = c.groundY + l.from.y * (1 - u) + Math.sin(PI * u) * c.lift;
        if (u >= 1) { l.step = -1; l.foot.y = c.groundY; l.land = 1; c.bobV -= (L.landBob * S) / c.legs.length; }
      }
    }
    l.land = Math.max(0, l.land - dt * L.landDecay);
    // Two-bone IK from hip to foot.
    footToAnkle(c, l, L, fwd, v2, v3);
    v1.subVectors(v3, hip);
    // No straight-locked legs: when the body stands taller than the legs reach (the squash spring stretching
    // the player, a hop's first frame), the foot lifts toward the hip rather than locking the leg straight.
    // (WO32) A planted foot standing still stays on the court up to standOverReach past the limit.
    const lim = (L.maxStretchOfReach + (standing && l.step < 0 && !L.stretchStepsStanding ? L.standOverReach : 0)) * reach;
    const over = v1.length();
    let lifted = false;
    if (over > lim && !(c.tumble > 0 && pose.tumble)) {
      v4.copy(v1).multiplyScalar(1 - lim / over);
      l.foot.sub(v4);
      v3.sub(v4);
      v1.subVectors(v3, hip);
      lifted = true;
    }
    // For checks: how stretched the leg is, and how far its foot is ahead of its hip, as shares of its reach.
    const sg = stats[i];
    sg.stretch = v1.length() / reach;
    sg.ahead = (v1.x * fwd.x + v1.z * fwd.z) / reach;
    sg.restAhead = restAhead;
    sg.drop = (hip.y - v3.y) / reach; // how far the hip is above the ankle
    sg.starting = starting;
    sg.lifted = lifted;
    sg.reached = over / reach; // before any lift
    sg.step = l.step; // -1 planted (or not stepping), else how far through its step
    sg.leg = i;
    sg.mode = c.tumble > 0 && pose.tumble ? 'tumble' : dashing ? 'dash' : !pose.grounded ? 'air' : 'step';
    const dist = Math.min(v1.length(), reach * L.maxReach) || 1e-4;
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
    const [ms, md0] = An.midSpring;
    const [ts, td0] = An.tipSpring;
    const md = damp(ms, md0);
    const td = damp(ts, td0);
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

  // (WO22) The fuse: its tip rides the antennae's tip spring after where the body would hold it, and the fuse
  // turns about its base toward the sprung tip (sway: how much of that turn it takes). It burns shorter by scale.
  if (c.fuse) {
    const fs = c.fuseState;
    const Fz = T.fuse;
    c.fuse.scale.setScalar(pose.burn ?? 1);
    c.fuse.quaternion.identity();
    c.space.updateMatrixWorld(true);
    v1.copy(c.fuse.position);
    c.body.localToWorld(v1);
    c.space.worldToLocal(v1); // the base, in space
    v2.copy(c.fuseTipLocal);
    c.fuse.localToWorld(v2);
    c.space.worldToLocal(v2); // where the tip would sit, held still
    if (!fs.init) { fs.tip.copy(v2); fs.init = true; }
    const [ts, td0] = An.tipSpring;
    const td = damp(ts, td0);
    for (let i = 0; i < n; i++) {
      fs.v.x += ((v2.x - fs.tip.x) * ts - fs.v.x * td) * h;
      fs.v.y += ((v2.y - fs.tip.y) * ts - fs.v.y * td) * h;
      fs.v.z += ((v2.z - fs.tip.z) * ts - fs.v.z * td) * h;
      fs.tip.addScaledVector(fs.v, h);
    }
    // Both directions in the fuse's own frame: turn from where the tip is held to where it has swung.
    v3.copy(fs.tip);
    c.space.localToWorld(v3);
    c.fuse.worldToLocal(v3);
    v4.copy(c.fuseTipLocal);
    if (v3.lengthSq() > 0) {
      qFuse.setFromUnitVectors(v4.normalize(), v3.normalize());
      c.fuse.quaternion.copy(qNone).slerp(qFuse, Fz.sway);
    }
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
    // (WO30) c.lidShift: a dressed creature's lids rest at the model's own lid angle, expressions shifted from it.
    const lidNow = c.lidShift != null ? c.e.lid + c.lidShift : rc.eyes.lids === false ? T.lid.open : c.e.lid;
    e.lid.quaternion.setFromAxisAngle(e.axis, lerp(lidNow, T.lid.closed, blinkA));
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
  const mouthW = c.sh.W * M.scale * (rc.mouth?.width || 1);
  if (c.clay) {
    // (WO27) The mouth shape picked when the pose was struck (strikePose), replaced, never blended.
    const Ms = c.CL.mouths.shapes;
    const shape = c.mouthShape;
    const open = Ms[shape] && !Ms[shape].line ? Ms[shape] : null;
    const restOpen = shape === 'rest' && !c.mouthLine;
    if (c.mouthLine) c.mouthLine.visible = shape === 'rest';
    c.smileLine.visible = shape === 'smile';
    c.mouth.visible = !!open || restOpen;
    if (open) c.mouth.scale.set(open.w * c.mouthJit[0] * mouthW, open.h * c.mouthJit[1] * M.scale, M.depth);
    else c.mouth.scale.set(c.e.mw * mouthW, Math.max(c.e.mh, M.shutBelow) * M.scale, M.depth);
    if (c.teeth) c.teeth.visible = shape === 'rest' || !!open?.teeth;
  } else {
    if (c.mouthLine) {
      const shut = c.e.mh < M.shutBelow;
      c.mouthLine.visible = shut;
      c.mouth.visible = !shut;
    }
    c.mouth.scale.set(c.e.mw * mouthW, c.e.mh * M.scale, M.depth);
  }

  // Glow is a signal: it rises with state. pose.glow pulses it (the bumper's wind-up).
  const Gw = T.glow;
  const gl = Gw.rest + c.e.glow * Gw.scale * (pose.glow ?? 1)
    * (st === 'carry' ? 1 - Gw.carryPulse[1] + Gw.carryPulse[1] * Math.sin(time * Gw.carryPulse[0]) : 1);
  for (const m of c.mats) { m.emissiveIntensity = gl; m.userData.u.uDetail.value = c.detail; }
  if (c.clay) {
    // (WO27) Clay stays matte: its faint emissive rises a little with the tell glow.
    const Mt = c.CL.material;
    const ce = Mt.emissive + Mt.tellGlow * Math.max(0, gl - Gw.rest);
    for (const m of c.clayMats) m.emissiveIntensity = ce;
  } else c.lidM.emissiveIntensity = gl * Gw.lid;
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
  if (!c.clay) {
    bu.uNuc.value.copy(c.nuc);
    if (camera) {
      bu.uCamObj.value.copy(camera.position);
      c.body.worldToLocal(bu.uCamObj.value);
    }
  }
  if (c.shellM) c.shellM.userData.u.uPearl.value = T.pearl;
  // (WO24) The spitter's snout puffs out with the wind-up (pose.snout 0..1) and recoils after a spit (pose.recoil
  // 0..1); the splitter's seam glows (pose.seam 0..1, its tell); the shielder's shield flashes (pose.shieldFlash 0..1).
  if (c.snout) {
    const Sn = T.snout;
    c.snout.scale.set(1, 1, lerp(1, Sn.puff, pose.snout ?? 0) * lerp(1, Sn.recoil, pose.recoil ?? 0));
  }
  if (c.seamM) c.seamM.emissiveIntensity = lerp(T.seam.glow[0], T.seam.glow[1], pose.seam ?? 0);
  if (c.shieldM) c.shieldM.emissiveIntensity = T.shield.flash * (pose.shieldFlash ?? 0);
  if (T.everyOtherSpine) c.spines.forEach((s, i) => { s.visible = i % 2 === 0; });
  if (c.clay) clayParts(c);
}

// (WO27) A splat tucks the parts away (c.splat 0..1): everything on the body shrinks to nothing, legs and antennae
// go; the smear blob trails the body while it lasts.
function clayParts(c) {
  const k = 1 - c.splat;
  for (const { o, s } of c.parts) {
    if (o.userData.animated) o.scale.multiplyScalar(k);
    else o.scale.copy(s).multiplyScalar(k);
  }
  c.world.visible = c.splat < 0.5;
  const Sm = c.CL.smear;
  c.smear.visible = c.smearT > 0;
  if (c.smear.visible) {
    // Behind the body's centre, pointing back along its travel (the root faces the heading), body-width.
    const len = c.H * c.S * Sm.length;
    const w = c.sh.W * c.S * Sm.width;
    c.smear.position.set(0, c.body.position.y + c.H * c.S * c.sq * 0.5, 0);
    c.smear.rotation.set(-PI / 2, 0, 0);
    c.smear.scale.set(w, len, w);
  }
}

// (WO27) Strike a new pose (the clay look's stepped clock): re-seed the boil, nudge the body by a tiny random tilt
// and shift, pick the mouth (with its jitter), count down the smear, and fade the dents. rng: a looks stream.
// mouth: a forced mouth shape (the player's bank shows wide), or null. jitter: false in the 'smooth' timing (no
// stepping: the clay doesn't boil and the body isn't nudged every frame).
export function strikePose(c, rng, dt, mouth, jitter = true) {
  const CL = c.CL;
  const Mo = CL.mouths;
  // The expression this pose shows (the animator sets it too; the mouth is picked from it here).
  setExpression(c, c.exprNext ?? c.expr);
  const was = c.mouthShape;
  c.mouthShape = c.splat > 0.5 ? 'none' : mouth ?? Mo.byExpression[c.expr] ?? 'rest';
  if (jitter) {
    const boil = rng.next() * 100;
    for (const m of c.clayMats) m.userData.u.uBoil.value = boil;
    const nd = CL.nudge * CL.boil;
    c.nudge.tilt = (rng.next() - 0.5) * 2 * nd;
    c.nudge.roll = (rng.next() - 0.5) * 2 * nd;
    c.nudge.x = (rng.next() - 0.5) * 2 * nd;
    c.nudge.z = (rng.next() - 0.5) * 2 * nd;
    c.mouthJit[0] = 1 + (rng.next() - 0.5) * 2 * Mo.jitter;
    c.mouthJit[1] = 1 + (rng.next() - 0.5) * 2 * Mo.jitter;
  } else {
    Object.assign(c.nudge, { tilt: 0, roll: 0, x: 0, z: 0 });
    if (was !== c.mouthShape) c.mouthJit.fill(1);
  }
  c.smearT -= dt;
  // Dents fade over dentsLast; the body's four slots are its uniform.
  const D = c.bodyM.userData.u.uDents.value;
  for (let i = 0; i < D.length; i++) {
    const d = c.dents[i];
    if (d) d.age += dt;
    D[i].w = d ? d.depth * Math.max(0, 1 - d.age / CL.dentsLast) : 0;
    if (d) D[i].set(d.p.x, d.p.y, d.p.z, D[i].w);
  }
  c.poses++;
}

// (WO27) Dent the body: kind 'hit' (a random side) or 'stomp' (the top). Slots are reused oldest first.
export function addDent(c, kind, rng) {
  const CL = c.CL;
  const H = c.H;
  let p;
  if (kind === 'stomp') p = new THREE.Vector3(0, H, 0);
  else {
    const t = 0.3 + rng.next() * 0.4;
    const a = rng.next() * PI * 2;
    const r = c.radiusAt(t);
    p = new THREE.Vector3(Math.sin(a) * r, H * t, Math.cos(a) * r);
  }
  c.dents[c.dentAt % CL.dents.slots] = { p, depth: CL.dents[kind] ?? CL.dents.hit, age: 0 };
  c.dentAt++;
}

// (WO27) Between poses ('glide'): the root follows the sim (where it is, its heading, a tumble), and the legs and
// antennae ride with it, held relative to the root as they were when the pose was struck. The body pose, face and
// clay are held.
export function glide(c, pose) {
  c.heading = pose.heading;
  if (pose.tumble && c.tumble >= 1) c.tumbleQ.copy(pose.tumble);
  placeRoot(c, pose);
  // world = root now * (root at the pose)^-1, so the legs and antennae move with the root.
  m1.compose(c.root.position, c.root.quaternion, ONE);
  m2.compose(c.poseRoot.p, c.poseRoot.q, ONE).invert();
  m1.multiply(m2);
  m1.decompose(c.world.position, c.world.quaternion, v5);
  c.world.scale.copy(ONE);
  c.space.updateMatrixWorld(true);
}

// (WO27) Before a new pose: bake the glide into the feet, the antennae and the fuse tip (they stay where they were
// drawn), reset the world to the space, and after the pose remember where the root was.
export function bakeGlide(c) {
  c.world.updateMatrix();
  const m = c.world.matrix;
  for (const l of c.legs) l.foot.applyMatrix4(m);
  for (const an of c.ants) { an.mid.applyMatrix4(m); an.tip.applyMatrix4(m); }
  if (c.fuseState) c.fuseState.tip.applyMatrix4(m);
  if (c.lastBase) c.lastBase.applyMatrix4(m);
  c.world.position.set(0, 0, 0);
  c.world.quaternion.identity();
}
export function rememberRoot(c) {
  c.poseRoot.p.copy(c.root.position);
  c.poseRoot.q.copy(c.root.quaternion);
}

// Position, turn and squash the root and body (the lab's place()).
function place(c, pose, time) {
  const T = c.T;
  const S = c.S;
  // (WO28) Clay motion: breathing times looks.clay.breath (0: off).
  const breath = T.breath.amount * (c.clay && !c.CL.springs ? c.CL.breath : 1);
  const br = 1 + breath * Math.sin(time * T.breath.rate + c.phase);
  const sy = c.sq * br;
  const sx = (1 / Math.sqrt(Math.max(c.sq, T.breath.minSquash))) * (2 - br);
  // (WO24) pose.hop: a legless mite's hop; pose.shudder: a splitter about to split (sideways, lab units).
  c.body.position.y = c.stand * c.standMul + c.bob + (pose.hop ?? 0);
  c.body.position.x = pose.shudder ?? 0;
  c.body.rotation.x = c.lean + (pose.lean ?? 0);
  // (WO22) swell: the bomb's load makes it bigger (drawing only).
  const sw = S * (1 + (pose.swell ?? 0));
  c.body.scale.set(sw * sx, sw * sy, sw * sx);
  if (c.clay) {
    // (WO27) The pose's nudge (a tiny tilt and shift), and a smear's stretch along the travel (the root faces it).
    c.body.rotation.x += c.nudge.tilt;
    c.body.rotation.z = c.nudge.roll;
    c.body.position.x += c.nudge.x;
    c.body.position.z = c.nudge.z;
    if (c.smearT > 0) c.body.scale.z *= c.CL.smear.stretch;
  }
  placeRoot(c, pose);
}

// Turn and place the root (from the sim, every frame in the clay look's glide).
function placeRoot(c, pose) {
  const S = c.S;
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

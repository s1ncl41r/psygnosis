// The giant in the game (WO14): a pair of huge eyes in the dark beyond the far rim, a blur of a face behind them,
// and one black velvet glove on an arm that runs back to his body. He reads W.giant (his temper, boredom and the
// act in progress) and the reactions the sim decided; he never changes the sim.
//
// Placement: anchored to the camera, so he sits at a fixed row near the top of the screen whatever the player
// does: his head is `dist` ahead of the camera along its horizontal facing, at the height that puts his eyes
// `screenFromTop` of the way down the screen (raised if the court's far rim would cover them), following the
// camera's x by `parallax`. Every number is in src/tuning/giant.js.
import * as THREE from 'three';
import { makeRng } from '../../rng.js';
import { createActing, env } from './acting.js';
import { buildEyes } from './eyes.js';
import { buildFace } from './face.js';
import { buildGlove } from './glove.js';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sm = (t) => t * t * (3 - 2 * t);
const TAU = Math.PI * 2;

// One head: eyes, face and acting. Used by the game and the art board.
export function createGiantHead(G, gm, seed) {
  const rng = makeRng(seed);
  const head = new THREE.Group();
  const eyes = buildEyes(head, G, gm, rng);
  const face = buildFace(head, G, gm);
  const acting = createActing(G, rng);
  return {
    head,
    eyes,
    acting,
    rng,
    // How much light his eyes catch, from a pose.
    light(pose) {
      const glow = clamp(pose.M.bright * lerp(G.glow.pres[0], G.glow.pres[1], pose.pres), 0, G.glow.max);
      return Math.min(1, glow);
    },
    // Pose the eyes and face (after the head is placed). target: where they look (world).
    pose(pose, target) {
      head.updateMatrixWorld(true);
      const light = this.light(pose);
      eyes.update(pose, target, light);
      face.update(pose.M, pose.pres, light);
    },
  };
}

// scene: the game's scene. T: { giant (src/tuning/giant.js), rules, looks }. mats: the material library.
// gm: the giant's materials (createGiantMaterials).
export function createGiant(scene, T, mats, gm) {
  const G = T.giant;
  const { rules, looks } = T;
  const H = createGiantHead(G, gm, G.eyes.textureSeeds.looks);
  scene.add(H.head);
  const glove = buildGlove(G, gm);
  scene.add(glove.root);
  const L = G.glove;
  // The hand's shadow and the fist's warning ring, on the court.
  const shadowMat = mats.giantShadow.clone();
  shadowMat.opacity = 0;
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, L.segments.shadow), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = L.shadowLift;
  const warnMat = mats.giantWarn.clone();
  warnMat.opacity = 0;
  const warn = new THREE.Mesh(new THREE.RingGeometry(1 - L.warnWidth, 1, L.segments.warn), warnMat);
  warn.rotation.x = -Math.PI / 2;
  warn.position.y = L.warnLift;
  scene.add(shadow, warn);

  const home = new THREE.Vector3(...L.home);
  const shoulderAt = new THREE.Vector3(...G.glove.shoulder);
  const tw = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const pos = new THREE.Vector3();
  let handVis = 0;
  let fade = 1;
  let last = null;

  return {
    onEvents(events) {
      for (const e of events) if (e.type === 'giantReact') H.acting.react(e.react);
    },
    // W: the sim world. alpha: 0..1 between the previous step and this one. dt: frame seconds. camera: this frame's,
    // already placed. player: where the player is drawn (three.js axes). keyLight: the key light's position.
    update(W, alpha, dt, camera, player, keyLight) {
      const g = W.giant;
      const R = rules.giant;
      fade = lerp(fade, R.enabled ? 1 : 0, 1 - Math.exp(-dt * G.fadeEase));
      const shown = fade > 0.5;
      H.head.visible = shown;
      const act = R.enabled ? g.act : null;
      // The act proper, on the sim's clock (blended toward the next step, as positions are).
      const proper = act && act.phase !== 'scheme' ? { kind: act.kind, t: Math.max(0, act.t - (1 - alpha) * W.dt) } : null;
      const scale = {
        drop: (act?.kind === 'meddle' ? R.meddleDropAt : R.giftDropAt) / G.studyTimes.drop,
        slam: R.slamAt / G.studyTimes.slam,
      };
      const pose = H.acting.update(dt, { temper: g.temper, bored: g.bored, scheming: act?.phase === 'scheme', act: proper, scale });
      const M = pose.M;
      const time = pose.time;

      // Where he sits: anchored to the camera.
      const P = G.place;
      const cam = camera.position;
      const dist = lerp(P.dist[0], P.dist[1], pose.pres);
      const tilt = THREE.MathUtils.degToRad(looks.camTiltDeg);
      const half = THREE.MathUtils.degToRad(camera.fov) / 2;
      const rowAngle = (fromTop) => -tilt + half * (1 - 2 * fromTop);
      const hx = cam.x * P.parallax;
      const rimR = rules.courtRadius + looks.rimWidth;
      const rimZ = -Math.sqrt(Math.max(0, rimR * rimR - hx * hx));
      const rimAngle = Math.atan2(looks.rimHeight - cam.y, cam.z - rimZ);
      const eyeAngle = Math.atan2(G.eyes.radius * Math.max(G.eyes.minScale, M.size), dist);
      const angle = Math.min(rowAngle(P.minFromTop), Math.max(rowAngle(P.screenFromTop), rimAngle + eyeAngle * P.clearRim));
      const Hd = G.head;
      const shake = Math.max(0, g.temper - Hd.furyShake[0]) * Hd.furyShake[1];
      H.head.position.set(
        hx + Math.sin(time * Hd.swayX[1]) * Hd.swayX[0] + (H.rng.next() - 0.5) * shake,
        cam.y + Math.tan(angle) * dist + Math.sin(time * TAU * Hd.bobY[1]) * Hd.bobY[0] + M.bounce * Hd.bounce - M.dip * Hd.dip,
        cam.z - dist,
      );
      const wob = Math.max(0, M.wob);
      H.head.rotation.set(
        M.dip * Hd.rotDip + Math.sin(time * Hd.rotX[1]) * Hd.rotX[0],
        Math.sin(time * Hd.rotY[1]) * Hd.rotY[0] + (wob ? Math.sin(time * Hd.wobble[1]) * Hd.wobble[0] * wob : 0),
        M.tilt + M.sway * Hd.sway + Math.sin(time * Hd.rotZ[1]) * Hd.rotZ[0],
      );

      // Where he looks: the player; off into the dark when bored; the act's spot during an act; darting while
      // scheming; a double take's glance away; down when sad.
      const Z = G.gaze;
      tw.set(player.x, Z.playerY, player.z);
      if (M.away > 0.01) tw.lerp(v1.set(Z.away[0] + Math.sin(time * Z.awaySwing[1]) * Z.awaySwing[0], Z.away[1], Z.away[2]), M.away);
      const reaction = proper ? G.reactions[proper.kind === 'slam' ? 'slam' : 'reach'] : null;
      if (proper) tw.lerp(v1.set(act.x, Z.actY, act.y), env(pose.actT, [0, Z.actRise, reaction.dur - Z.actFall, reaction.dur]));
      if (pose.dart) tw.addScaledVector(v1.set(...pose.dartOff), pose.dart);
      if (pose.look) tw.lerp(v1.set(player.x + pose.look.at[0], pose.look.at[1], player.z + pose.look.at[2]), pose.look.w);
      tw.y -= M.sag * Z.sag;
      H.pose(pose, tw);

      // The glove: home (hidden, low behind the far rim) unless an act is running.
      pos.copy(home);
      let curl = L.restCurl;
      let open = 0;
      let vis = 0;
      let pitch = L.restPitch;
      let shadowOn = false;
      if (proper) {
        const t = pose.actT;
        const ax = act.x;
        const az = act.y;
        if (proper.kind === 'slam') {
          const S = L.slam;
          const go = env(t, S.go);
          const up = env(t, S.up);
          const hit = t > S.hit[0] && t < S.hit[1];
          vis = env(t, S.vis);
          pos.lerp(v1.set(ax, S.height, az), go);
          pos.y += up * S.rise + (hit ? -S.press : 0);
          curl = S.curl;
          pitch = lerp(S.pitch[0], S.pitch[1], go);
          const sh = env(t, S.shadow.env);
          shadow.position.set(ax, L.shadowLift, az);
          shadow.scale.setScalar(S.shadow.base + sh * S.shadow.grow);
          shadowMat.opacity = sh * S.shadow.opacity;
          warn.position.set(ax, L.warnLift, az);
          warn.scale.setScalar(R.slamRadius);
          warnMat.opacity = env(t, S.warn.env) * (S.warn.base + S.warn.amp * Math.sin(t * S.warn.rate));
          shadowOn = true;
        } else {
          const C = L.reach;
          const up = env(t, C.up);
          const go = env(t, C.go);
          const down = env(t, C.down);
          vis = env(t, C.vis);
          pos.lerp(v1.set(ax, C.hover, az), go);
          pos.y += up * C.lift - down * C.dip;
          open = env(t, C.open);
          curl = C.curl;
          pitch = lerp(C.pitch[0], C.pitch[1], go);
          const sh = env(t, C.shadow.env);
          shadow.position.set(ax, L.shadowLift, az);
          shadow.scale.setScalar(C.shadow.base + sh * C.shadow.grow);
          shadowMat.opacity = sh * C.shadow.opacity;
          warnMat.opacity = 0;
          shadowOn = true;
        }
      }
      if (!shadowOn) {
        shadowMat.opacity = Math.max(0, shadowMat.opacity - dt * L.shadowFade);
        warnMat.opacity = 0;
      }
      handVis = lerp(handVis, vis, 1 - Math.exp(-dt * L.visEase));
      glove.root.visible = shown && handVis > 0.01;
      const nearCourt = 1 - sm(clamp((Math.hypot(pos.x, pos.z) - L.nearCourt[0]) / L.nearCourt[1], 0, 1));
      if (glove.root.visible) {
        glove.pose(pos.clone(), H.head.localToWorld(shoulderAt.clone()), curl, open, pitch, nearCourt);
        camera.updateMatrixWorld();
        glove.view(camera, keyLight);
      }
      last = { camera, shown };
    },
    // For checks: where each eye's centre lands on screen (normalised device coordinates, -1..1, +y up), and
    // whether he's shown.
    eyesOnScreen() {
      if (!last) return null;
      last.camera.updateMatrixWorld();
      return { shown: last.shown, eyes: H.eyes.centres().map((c) => { c.project(last.camera); return { x: c.x, y: c.y }; }) };
    },
  };
}

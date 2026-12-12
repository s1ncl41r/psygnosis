// The renderer: owns the three.js scene and draws whatever the sim says. It reads sim state, never changes it,
// and never touches physics. Entities are matched to meshes by id each frame.
import * as THREE from 'three';
import { makeRng } from '../rng.js';
import { createClay, createGiantMaterials, createMaterials } from './materials/index.js';
import { buildClaySet, clayCourtMaterials } from './claySet.js';
import { createClayFx } from './clayFx.js';
import {
  buildBlock, buildCourt, buildDefender, buildGlassSphere, buildHole, buildHoleTrack, buildPlayer, buildProp, buildRing, buildStars, buildWall, setLean, setWall,
} from './shapes.js';
import { createPickLayer } from './pickLayer.js';
import { createSkins } from './materials/skins.js';
import { buildClayLights, buildLabLights, buildLights, fitLights } from './lights.js';
import { applyLabScene } from './labScene.js';
import { createFollowCamera } from './followCamera.js';
import { createEffects } from './effects.js';
import { createStack } from './stack.js';
import { createStaminaRing } from './staminaRing.js';
import { createChargeRing } from './chargeRing.js';
import { createAimArc } from './aimArc.js';
import { createFloors } from './floors.js';
import { slamPower } from '../sim/down.js';
import { createCreatureLayer } from './creatures/index.js';
import { createGiant } from './giant/index.js';
import { headingToYaw, placeAt, turnTo } from './axes.js';
import { exitSpots, makeCourt } from '../sim/court.js';
import { NO_HURT_TOUCH } from '../sim/contacts.js';
import { createSpitLayer } from './spitLayer.js';

export function createRenderer(canvas, looks) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, looks.maxPixelRatio));
  renderer.shadowMap.enabled = true;
  // PCFShadowMap with shadow.radius gives the soft edge (three.js removed PCFSoftShadowMap).
  renderer.shadowMap.type = THREE.PCFShadowMap;
  return renderer;
}

// The court as drawn: its shape and exits come from the sim's court helper, so drawing and sim agree.
// (A plain-math module: the renderer reads it, the sim never reads the renderer.)
// mode: the world's mode; lines: (WO19, the pitch) the x of each of the team's formation lines.
export function courtLayout(looks, rules, mode = 'sandbox', lines = []) {
  const court = makeCourt(rules, looks, mode);
  const pitch = court.pitch ? { startX: rules.pitch.start[0] + looks.pitch.startLine, lines } : null;
  const radius = court.pitch ? rules.pitch.goal.r : rules.bankRadius;
  return { court, pitch, exits: exitSpots(court, rules), bank: { radius, hoopHeight: rules.hoopHeight } };
}

// Keeps one drawn object per sim entity id: creates new ones, removes gone ones.
function createPool(scene, build) {
  const map = new Map();
  return {
    sync(list, each) {
      const seen = new Set();
      for (const thing of list) {
        seen.add(thing.id);
        let obj = map.get(thing.id);
        if (!obj) {
          obj = build(thing);
          map.set(thing.id, obj);
          scene.add(obj);
        }
        each(thing, obj);
      }
      for (const [id, obj] of map) {
        if (!seen.has(id)) {
          scene.remove(obj);
          map.delete(id);
        }
      }
    },
    clear() {
      for (const obj of map.values()) scene.remove(obj);
      map.clear();
    },
    get: (id) => map.get(id),
  };
}

// creatures: src/tuning/creatures.js (used while looks.creatureArt is on). giantLooks: src/tuning/giant.js (WO14).
export function createView(canvas, looks, rules, wordsLayer, creatures, giantLooks) {
  const renderer = createRenderer(canvas, looks);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(looks.colors.background);
  const rng = makeRng('view');
  const art = looks.creatureArt;

  const mats = createMaterials(looks);
  // (WO27) The clay look (looks.style 'clay', with creature art): plasticine creatures, a clay court on a clay floor
  // inside a painted stone wall, a warm studio light, craft effects. 'gummy' is the look up to WO26.
  const clayLook = art && looks.style === 'clay';
  const clayKit = clayLook ? createClay(looks) : null;
  // (WO28) The set under clay creatures: 'old' (the gummy look's court, floor, fog and background) or 'clay' (the
  // WO27 clay court, clay floor, plum fog and stone wall; shelved). The studio light is its own switch.
  // Both can change while running (the Clay group), so both light rigs and both sets of court materials are kept.
  const claySetOn = () => clayLook && looks.clay.set === 'clay';
  const studioOn = () => clayLook && looks.clay.studioLight;
  const layout = courtLayout(looks, rules);
  let courtNow = layout.court;
  const rigs = clayLook ? { studio: buildClayLights(looks, layout.court), old: buildLabLights(looks, layout.court) } : null;
  let lights = rigs ? (studioOn() ? rigs.studio : rigs.old) : art ? buildLabLights(looks, layout.court) : buildLights(looks, layout.court);
  scene.add(lights);
  // The lab scene colours the old court materials; the clay set's own are swapped in after (useMats).
  const lab = art ? applyLabScene(renderer, scene, looks, mats, layout.court) : null;
  const courtMats = clayLook ? { old: { court: mats.court, rim: mats.rim, clayStrip: undefined }, clay: clayCourtMaterials(looks, clayKit) } : null;
  const useMats = () => courtMats && Object.assign(mats, claySetOn() ? courtMats.clay : courtMats.old);
  useMats();
  let clayKey = clayLook ? `${looks.clay.set}|${looks.clay.studioLight}` : '';
  // (WO19) The court drawn now: the round court, or the pitch with this team's lines (useCourt swaps it).
  let court = buildCourt(looks, mats, layout);
  let courtKey = 'round';
  scene.add(court);
  let set = claySetOn() ? buildClaySet(looks, clayKit, layout.court) : null;
  if (set) scene.add(set);
  const skins = art ? createSkins(creatures) : null;
  const beings = art ? createCreatureLayer(scene, { looks, rules, creatures }, skins, clayKit) : null;
  // (WO27) The stop-motion flicker: exposure and the key light shift a little on each tick of the effects' clock.
  // exposure: the base it shifts from (the lab scene's, or the studio light's).
  const flick = { acc: 0, rng: makeRng('clay-flicker'), exposure: renderer.toneMappingExposure };
  // (WO14) The giant beyond the far rim: eyes, a blurred face and a glove. His own materials, never fogged.
  // (WO15) Shelved: not built at all (#giant unshelves him at boot).
  const giant = giantLooks && !rules.giant.shelved ? createGiant(scene, { giant: giantLooks, rules, looks }, mats, createGiantMaterials(giantLooks)) : null;
  const giantKey = new THREE.Vector3(...looks.labScene.key.from);
  const keyDir = new THREE.Vector3();
  const crown = new THREE.Vector3();
  const gut = new THREE.Vector3();
  // The holes (WO9): the main one (it can drift), a second one shown once bought, and the drift's path.
  let mainHole = court.getObjectByName('hole');
  const second = rules.builds.secondHole;
  const secondHole = buildHole(looks, mats, second.radius, rules.hoopHeight, 'secondHole');
  secondHole.position.set(second.x, 0, second.y);
  secondHole.visible = false;
  scene.add(secondHole);
  const holeTrack = buildHoleTrack(looks, mats, rules.twists.movingHole.radius);
  holeTrack.visible = false;
  scene.add(holeTrack);
  const holePartsOf = (g) => ({ ring: g.getObjectByName('bankRing'), hoop: g.getObjectByName('hoop') });
  const holeParts = [mainHole, secondHole].map(holePartsOf);

  // (WO19) Draw the court the world is on: the pitch (with its team's formation lines) or the round court. On a
  // change the old court is taken down, and the shadows and the fog are fitted to the new one.
  // (WO21) Downward's court is only its outline (the floors are drawn by src/render/floors.js).
  function useCourt(W) {
    const pitch = W.mode === 'pitch';
    const down = W.mode === 'down';
    // (WO24) The arena's bigger circle (keyed by its radius, which the tuning panel can change for the next run).
    const arena = W.mode === 'arena';
    const lines = W.match?.lines ?? [];
    const key = pitch ? `pitch|${lines.join(',')}` : down ? 'down' : arena ? `arena|${W.court.radius}` : 'round';
    if (key === courtKey) return;
    courtKey = key;
    scene.remove(court);
    court.traverse((o) => o.geometry?.dispose());
    const next = courtLayout(looks, rules, pitch ? 'pitch' : down ? 'down' : arena ? 'arena' : 'sandbox', lines);
    courtNow = next.court;
    useMats();
    court = buildCourt(looks, mats, next);
    scene.add(court);
    if (set) {
      scene.remove(set);
      set.traverse((o) => o.geometry?.dispose());
    }
    set = claySetOn() ? buildClaySet(looks, clayKit, next.court) : null;
    if (set) scene.add(set);
    mainHole = court.getObjectByName('hole');
    holeParts[0] = holePartsOf(mainHole);
    fitLights(lights, looks, next.court);
    lab?.setCourt(next.court);
  }
  const wall = buildWall(looks, mats);
  scene.add(wall);
  // The grey-box ball: drawn only with creature art off, but always kept, because the WO2 squash spring
  // (effects) works on it and the creature's body copies the result.
  const player = buildPlayer(looks, mats);
  scene.add(player);
  const craft = clayLook ? createClayFx(scene, looks, clayKit) : null;
  const effects = createEffects(scene, mats, looks, wordsLayer, craft, (id) => beings?.colorOf(id) ?? null);
  const stack = createStack(looks, rules);
  const stamina = createStaminaRing(scene, looks, mats);
  const chargeRing = createChargeRing(scene, looks, mats);
  // (WO25) The shot's aim arc.
  const aimArc = createAimArc(scene, looks, mats);
  const floors = createFloors(scene, looks, rules, mats);
  // (WO21) The camera's height (sim z): the current floor's top, or after a player falling below it; eased at
  // looks.down.camFall. shifts: the sim origin moves (Downward) seen so far.
  let camZ = 0;
  let camShifts = 0;
  const follow = createFollowCamera(looks, 1);
  const shakeV = new THREE.Vector3();
  let time = 0;
  const size = { width: 1, height: 1 };

  // (WO16) Loot is glass spheres; the shelved 'stack' look keeps the WO3 boxes.
  const stackLook = rules.carryShow === 'stack';
  const lootDiameter = stackLook ? looks.lootSize : rules.lootRadius * 2;
  const blocks = createPool(scene, () => (stackLook ? buildBlock(looks, mats) : buildGlassSphere(looks, mats, rules.lootRadius, mats.lootCore)));
  // (WO16) Spheres being absorbed into the player: id -> seconds since the pickup. And spheres streaming out of
  // the player into the hole on a bank: { m, from, to, delay, age }.
  const absorbing = new Map();
  const streaming = [];
  const pick = createPickLayer(scene, looks, rules, mats, wordsLayer);
  // (WO20) The touch ring's material: the library's impact ring, faint (one clone shared by every ring).
  const touchMat = mats.impactRing.clone();
  touchMat.opacity = looks.sudden.touchRing.opacity;
  const defenders = createPool(scene, (d) => {
    const g = new THREE.Group();
    g.add(buildDefender(d.type, d.r, looks, mats));
    const stars = buildStars(looks, mats);
    stars.visible = false;
    g.add(stars);
    // (WO20) Its reach on the pitch's three touches: a faint ring on the court, body radius plus touchReach.
    const touch = buildRing(looks, { to: d.r + rules.touchReach, width: looks.sudden.touchRing.width }, touchMat);
    touch.name = 'touchRing';
    touch.visible = false;
    g.add(touch);
    return g;
  });
  const props = createPool(scene, (p) => buildProp(p, looks, mats));
  // (WO24) The spitter's blobs, landing rings and puddles; each shielder's seconds of shield flash left.
  const spit = createSpitLayer(scene, looks, mats);
  const shieldFlash = new Map();

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    follow.resize(w / Math.max(1, h));
    size.width = w;
    size.height = h;
  }
  resize();
  globalThis.addEventListener?.('resize', resize);

  const lerp = (a, b, k) => a + (b - a) * k;

  // W: the sim world (whether the touch rings show).
  function drawDefender(d, g, alpha, W) {
    const model = g.children[0];
    const stars = g.children[1];
    const dz = lerp(d.prevZ, d.z, alpha);
    placeAt(g, lerp(d.prevX, d.x, alpha), lerp(d.prevY, d.y, alpha), dz);
    // (WO20) The touch ring: on the pitch's three touches, under every defender that hurts to touch (not dizzy,
    // not leaving, not latched; not a grabber unless grabbers hurt), lying on the court.
    const touch = g.children[2];
    if (touch) {
      // (WO24) Never under the arena's creatures: none of them hurts by touch. (WO25) Except in the arena with
      // rules.arena.touchHurts, where everything but a grabber hurts.
      const arena = W.mode === 'arena' && rules.arena.touchHurts;
      const hurts = (!!W.match?.sudden || arena) && d.type !== 'pal' && (arena || !NO_HURT_TOUCH.has(d.type)) && d.dizzy <= 0 && !d.leaving && !d.latched &&
        (d.type !== 'grabber' || (!arena && rules.sudden.grabberHurts));
      touch.visible = hurts;
      touch.position.y = looks.rings.lift - dz;
    }
    stars.visible = d.dizzy > 0;
    if (stars.visible) {
      stars.position.set(0, d.r + looks.stars.above, 0);
      stars.rotation.y = time * looks.stars.spin;
    }
    // With creature art the creature layer draws the body; the grey-box model stays, hidden.
    model.visible = !art;
    if (art) return;
    if (d.dizzy > 0) turnTo(model, d.q);
    else model.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, headingToYaw(d.yaw));
    model.position.set(0, 0, 0);
    const body = model.getObjectByName('body');
    const c = looks.colors;
    if (d.type === 'bumper') {
      const hot = d.st === 'wind' || d.st === 'charge';
      const flashOn = Math.sin(time * looks.greyWindupFlashRate) > 0;
      body.material.color.setHex(hot ? (d.st === 'wind' && flashOn ? c.white : c.danger) : c.bumper);
      body.material.emissive.setHex(hot ? c.dangerGlow : 0);
      if (d.st === 'wind') model.position.set(rng.range(-1, 1) * looks.windupShake, 0, rng.range(-1, 1) * looks.windupShake);
    } else if (d.type === 'hugger' || d.type === 'pal') {
      const s = 1 + Math.sin(d.wob) * looks.huggerPulse;
      body.scale.set(s, 2 - s, s);
      body.material.color.setHex(d.type === 'pal' ? c.pal : d.latched ? c.huggerClinging : c.hugger);
    } else if (d.type === 'leaper') {
      // (WO12) Coiled: its tell, a red glow.
      body.material.emissive.setHex(d.st === 'coiled' ? c.dangerGlow : 0);
    } else if (d.type === 'spitter' || d.type === 'splitter') {
      // (WO24) The tells: a spitter winding up, a splitter about to split, glow red.
      body.material.emissive.setHex(d.st === 'wind' || d.splitT > 0 ? c.dangerGlow : 0);
    } else if (d.type === 'shielder') {
      // (WO24) The shield flashes on a block.
      model.getObjectByName('shield').material.emissive.setHex((shieldFlash.get(d.id) ?? 0) > 0 ? looks.shieldFlashGlow : 0);
    }
  }

  // The bumper's wind-up glow pulse: smooth, windupFlashRate times a second.
  const windupPulse = (t) => {
    const [lo, hi] = looks.windupPulse;
    return lo + (hi - lo) * (0.5 + 0.5 * Math.sin(t * looks.windupFlashRate * Math.PI * 2));
  };
  const lerpPos = (alpha) => (t) => [lerp(t.prevX, t.x, alpha), lerp(t.prevY, t.y, alpha), lerp(t.prevZ, t.z, alpha)];

  return {
    scene,
    materials: mats,
    size,
    onEvents(events, W) {
      // A block lost at the buzzer pops where it was drawn on the swaying stack (its mesh is still pooled
      // until the next draw), not at the sim's straight-up stack spot.
      const shown = events.map((e) => {
        const m = e.type === 'lost' ? blocks.get(e.id) : null;
        return m ? { ...e, x: m.position.x, y: m.position.z, z: m.position.y } : e;
      });
      effects.onEvents(shown, W);
      if (stackLook) stack.onEvents(events, W);
      // (WO16) A pickup flies into the player; a bank streams its spheres out of the player into the hole.
      const BS = looks.bankStream;
      for (const e of events) {
        if (e.type === 'blocked') shieldFlash.set(e.id, looks.shieldFlash);
        if (e.type === 'pickup') absorbing.set(e.id, 0);
        else if ((e.type === 'bank' || e.type === 'dunk') && !stackLook) {
          const from = player.position;
          for (let i = 0; i < e.n; i++) {
            const m = buildGlassSphere(looks, mats, rules.lootRadius, mats.lootCore);
            m.visible = false;
            scene.add(m);
            // From the player's centre (its drawn origin is its lowest point) to the hole's centre on the court.
            streaming.push({ m, from: [from.x, from.y + W.player.radius, from.z], to: [e.hx ?? 0, 0, e.hy ?? 0], delay: i * BS.gap, age: 0 });
          }
        }
      }
      stamina.onEvents(events);
      chargeRing.onEvents(events);
      floors.onEvents(events);
      beings?.onEvents(events, W);
      giant?.onEvents(events);
    },
    // W: the sim world. alpha: 0..1 blend between the previous and current step. dt: frame seconds.
    // render false: move and animate everything but skip the draw call (checks that step frames by the hundred).
    draw(W, alpha, dt, render = true) {
      time += dt;
      useCourt(W);
      const p = W.player;
      const x = lerp(p.prevX, p.x, alpha);
      const y = lerp(p.prevY, p.y, alpha);
      const z = lerp(p.prevZ, p.z, alpha);
      placeAt(player, x, y, z);
      stamina.update(W, x, y, z, dt);
      chargeRing.update(W, x, y, z, dt);
      aimArc.update(W, x, y, z, dt);
      // (WO21) Downward: the floors, the eye lit amber when the slam you'd make now would break through.
      const F = W.down?.floors[0];
      const ready = !!F && slamPower(rules, W.chain.length, Math.max(p.peak, z)) >= F.strength;
      floors.update(W, dt, ready);
      player.rotation.y = headingToYaw(p.facing);
      // (WO12) The air dash leans forward like the tackle lunge.
      const lunging = p.phase === 'tackle' || p.airDashLeft > 0;
      // (WO13) The dash wind-up leans back.
      const winding = p.phase === 'windup';
      // (WO25) Aiming a shot leans toward the hole (the player faces it).
      const aiming = !!p.aim;
      setLean(player, lunging ? looks.tackleLean : p.phase === 'slide' ? looks.slideLean : winding ? looks.windupLean : aiming ? looks.shoot.lean : 0);
      const shown = !(p.safe > 0 && p.phase !== 'tackle' && Math.sin(time * looks.safeBlinkRate) > 0);
      player.visible = shown && !art;
      if (art) {
        const PL = creatures.playerLean;
        beings.update(W, lerpPos(alpha), dt, time, follow.camera, {
          squash: effects.squash,
          squashKick: effects.takeSquashKick(),
          lean: lunging ? PL.tackle : p.phase === 'slide' ? PL.slide : winding ? PL.windup : aiming ? PL.aim : 0,
          visible: shown,
          // Between rounds of the timed loop (WO8) the court stands still, as when paused. (WO16: the target
          // loop's clear and pick keep moving.)
          frozen: W.paused || W.over || (W.run !== null && (W.run.phase === 'buzzer' || W.run.phase === 'home')),
          windupPulse,
          // (WO22) The bomb: cracks open when a dunk in the eye would break the floor; its fuse throws sparks.
          ready,
          spark: effects.spark,
        });
        // The skins light from the key light's direction, in view space.
        keyDir.copy(lights.userData.key.position).transformDirection(follow.camera.matrixWorldInverse);
        skins.shared.uKeyV.value.copy(keyDir);
        skins.shared.uTime.value = time;
        lab.update(dt, follow.camera);
      }
      if (clayLook) {
        clayKit.sync();
        // (WO28) The Set or the Studio light changed: swap the light rig, re-apply the exposure, background and fog,
        // and rebuild the court (and the clay set) in the chosen materials.
        const ck = `${looks.clay.set}|${looks.clay.studioLight}`;
        if (ck !== clayKey) {
          clayKey = ck;
          scene.remove(lights);
          lights = studioOn() ? rigs.studio : rigs.old;
          fitLights(lights, looks, courtNow);
          scene.add(lights);
          lab.useClay(true);
          flick.exposure = renderer.toneMappingExposure;
          courtKey = '';
          useCourt(W);
        }
        // The flicker steps with the craft effects' clock; off in the 'smooth' timing (the control).
        const CL = looks.clay;
        flick.acc += dt;
        if (flick.acc >= 1 / CL.fx.rate) {
          flick.acc = 0;
          const on = CL.flicker && CL.timing !== 'smooth';
          const a = on ? CL.flickerAmount : 0;
          renderer.toneMappingExposure = flick.exposure * (1 + flick.rng.range(-a, a));
          lights.userData.key.intensity = lights.userData.keyIntensity * (1 + flick.rng.range(-a, a));
        }
      }

      for (const [id, age] of absorbing) absorbing.set(id, age + dt);
      const pcx = x;
      const pcy = y;
      const pcz = z + p.radius;
      blocks.sync(W.blocks, (b, m) => {
        if (stackLook) {
          const bright = b.state !== 'ground';
          m.material = b.decoy ? mats.decoy : bright ? mats.loot : mats.lootDim;
        } else {
          // (WO16) The core says what it is: amber loot, a violet decoy.
          m.children[0].material = b.decoy ? mats.decoyCore : mats.lootCore;
        }
        m.visible = true;
        m.scale.setScalar(1);
        if (b.state === 'carried') {
          if (stackLook) return; // the stack places it below
          // (WO16) Carried spheres are inside the player: drawn only while flying in and shrinking to nothing.
          const age = absorbing.get(b.id);
          const k = age === undefined ? 1 : Math.min(1, age / looks.absorb.time);
          if (k >= 1) {
            absorbing.delete(b.id);
            m.visible = false;
            return;
          }
          // From where it is drawn now toward the player's centre, shrinking.
          m.position.x += (pcx - m.position.x) * k;
          m.position.y += (pcz - m.position.y) * k;
          m.position.z += (pcy - m.position.z) * k;
          m.scale.setScalar(1 - k);
          return;
        }
        absorbing.delete(b.id);
        if (b.state === 'stolen') {
          const d = W.defenders.find((q) => q.id === b.holder);
          // With creature art the stolen block sits in the grabber's gut, where the nucleus is.
          const size = art && d ? beings.gut(d.id, gut) : null;
          // A greedy grabber's second block (WO9) sits above the first.
          const up = d && b.id === d.loot2 ? looks.secondLootUp : 0;
          if (size) {
            m.position.copy(gut);
            m.position.y += up * size;
            m.scale.setScalar(size / lootDiameter);
            m.rotation.set(time * creatures.gutSpin[0], time * creatures.gutSpin[1], 0);
            return;
          }
          if (d) {
            placeAt(m, d.x, d.y, d.z + d.r + rules.grabber.carryLift + up * lootDiameter);
            m.rotation.set(0, time * looks.stolenSpin, 0);
          }
          return;
        }
        placeAt(m, lerp(b.prevX, b.x, alpha), lerp(b.prevY, b.y, alpha), lerp(b.prevZ, b.z, alpha));
        turnTo(m, b.q);
        if (b.ttl < Infinity) {
          const k = looks.blink;
          m.visible = !(Math.sin(b.ttl * (b.ttl < k.fastBelow ? k.fast : k.slow)) > 0);
        }
      });
      // (Shelved 'stack' look) The stack starts on the creature's crown (sim axes); grey-box: on top of the ball.
      if (stackLook) {
        const base = art ? beings.crown(crown) : null;
        stack.update(dt, W, base ? base.x : x, base ? base.z : y, base ? base.y : z + p.radius * 2, (id) => blocks.get(id));
      }
      // (WO16) A bank's spheres streaming into the hole, one after another, on a low arc, shrinking as they land.
      const BS = looks.bankStream;
      for (let i = streaming.length - 1; i >= 0; i--) {
        const s = streaming[i];
        s.age += dt;
        const k = (s.age - s.delay) / BS.time;
        s.m.visible = k >= 0 && k < 1;
        if (k >= 1) {
          scene.remove(s.m);
          streaming.splice(i, 1);
          continue;
        }
        if (k < 0) continue;
        s.m.position.set(
          s.from[0] + (s.to[0] - s.from[0]) * k,
          s.from[1] + (s.to[1] - s.from[1]) * k + Math.sin(k * Math.PI) * BS.arc,
          s.from[2] + (s.to[2] - s.from[2]) * k,
        );
        s.m.scale.setScalar(1 - k * k);
      }
      pick.update(W, dt, follow.camera, size, lerpPos(alpha), [x, y, z]);
      for (const [id, s] of shieldFlash) shieldFlash.set(id, s - dt);
      defenders.sync(W.defenders.concat(W.pals), (d, g) => drawDefender(d, g, alpha, W));
      spit.update(W);
      props.sync(W.props, (q, m) => {
        placeAt(m, lerp(q.prevX, q.x, alpha), lerp(q.prevY, q.y, alpha), lerp(q.prevZ, q.z, alpha));
        turnTo(m, q.q);
      });
      setWall(wall, looks, W.banked);

      // The holes sit where the sim says (the main one drifts with the moving-hole twist; WO9).
      const [h0, h1] = W.holes;
      mainHole.position.set(h0.x, 0, h0.y);
      // (WO21) Downward's eye is drawn by the floors, not as a hole with a hoop.
      mainHole.visible = W.mode !== 'down';
      secondHole.visible = !!h1;
      holeTrack.visible = !!W.run?.twists.includes('movingHole');

      // The bank rings and hoops light up while the player carries a stack.
      const carrying = W.chain.length > 0;
      const c = looks.colors;
      mats.bankRing.color.setHex(carrying ? c.bankRingLit : c.bankRing);
      mats.bankRing.emissive.setHex(carrying ? c.bankRingGlow : 0);
      const flash = effects.hoopFlash;
      mats.hoop.emissive.setHex(flash > 0 || carrying ? c.hoopFlash : 0);
      mats.hoop.emissiveIntensity = flash > 0 ? 1 : 0.35;
      for (const h of holeParts) {
        h.ring.scale.setScalar(carrying ? 1 + Math.sin(time * looks.bankPulseRate) * looks.bankPulse : 1);
        h.hoop.scale.setScalar(1 + flash * looks.hoopFlashGrow);
      }

      effects.update(dt, W, player, follow.camera, size);
      // (WO19) On the pitch the focus leads toward the goal (+x).
      const lead = W.mode === 'pitch' ? looks.pitchCam.lead : 0;
      // (WO21) Downward: the camera's height follows the floor you're on, and you down when you fall below it; when
      // the sim's origin moves up a floor, the camera's height moves with it (so nothing jumps on screen).
      if (W.down) {
        if (W.down.shifts !== camShifts) {
          camZ += (W.down.shifts - camShifts) * rules.down.gap;
          camShifts = W.down.shifts;
        }
        camZ += (Math.min(0, z) - camZ) * (1 - Math.exp(-looks.down.camFall * dt));
      } else {
        camZ = 0;
        camShifts = 0;
      }
      // (WO24) The arena's camera sits a little further back.
      follow.distance = W.mode === 'arena' ? looks.arenaCam.distance : null;
      follow.update(x + lead, y, p.vx, p.vy, dt, effects.shakeOffset(shakeV), camZ);
      // (WO14) The giant is placed from this frame's camera, so he holds his row on screen.
      if (giant) {
        follow.camera.updateMatrixWorld();
        giant.update(W, alpha, dt, follow.camera, player.position, giantKey);
      }
      if (render) renderer.render(scene, follow.camera);
    },
    // (WO14) The giant, for checks: where his eyes land on screen.
    giant: giant ? { eyes: () => giant.eyesOnScreen() } : null,
    // (WO19) The camera, for checks: its focus (sim axes, on the court), its position (sim axes), and whether a
    // point on the court (sim axes) is inside the camera's view and its far plane.
    camera: () => {
      const c = follow.camera;
      const f = follow.focus;
      return { focus: { x: f.x, y: f.z }, position: { x: c.position.x, y: c.position.z, z: c.position.y }, far: c.far };
    },
    onScreen(x, y, z = 0) {
      const c = follow.camera;
      c.updateMatrixWorld();
      const v = new THREE.Vector3(x, z, y).project(c);
      return { x: v.x, y: v.y, inView: Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z >= -1 && v.z <= 1 };
    },
    // What the creatures show, for checks: expression per entity id, glow, patch report, the stack's base.
    art: art ? {
      expressions: () => beings.expressions(),
      states: creatures.states,
      // Where block id is drawn (sim axes), or null.
      blockAt: (id) => {
        const m = blocks.get(id);
        return m ? { x: m.position.x, y: m.position.z, z: m.position.y, scale: m.scale.x, visible: m.visible } : null;
      },
      glow: () => beings.glow(),
      legs: () => beings.legs(),
      model: () => beings.model(), // (WO30) the generated player model's legs, or null while it isn't dressed
      // (WO27) The look, each creature's poses struck (and its first foot and root), the craft effects alive.
      look: looks.style,
      clay: clayLook,
      poses: () => beings.poses(),
      craft: () => craft?.counts() ?? null,
      exposure: () => renderer.toneMappingExposure,
      fog: () => lab.fog(),
      crown: () => beings.crown(new THREE.Vector3()),
      gut: (id) => {
        const v = new THREE.Vector3();
        const size = beings.gut(id, v);
        return size ? { x: v.x, y: v.z, z: v.y, size } : null;
      },
    } : null,
    reset() {
      beings?.reset();
      blocks.clear();
      defenders.clear();
      props.clear();
      effects.clear();
      stack.reset();
      pick.reset();
      absorbing.clear();
      for (const s of streaming) scene.remove(s.m);
      streaming.length = 0;
      stamina.reset();
      chargeRing.reset();
      aimArc.reset();
      floors.reset();
      spit.reset();
      shieldFlash.clear();
      camZ = 0;
      camShifts = 0;
    },
    // (WO24) The spitter's landing rings and puddles drawn now, for checks: [{ id, x, y, r, visible }].
    spitMarks: () => spit.marks(),
  };
}

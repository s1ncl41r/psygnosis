// The renderer: owns the three.js scene and draws whatever the sim says. It reads sim state, never changes it,
// and never touches physics. Entities are matched to meshes by id each frame.
import * as THREE from 'three';
import { makeRng } from '../rng.js';
import { createGiantMaterials, createMaterials } from './materials/index.js';
import { buildBlock, buildCourt, buildDefender, buildHole, buildHoleTrack, buildPlayer, buildProp, buildStars, buildWall, setLean, setWall } from './shapes.js';
import { createSkins } from './materials/skins.js';
import { buildLabLights, buildLights } from './lights.js';
import { applyLabScene } from './labScene.js';
import { createFollowCamera } from './followCamera.js';
import { createEffects } from './effects.js';
import { createStack } from './stack.js';
import { createStaminaRing } from './staminaRing.js';
import { createCreatureLayer } from './creatures/index.js';
import { createGiant } from './giant/index.js';
import { headingToYaw, placeAt, turnTo } from './axes.js';
import { exitSpots, makeCourt } from '../sim/court.js';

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
export function courtLayout(looks, rules) {
  const court = makeCourt(rules, looks);
  return { court, exits: exitSpots(court, rules), bank: { radius: rules.bankRadius, hoopHeight: rules.hoopHeight } };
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
  const layout = courtLayout(looks, rules);
  const court = buildCourt(looks, mats, layout);
  scene.add(court);
  const lights = art ? buildLabLights(looks, layout.court) : buildLights(looks, layout.court);
  scene.add(lights);
  const lab = art ? applyLabScene(renderer, scene, looks, mats, layout.court) : null;
  const skins = art ? createSkins(creatures) : null;
  const beings = art ? createCreatureLayer(scene, { looks, rules, creatures }, skins) : null;
  // (WO14) The giant beyond the far rim: eyes, a blurred face and a glove. His own materials, never fogged.
  // (WO15) Shelved: not built at all (#giant unshelves him at boot).
  const giant = giantLooks && !rules.giant.shelved ? createGiant(scene, { giant: giantLooks, rules, looks }, mats, createGiantMaterials(giantLooks)) : null;
  const giantKey = new THREE.Vector3(...looks.labScene.key.from);
  const keyDir = new THREE.Vector3();
  const crown = new THREE.Vector3();
  const gut = new THREE.Vector3();
  // The holes (WO9): the main one (it can drift), a second one shown once bought, and the drift's path.
  const mainHole = court.getObjectByName('hole');
  const second = rules.builds.secondHole;
  const secondHole = buildHole(looks, mats, second.radius, rules.hoopHeight, 'secondHole');
  secondHole.position.set(second.x, 0, second.y);
  secondHole.visible = false;
  scene.add(secondHole);
  const holeTrack = buildHoleTrack(looks, mats, rules.twists.movingHole.radius);
  holeTrack.visible = false;
  scene.add(holeTrack);
  const holeParts = [mainHole, secondHole].map((g) => ({ ring: g.getObjectByName('bankRing'), hoop: g.getObjectByName('hoop') }));
  const wall = buildWall(looks, mats);
  scene.add(wall);
  // The grey-box ball: drawn only with creature art off, but always kept, because the WO2 squash spring
  // (effects) works on it and the creature's body copies the result.
  const player = buildPlayer(looks, mats);
  scene.add(player);
  const effects = createEffects(scene, mats, looks, wordsLayer);
  const stack = createStack(looks, rules);
  const stamina = createStaminaRing(scene, looks, mats);
  const follow = createFollowCamera(looks, 1);
  const shakeV = new THREE.Vector3();
  let time = 0;
  const size = { width: 1, height: 1 };

  const blocks = createPool(scene, () => buildBlock(looks, mats));
  const defenders = createPool(scene, (d) => {
    const g = new THREE.Group();
    g.add(buildDefender(d.type, d.r, looks, mats));
    const stars = buildStars(looks, mats);
    stars.visible = false;
    g.add(stars);
    return g;
  });
  const props = createPool(scene, (p) => buildProp(p, looks, mats));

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

  function drawDefender(d, g, alpha) {
    const model = g.children[0];
    const stars = g.children[1];
    placeAt(g, lerp(d.prevX, d.x, alpha), lerp(d.prevY, d.y, alpha), lerp(d.prevZ, d.z, alpha));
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
      stack.onEvents(events, W);
      stamina.onEvents(events);
      beings?.onEvents(events, W);
      giant?.onEvents(events);
    },
    // W: the sim world. alpha: 0..1 blend between the previous and current step. dt: frame seconds.
    // render false: move and animate everything but skip the draw call (checks that step frames by the hundred).
    draw(W, alpha, dt, render = true) {
      time += dt;
      const p = W.player;
      const x = lerp(p.prevX, p.x, alpha);
      const y = lerp(p.prevY, p.y, alpha);
      const z = lerp(p.prevZ, p.z, alpha);
      placeAt(player, x, y, z);
      stamina.update(W, x, y, z, dt);
      player.rotation.y = headingToYaw(p.facing);
      // (WO12) The air dash leans forward like the tackle lunge.
      const lunging = p.phase === 'tackle' || p.airDashLeft > 0;
      // (WO13) The dash wind-up leans back.
      const winding = p.phase === 'windup';
      setLean(player, lunging ? looks.tackleLean : p.phase === 'slide' ? looks.slideLean : winding ? looks.windupLean : 0);
      const shown = !(p.safe > 0 && p.phase !== 'tackle' && Math.sin(time * looks.safeBlinkRate) > 0);
      player.visible = shown && !art;
      if (art) {
        const PL = creatures.playerLean;
        beings.update(W, lerpPos(alpha), dt, time, follow.camera, {
          squash: effects.squash,
          lean: lunging ? PL.tackle : p.phase === 'slide' ? PL.slide : winding ? PL.windup : 0,
          visible: shown,
          // Between rounds (WO8) the court stands still, as when paused.
          frozen: W.paused || W.over || (W.run !== null && W.run.phase !== 'play'),
          windupPulse,
        });
        // The skins light from the key light's direction, in view space.
        keyDir.copy(lights.userData.key.position).transformDirection(follow.camera.matrixWorldInverse);
        skins.shared.uKeyV.value.copy(keyDir);
        skins.shared.uTime.value = time;
        lab.update(dt, follow.camera);
      }

      blocks.sync(W.blocks, (b, m) => {
        const bright = b.state !== 'ground';
        m.material = b.decoy ? mats.decoy : bright ? mats.loot : mats.lootDim;
        m.visible = true;
        m.scale.setScalar(1);
        if (b.state === 'carried') return; // the stack places it below
        if (b.state === 'stolen') {
          const d = W.defenders.find((q) => q.id === b.holder);
          // With creature art the stolen block sits in the grabber's gut, where the nucleus is.
          const size = art && d ? beings.gut(d.id, gut) : null;
          // A greedy grabber's second block (WO9) sits above the first.
          const up = d && b.id === d.loot2 ? looks.secondLootUp : 0;
          if (size) {
            m.position.copy(gut);
            m.position.y += up * size;
            m.scale.setScalar(size / looks.lootSize);
            m.rotation.set(time * creatures.gutSpin[0], time * creatures.gutSpin[1], 0);
            return;
          }
          if (d) {
            placeAt(m, d.x, d.y, d.z + d.r + rules.grabber.carryLift + up * looks.lootSize);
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
      // The stack starts on the creature's crown (sim axes); grey-box: on top of the ball.
      const base = art ? beings.crown(crown) : null;
      stack.update(dt, W, base ? base.x : x, base ? base.z : y, base ? base.y : z + p.radius * 2, (id) => blocks.get(id));
      defenders.sync(W.defenders.concat(W.pals), (d, g) => drawDefender(d, g, alpha));
      props.sync(W.props, (q, m) => {
        placeAt(m, lerp(q.prevX, q.x, alpha), lerp(q.prevY, q.y, alpha), lerp(q.prevZ, q.z, alpha));
        turnTo(m, q.q);
      });
      setWall(wall, looks, W.banked);

      // The holes sit where the sim says (the main one drifts with the moving-hole twist; WO9).
      const [h0, h1] = W.holes;
      mainHole.position.set(h0.x, 0, h0.y);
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
      follow.update(x, y, p.vx, p.vy, dt, effects.shakeOffset(shakeV));
      // (WO14) The giant is placed from this frame's camera, so he holds his row on screen.
      if (giant) {
        follow.camera.updateMatrixWorld();
        giant.update(W, alpha, dt, follow.camera, player.position, giantKey);
      }
      if (render) renderer.render(scene, follow.camera);
    },
    // (WO14) The giant, for checks: where his eyes land on screen.
    giant: giant ? { eyes: () => giant.eyesOnScreen() } : null,
    // What the creatures show, for checks: expression per entity id, glow, patch report, the stack's base.
    art: art ? {
      expressions: () => beings.expressions(),
      states: creatures.states,
      // Where block id is drawn (sim axes), or null.
      blockAt: (id) => {
        const m = blocks.get(id);
        return m ? { x: m.position.x, y: m.position.z, z: m.position.y, scale: m.scale.x } : null;
      },
      glow: () => beings.glow(),
      legs: () => beings.legs(),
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
      stamina.reset();
    },
  };
}

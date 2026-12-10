// The renderer: owns the three.js scene and draws whatever the sim says. It reads sim state, never changes it,
// and never touches physics. Entities are matched to meshes by id each frame.
import * as THREE from 'three';
import { makeRng } from '../rng.js';
import { createMaterials } from './materials/index.js';
import { buildBlock, buildCourt, buildDefender, buildPlayer, buildProp, buildStars, buildWall, setLean, setWall } from './shapes.js';
import { buildLights } from './lights.js';
import { createFollowCamera } from './followCamera.js';
import { createEffects } from './effects.js';
import { createStack } from './stack.js';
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

export function createView(canvas, looks, rules, wordsLayer) {
  const renderer = createRenderer(canvas, looks);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(looks.colors.background);
  const rng = makeRng('view');

  const mats = createMaterials(looks);
  const layout = courtLayout(looks, rules);
  const court = buildCourt(looks, mats, layout);
  scene.add(court);
  scene.add(buildLights(looks, layout.court));
  const bankRing = court.getObjectByName('bankRing');
  const hoop = court.getObjectByName('hoop');
  const wall = buildWall(looks, mats);
  scene.add(wall);
  const player = buildPlayer(looks, mats);
  scene.add(player);
  const effects = createEffects(scene, mats, looks, wordsLayer);
  const stack = createStack(looks, rules);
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
    if (d.dizzy > 0) turnTo(model, d.q);
    else model.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, headingToYaw(d.yaw));
    model.position.set(0, 0, 0);
    const body = model.getObjectByName('body');
    const c = looks.colors;
    if (d.type === 'bumper') {
      const hot = d.st === 'wind' || d.st === 'charge';
      const flashOn = Math.sin(time * looks.windupFlashRate) > 0;
      body.material.color.setHex(hot ? (d.st === 'wind' && flashOn ? c.white : c.danger) : c.bumper);
      body.material.emissive.setHex(hot ? c.dangerGlow : 0);
      if (d.st === 'wind') model.position.set(rng.range(-1, 1) * looks.windupShake, 0, rng.range(-1, 1) * looks.windupShake);
    } else if (d.type === 'hugger') {
      const s = 1 + Math.sin(d.wob) * looks.huggerPulse;
      body.scale.set(s, 2 - s, s);
      body.material.color.setHex(d.latched ? c.huggerClinging : c.hugger);
    }
    stars.visible = d.dizzy > 0;
    if (stars.visible) {
      stars.position.set(0, d.r + looks.stars.above, 0);
      stars.rotation.y = time * looks.stars.spin;
    }
  }

  return {
    scene,
    materials: mats,
    size,
    onEvents(events, W) {
      effects.onEvents(events, W);
      stack.onEvents(events, W);
    },
    // W: the sim world. alpha: 0..1 blend between the previous and current step. dt: frame seconds.
    draw(W, alpha, dt) {
      time += dt;
      const p = W.player;
      const x = lerp(p.prevX, p.x, alpha);
      const y = lerp(p.prevY, p.y, alpha);
      const z = lerp(p.prevZ, p.z, alpha);
      placeAt(player, x, y, z);
      player.rotation.y = headingToYaw(p.facing);
      setLean(player, p.phase === 'tackle' ? looks.tackleLean : p.phase === 'slide' ? looks.slideLean : 0);
      player.visible = !(p.safe > 0 && p.phase !== 'tackle' && Math.sin(time * looks.safeBlinkRate) > 0);

      blocks.sync(W.blocks, (b, m) => {
        const bright = b.state !== 'ground';
        m.material = bright ? mats.loot : mats.lootDim;
        m.visible = true;
        if (b.state === 'carried') return; // the stack places it below
        if (b.state === 'stolen') {
          const d = W.defenders.find((q) => q.id === b.holder);
          if (d) {
            placeAt(m, d.x, d.y, d.z + d.r + rules.grabber.carryLift);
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
      stack.update(dt, W, x, y, z, (id) => blocks.get(id));
      defenders.sync(W.defenders, (d, g) => drawDefender(d, g, alpha));
      props.sync(W.props, (q, m) => {
        placeAt(m, lerp(q.prevX, q.x, alpha), lerp(q.prevY, q.y, alpha), lerp(q.prevZ, q.z, alpha));
        turnTo(m, q.q);
      });
      setWall(wall, looks, W.banked);

      // The bank ring and hoop light up while the player carries a stack.
      const carrying = W.chain.length > 0;
      const c = looks.colors;
      mats.bankRing.color.setHex(carrying ? c.bankRingLit : c.bankRing);
      mats.bankRing.emissive.setHex(carrying ? c.bankRingGlow : 0);
      bankRing.scale.setScalar(carrying ? 1 + Math.sin(time * looks.bankPulseRate) * looks.bankPulse : 1);
      const flash = effects.hoopFlash;
      mats.hoop.emissive.setHex(flash > 0 || carrying ? c.hoopFlash : 0);
      mats.hoop.emissiveIntensity = flash > 0 ? 1 : 0.35;
      hoop.scale.setScalar(1 + flash * looks.hoopFlashGrow);

      effects.update(dt, W, player, follow.camera, size);
      follow.update(x, y, p.vx, p.vy, dt, effects.shakeOffset(shakeV));
      renderer.render(scene, follow.camera);
    },
    reset() {
      blocks.clear();
      defenders.clear();
      props.clear();
      effects.clear();
      stack.reset();
    },
  };
}

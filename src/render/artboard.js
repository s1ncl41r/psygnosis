// The debug art board (#artboard or ?artboard): every material, shape and effect at once.
// Anything new in the material library, shapes or effects appears here.
// Rows, back to front: material swatches; the bank, hoop and wall; defenders (each type and state);
// the player's poses, loot and props; rings and a frozen particle burst. Every floating word is listed.
import * as THREE from 'three';
import { createClay, createGiantMaterials, createMaterials } from './materials/index.js';
import { clayCourtMaterials } from './claySet.js';
import { createClayFx } from './clayFx.js';
import { createPoseClock } from './creatures/clock.js';
import { addDent } from './creatures/animate.js';
import { makeRng } from '../rng.js';
import {
  buildBlock, buildCourt, buildDefender, buildFlatRing, buildGlassSphere, buildHole, buildHoleTrack, buildPickup, buildPitchLine, buildPlayer, buildProp, buildRing, buildStars, buildWall,
  setLean, setSquash, setWall,
} from './shapes.js';
import { buildClayLights, buildLabLights, buildLights } from './lights.js';
import { applyLabScene } from './labScene.js';
import { createSkins } from './materials/skins.js';
import { playerModelUrl, standingCreature } from './creatures/index.js';
import { dressCreature, loadModel } from './creatures/model.js';
import { courtLayout, createRenderer } from './view.js';
import { t, stringIds } from '../i18n/index.js';
import { buildStaminaRing, setStaminaRing } from './staminaRing.js';
import { buildChargeRing, setChargeRing } from './chargeRing.js';
import { buildAimArc, setAimArc } from './aimArc.js';
import { buildEye } from './floors.js';
import { createGiantHead } from './giant/index.js';
import { buildGlove } from './giant/glove.js';

// creatures: src/tuning/creatures.js. With looks.creatureArt on, the board uses the game's lab lights and adds
// every creature in every expression, plus the creature skins.
// feel: src/tuning/feel.js (WO12: the stamina ring's examples).
// giantLooks: src/tuning/giant.js (WO14: the giant's row).
export function createArtboard(canvas, looks, rules, wordsLayer, creatures, feel, giantLooks) {
  const renderer = createRenderer(canvas, looks);
  const gloves = [];
  const giantKey = new THREE.Vector3(...looks.labScene.key.from);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(looks.colors.background);
  const layout = courtLayout(looks, rules);
  const art = looks.creatureArt;
  // (WO27) The clay look: clay creatures, a clay court, the studio light, and a row of the clay look's pieces.
  const clayLook = art && looks.style === 'clay';
  const clayKit = clayLook ? createClay(looks) : null;
  const clock = clayLook ? createPoseClock(looks, makeRng('artboard-poses')) : null;
  const clayOpts = clayLook ? { kit: clayKit, C: looks.clay, clock } : null;
  // (WO28) The studio light and the clay court follow their own switches (the stone wall's swatch is always shown).
  const lights = clayLook && looks.clay.studioLight ? buildClayLights(looks, layout.court) : art ? buildLabLights(looks, layout.court) : buildLights(looks, layout.court);
  scene.add(lights);
  const mats = createMaterials(looks);
  const lab = art ? applyLabScene(renderer, scene, looks, mats, layout.court) : null;
  if (clayLook && looks.clay.set === 'clay') Object.assign(mats, clayCourtMaterials(looks, clayKit));
  const skins = art ? createSkins(creatures) : null;
  const AB = looks.artboard;
  const standing = [];
  const craft = clayLook ? createClayFx(scene, looks, clayKit) : null;
  let clayPieces = null; // (WO27) places the craft pieces, once the camera exists
  if (art) {
    // Every creature (a row each) in every expression (a column each).
    // (WO24) The arena's creatures follow, one row each (the Leaper's states stay beside its row).
    const roles = ['player', 'bumper', 'grabber', 'hugger', 'pal', 'leaper', 'spitter', 'splitter', 'splitling', 'shielder', 'mite'];
    const names = Object.keys(creatures.expressions);
    const G = AB.grid;
    roles.forEach((role, ri) => {
      const half = role === 'player' ? looks.playerRadius : rules[role].radius;
      names.forEach((expr, ei) => {
        const x = (ei - (names.length - 1) / 2) * G.col;
        const s = standingCreature(role, `${role}-${expr}`, half, skins, creatures, x, G.z - ri * G.row, expr, undefined, null, null, clayOpts);
        scene.add(s.c.space);
        standing.push(s);
      });
    });
    // (WO12) The Leaper in each of its states (coiled crouched low), beside the grid's last row.
    const LS = creatures.states.leaper;
    Object.entries(LS).forEach(([st, expr], k) => {
      const x = ((names.length + 1) / 2 + k) * G.col;
      const stand = st === 'coiled' ? creatures.stand.coilStand : undefined;
      const s = standingCreature('leaper', `leaper-${st}`, rules.leaper.radius, skins, creatures, x, G.z - roles.indexOf('leaper') * G.row, expr, stand, null, null, clayOpts);
      scene.add(s.c.space);
      standing.push(s);
    });
    // (WO24) Each new creature's tell beside its row: the spitter winding up (snout puffed, glowing) and just after
    // a spit (snout recoiled), the splitter about to split (seam glowing), the shielder blocking (shield flashing);
    // then the spit blob, its landing ring and the puddle beside the spitter.
    const SP = creatures.states;
    const tells = [
      ['spitter', SP.spitter.wind, { snout: 1, glow: 1 }],
      ['spitter', SP.spitter.spit, { recoil: 1 }],
      ['splitter', SP.splitter.splitting, { seam: 1 }],
      ['shielder', SP.shielder.blocked, { shieldFlash: 1 }],
    ];
    const count = {};
    tells.forEach(([role, expr, extra]) => {
      const k = (count[role] = (count[role] ?? -1) + 1);
      const x = ((names.length + 1) / 2 + k) * G.col;
      const s = standingCreature(role, `${role}-tell-${k}`, rules[role].radius, skins, creatures, x, G.z - roles.indexOf(role) * G.row, expr, undefined, null, extra, clayOpts);
      scene.add(s.c.space);
      standing.push(s);
    });
    const Sv = looks.spit;
    const sz = G.z - roles.indexOf('spitter') * G.row;
    const bx = ((names.length + 1) / 2 + 2) * G.col;
    const blob = new THREE.Mesh(new THREE.SphereGeometry(Sv.blob.radius, Sv.blob.segments, Sv.blob.segments), mats.spit);
    blob.position.set(bx, Sv.blob.radius * 3, sz);
    const spot = new THREE.Mesh(new THREE.RingGeometry(rules.spitter.hitR - Sv.ring.width, rules.spitter.hitR, Sv.ring.segments).rotateX(-Math.PI / 2), mats.spitRing);
    spot.position.set(bx, Sv.ring.lift, sz);
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(rules.spitter.puddle.r, Sv.puddle.segments).rotateX(-Math.PI / 2), mats.puddle);
    puddle.position.set(bx + G.col * 1.5, Sv.puddle.lift, sz);
    scene.add(blob, spot, puddle);
    // (WO22) The bomb (the player in Downward) in its key states, beside the grid's first row: resting, charging
    // a jump (squinting, the spark flared), carrying a big load (swollen, the fuse burnt short, a big spark), and
    // ready to break through (the cracks open).
    const Bm = looks.down.bomb;
    const big = AB.wo22.load;
    const loadSpark = Math.min(Bm.spark.max, Bm.spark.base + Bm.spark.perSphere * big);
    const loaded = { swell: Math.min(Bm.swellMax, Bm.swell * big), burn: Math.max(Bm.minLength, 1 - Bm.burn * big), spark: loadSpark };
    const bombs = [
      ['rest', { spark: Bm.spark.base }],
      ['windup', { spark: Bm.spark.base * Bm.chargeFlare }],
      ['carry', loaded],
      ['carry', { ...loaded, open: 1, glow: Bm.cracks.glow }],
    ];
    bombs.forEach(([expr, state], k) => {
      const x = ((names.length + 1) / 2 + k) * G.col;
      const s = standingCreature('bomb', `bomb-${k}`, looks.playerRadius, skins, creatures, x, G.z, expr, undefined, { cracks: Bm.cracks.count, ...state }, null, clayOpts);
      scene.add(s.c.space);
      standing.push(s);
    });
    // (WO30) The player dressed in the generated model, standing in its rest expression, once the model has loaded:
    // beside the player row, just behind the bomb's first column (the row's left end is behind the giant's heads, its
    // right end behind the glove's arms).
    if (looks.playerModel.on) {
      loadModel(playerModelUrl(looks)).then((g) => {
        const x = ((names.length + 1) / 2) * G.col;
        const s = standingCreature('player', 'player-model', looks.playerRadius, skins, creatures, x, G.z - G.row, names[0], undefined, null, null, clayOpts);
        const m = dressCreature(s.c, g, looks.playerModel);
        scene.add(s.c.space);
        standing.push({ ...s, update: (dt, ...rest) => { s.update(dt, ...rest); m.update(dt); } });
      }, (err) => console.warn(`player model not loaded: ${err?.message ?? err}`));
    }
    // (WO27) The clay look's pieces, in rows left of the creature grid: each finish on a swatch ball; the mouth set
    // on the player; a dented player; a splat (squashed, its parts tucked, on its floor splat) and one reforming; a
    // bumper smearing; then a puff, a star, crumbs, worms, a floor splat and a patch of the stone wall (the craft
    // pieces are placed once the camera exists, below).
    if (clayLook) {
      const A = AB.wo27;
      const CL = looks.clay;
      const crng = makeRng('artboard-clay');
      let k27 = 0;
      // The next spot: [x, z], perRow to a row.
      const next = () => {
        const k = k27++;
        return [A.x + (k % A.perRow) * A.gap, A.z + Math.floor(k / A.perRow) * A.rowGap];
      };
      const bodyOf = (role) => new THREE.Color().setHSL(creatures.recipes[role].body.hue / 360, CL.colors.body[1], CL.colors.body[2]);
      const ball = new THREE.SphereGeometry(A.swatchR, A.segments[0], A.segments[1]);
      Object.keys(CL.finishes).forEach((name, k) => {
        const m = new THREE.Mesh(ball, clayKit.clayMat(bodyOf('player'), { seed: k * 3, ...CL.finishes[name] }));
        const [x, z] = next();
        m.position.set(x, A.swatchR, z);
        scene.add(m);
      });
      const put = (role, key, o = null, set = null) => {
        const [x, z] = next();
        const half = role === 'player' ? looks.playerRadius : rules[role].radius;
        const s = standingCreature(role, `clay-${key}`, half, skins, creatures, x, z, names[0], undefined, null, null, clayOpts);
        set?.(s.c);
        scene.add(s.c.space);
        standing.push({ ...s, o, x, z });
        return s;
      };
      for (const shape of A.mouths) put(A.mouthsOn, `mouth-${shape}`, { mouth: shape });
      put('player', 'dent', null, (c) => { addDent(c, 'hit', crng); addDent(c, 'hit', crng); addDent(c, 'stomp', crng); c.keepDents = true; });
      const splatAt = standing.length;
      put('bumper', 'splat', null, (c) => { c.splat = 1; });
      put('bumper', 'reform', null, (c) => { c.splat = A.reformAt; });
      put('bumper', 'smear', null, (c) => { c.smearT = Infinity; });
      clayPieces = (camera) => {
        const sp = standing[splatAt];
        craft.floorSplat(sp.x, sp.z, bodyOf('bumper').multiplyScalar(CL.splat.colorMul));
        const pp = next();
        const sp2 = next();
        const cr = next();
        const wm = next();
        craft.crumbs(cr[0], cr[1], CL.fx.throwFrom, bodyOf('grabber'), CL.fx.crumbs.hit);
        craft.worms(wm[0], wm[1], CL.fx.worms.dunk);
        craft.freeze(camera, A.settle);
        const fs = next();
        craft.floorSplat(fs[0], fs[1], bodyOf('hugger').multiplyScalar(CL.splat.colorMul));
        craft.puff(pp[0], pp[1], 0);
        craft.star(sp2[0], sp2[1], A.starAt);
        craft.freeze(camera, 0);
        const wall = new THREE.Mesh(new THREE.PlaneGeometry(A.wall[0], A.wall[1]), clayKit.stoneMat(true));
        const [wx, wz] = next();
        wall.position.set(wx, A.wall[1] / 2, wz);
        scene.add(wall);
      };
    }
    // The creature skins as swatches: smooth gummy, see-through gummy, and fur.
    const W = AB.skinSwatches;
    const sphere = new THREE.SphereGeometry(W.radius, W.segments[0], W.segments[1]);
    const hue = new THREE.Color().setHSL(creatures.recipes.player.body.hue / 360, creatures.color.body.s, creatures.color.body.l);
    const glassHue = new THREE.Color().setHSL(creatures.recipes.grabber.body.hue / 360, creatures.color.body.s, creatures.color.body.l);
    const furHue = new THREE.Color().setHSL(creatures.recipes.hugger.body.hue / 360, creatures.color.body.s, creatures.color.body.l);
    const swatch = (mat, k) => {
      const m = new THREE.Mesh(sphere, mat);
      m.position.set(W.x + k * W.gap, W.radius, W.z);
      scene.add(m);
      return m;
    };
    swatch(skins.gummy(hue, 0, { H: 1, nuc: W.radius }), 0);
    swatch(skins.gummy(glassHue, 0, { H: 1, glass: creatures.skin.body.glass }), 1);
    const furU = { len: { value: creatures.fur.len * W.radius }, lag: { value: new THREE.Vector3() }, faceY: { value: 0 }, dens: { value: creatures.fur.density / W.radius } };
    const n = creatures.furShells;
    for (let i = 0; i <= n; i++) swatch(i ? skins.fur(furHue, 0, i / n, furU) : skins.gummy(furHue, 0, { H: 1 }), 2);
    // (WO22) The metal look (the bomb's copper cap).
    const C = creatures.color;
    swatch(skins.metal(new THREE.Color().setHSL(creatures.recipes.bomb.body.accent / 360, C.capMetal.s, C.capMetal.l), creatures.skin.metal), 3);
  }
  const gap = 1.6;
  const row = (items, z, each) => items.forEach((item, i) => each(item, (i - (items.length - 1) / 2) * gap, z));

  scene.add(buildCourt(looks, mats, layout));
  const wall = buildWall(looks, mats);
  setWall(wall, looks, 30);
  scene.add(wall);

  // Back row: one swatch sphere per material.
  row(Object.keys(mats), -7, (name, x, z) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.4, 24, 12), mats[name]);
    m.position.set(x, 0.4, z);
    m.castShadow = true;
    scene.add(m);
  });

  // Defenders: bumper (stalk, wind-up flash, charge), grabber, grabber carrying, hugger, hugger clinging, dizzy.
  const c = looks.colors;
  const defs = [
    ['bumper', (g) => g], ['bumper', (g) => tint(g, c.white, c.dangerGlow)], ['bumper', (g) => tint(g, c.danger, c.dangerGlow)],
    ['grabber', (g) => g], ['grabber', (g) => carry(g, rules.grabber.radius)],
    ['hugger', (g) => g], ['hugger', (g) => tint(g, c.huggerClinging)],
    ['bumper', (g) => dizzy(g, rules.bumper.radius)],
    ['pal', (g) => tint(g, c.pal)], // (WO9) grey-box Pal
    ['leaper', (g) => g], ['leaper', (g) => tint(g, c.leaper, c.dangerGlow)], // (WO12) Leaper, and coiled
    // (WO24) Grey-box spitter (and winding up), splitter, splitling, shielder, mite.
    ['spitter', (g) => g], ['spitter', (g) => tint(g, c.spitter, c.dangerGlow)],
    ['splitter', (g) => g], ['splitling', (g) => g], ['shielder', (g) => g], ['mite', (g) => g],
  ];
  function tint(g, color, glow) {
    const body = g.getObjectByName('body');
    body.material.color.setHex(color);
    if (glow !== undefined) body.material.emissive.setHex(glow);
    return g;
  }
  function carry(g, r) {
    const b = buildBlock(looks, mats);
    b.material = mats.loot;
    b.position.y = r + rules.grabber.carryLift;
    g.add(b);
    return g;
  }
  function dizzy(g, r) {
    g.children.forEach((k) => k.rotation.set(0.6, 0, 0.5));
    const s = buildStars(looks, mats);
    s.position.y = r + looks.stars.above;
    g.add(s);
    return g;
  }
  row(defs, 3.2, ([type, dress], x, z) => {
    const r = rules[type].radius;
    const g = dress(buildDefender(type, r, looks, mats));
    g.position.set(x, r, z);
    scene.add(g);
  });

  // Player poses: rest, stretched, squashed, flattened mid-tackle (leaning), in the air; then loot and props.
  const sq = looks.squash;
  const poses = [[sq.rest, 0, 0], [sq.max, 0, 0], [sq.min, 0, 0], [sq.tackleRest, looks.tackleLean, 0], [sq.rest, 0, 1.4]];
  row(poses, 5.6, ([s, lean, y], x, z) => {
    const p = buildPlayer(looks, mats);
    setSquash(p, s);
    setLean(p, lean);
    p.position.set(x - 3, y, z);
    scene.add(p);
  });
  const dim = buildBlock(looks, mats);
  dim.position.set(3, looks.lootSize / 2, 5.6);
  const bright = buildBlock(looks, mats);
  bright.material = mats.loot;
  bright.position.set(3.8, looks.lootSize / 2, 5.6);
  // (WO9) A decoy block.
  const decoy = buildBlock(looks, mats);
  decoy.material = mats.decoy;
  decoy.position.set(4.6, looks.lootSize / 2, 5.6);
  scene.add(dim, bright, decoy);
  const ball = buildProp({ kind: 'ball', r: rules.bigBall.radius }, looks, mats);
  ball.position.set(-9, rules.bigBall.radius, 1);
  const crate = buildProp({ kind: 'crate', half: [rules.crate.half, rules.crate.half, rules.crate.half] }, looks, mats);
  crate.position.set(-9, rules.crate.half, 5.2);
  const ramp = buildProp({ kind: 'ramp', half: rules.ramp.half }, looks, mats);
  ramp.position.set(9, rules.ramp.height, 1.5);
  ramp.rotation.z = rules.ramp.tilt;
  scene.add(ball, crate, ramp);
  // Court builds bought at home (WO8): the trampoline and a short run of the wall.
  const T = rules.builds.trampoline;
  const tramp = buildProp({ kind: 'trampoline', r: T.radius, height: T.height }, looks, mats);
  tramp.position.set(-11.5, T.height / 2, 3.2);
  scene.add(tramp);
  const Wb = rules.builds.wall;
  for (let k = 0; k < 3; k++) {
    const half = [Wb.thickness / 2, 0.6, Wb.height / 2];
    const piece = buildProp({ kind: 'wallPiece', half }, looks, mats);
    piece.position.set(11.2 + k * 0.2, Wb.height / 2, 4.6 - k * 1.15);
    piece.rotation.y = k * 0.15;
    scene.add(piece);
  }
  // (WO9) The second hole (smaller, its own hoop), and the moving hole's path round the centre.
  const S2 = rules.builds.secondHole;
  const hole2 = buildHole(looks, mats, S2.radius, rules.hoopHeight, 'secondHole');
  hole2.position.set(7.2, 0, 4.6);
  scene.add(hole2);
  scene.add(buildHoleTrack(looks, mats, rules.twists.movingHole.radius));
  // (WO19) The pitch's markings: the start line and a faint formation line.
  const PLines = AB.pitchLines;
  [false, true].forEach((faint, k) => {
    const line = buildPitchLine(looks, mats, PLines.length, faint);
    line.position.x = PLines.x + k * PLines.gap;
    line.position.z = PLines.z;
    scene.add(line);
  });

  // (WO20) Three touches: a defender's touch ring, then the out and medal-load bursts, frozen.
  const T20 = AB.wo20;
  const touchMat = mats.impactRing.clone();
  touchMat.opacity = looks.sudden.touchRing.opacity;
  const touch = buildRing(looks, { to: T20.ringR + rules.touchReach, width: looks.sudden.touchRing.width }, touchMat);
  touch.position.set(T20.x, touch.position.y, T20.z);
  scene.add(touch);
  [looks.bursts.out, looks.bursts.medalLoad].forEach((spec, k) => {
    const g = new THREE.BoxGeometry(looks.particles.size, looks.particles.size, looks.particles.size);
    for (let i = 0; i < spec.count; i++) {
      const m = new THREE.Mesh(g, mats[spec.mat]);
      const a = (i / spec.count) * Math.PI * 2;
      const r = 0.3 + (i % 3) * 0.2;
      m.position.set(T20.x + (k + 1) * T20.gap + Math.cos(a) * r, spec.at * 0.5 + (i % 3) * 0.12, T20.z + Math.sin(a) * r);
      m.rotation.set(a, a * 2, 0);
      scene.add(m);
    }
  });

  // Rings at half expansion, and a frozen burst of particles.
  const ringSpecs = [looks.rings.land, looks.rings.trampoline, looks.rings.slamLand, looks.rings.bank];
  let rx = -10;
  for (const spec of ringSpecs) {
    const mat = mats.impactRing.clone();
    mat.opacity = spec.opacity / 2;
    const ring = buildRing(looks, spec, mat);
    const half = (spec.from + spec.to) / 2;
    ring.scale.setScalar(half / spec.to);
    ring.position.set(rx + half, ring.position.y, 8.2);
    scene.add(ring);
    rx += half * 2 + 0.8;
  }
  const P = looks.particles;
  const partGeo = new THREE.BoxGeometry(P.size, P.size, P.size);
  ['rim', 'loot', 'white', 'danger', 'decoy'].forEach((name, k) => {
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(partGeo, mats[name]);
      const a = (i / 8) * Math.PI * 2;
      m.position.set(9 + k * 1.3 + Math.cos(a) * 0.5, 0.4 + (i % 3) * 0.25, 7.5 + Math.sin(a) * 0.5);
      m.rotation.set(a, a * 2, 0);
      scene.add(m);
    }
  });
  // (WO10) The momentum plant's burst: a fan of skid dust thrown back (here toward -x) from a skid at +x.
  const plant = looks.bursts.plant;
  for (let i = 0; i < plant.count; i++) {
    const m = new THREE.Mesh(partGeo, mats[plant.mat]);
    const a = Math.PI + (i / (plant.count - 1) - 0.5) * plant.spread;
    const r = 0.3 + (i % 2) * 0.3;
    m.position.set(7.6 + Math.cos(a) * r, plant.at + (i % 3) * 0.12, 7.5 + Math.sin(a) * r);
    m.rotation.set(a, a * 2, 0);
    scene.add(m);
  }

  // (WO12) The air dash's puff (thrown back, here toward -x), a leap and a swat, as frozen bursts; (WO13) the
  // dash wind-up's dust; (WO17) the bounce off a head while carrying.
  [[looks.bursts.airDash, 5.2, true], [looks.bursts.leap, 3.8, false], [looks.bursts.swat, 2.2, false], [looks.bursts.dashCharge, 0.8, false],
    [looks.bursts.bounce, looks.artboard.bounceX, false]].forEach(([spec, bx, fan]) => {
    for (let i = 0; i < spec.count; i++) {
      const m = new THREE.Mesh(partGeo, mats[spec.mat]);
      const a = fan ? Math.PI + (i / (spec.count - 1) - 0.5) * spec.spread : (i / spec.count) * Math.PI * 2;
      const r = 0.3 + (i % 2) * 0.3;
      m.position.set(bx + Math.cos(a) * r, spec.at + 0.15 + (i % 3) * 0.12, 7.5 + Math.sin(a) * r);
      m.rotation.set(a, a * 2, 0);
      scene.add(m);
    }
  });
  // (WO12) The stamina ring: full, low (red: not enough for a jump), empty (flashing red after a winded denial).
  const F = feel.stamina;
  [[1, false], [(F.jump * 0.6) / F.max, true], [1, true]].forEach(([frac, red], k) => {
    const ring = buildStaminaRing(looks, mats);
    setStaminaRing(ring, looks, frac, red);
    ring.position.set(-14 + k * 1.8, looks.stamina.lift, 6.4);
    scene.add(ring);
  });

  // (WO16) Glass loot (amber core, the violet decoy), the pick's orbs (violet mutation, red-pink heal), and every
  // pickup over its soft ring, each with an effect ring of its colour.
  const R16 = AB.wo16;
  const glassRow = [
    buildGlassSphere(looks, mats, rules.lootRadius, mats.lootCore),
    buildGlassSphere(looks, mats, rules.lootRadius, mats.decoyCore),
    buildGlassSphere(looks, mats, rules.pick.radius, mats.mutationCore),
    buildGlassSphere(looks, mats, rules.pick.radius, mats.healCore),
  ];
  glassRow.forEach((m, k) => {
    m.position.set(R16.x + k * R16.gap, k < 2 ? rules.lootRadius : rules.pick.height, R16.z);
    scene.add(m);
  });
  const PL = looks.pickupLook;
  Object.keys(looks.colors.pickup).forEach((kind, k) => {
    const x = R16.x + (glassRow.length + k) * R16.gap;
    const shape = buildPickup(kind, looks, mats, rules.pickups.radius);
    shape.position.set(x, rules.pickups.float, R16.z);
    shape.rotation.y = 0.5;
    const ringMat = mats.pickupRing.clone();
    ringMat.color.setHex(looks.colors.pickup[kind]);
    ringMat.opacity = PL.ring.opacity;
    const ring = buildFlatRing(PL.ring, ringMat, looks.rings.segments);
    ring.position.set(x, PL.ring.lift, R16.z);
    const effMat = ringMat.clone();
    effMat.opacity = PL.effectRing.opacity;
    const eff = buildFlatRing({ radius: PL.effectRing.first, width: PL.effectRing.width }, effMat, PL.effectRing.segments);
    eff.scale.setScalar(0.6);
    eff.position.set(x, PL.effectRing.lift, R16.z + R16.ringsDz);
    scene.add(shape, ring, eff);
  });
  // (WO16) Freeze's icy shell, over a grey-box bumper.
  const iced = buildDefender('bumper', rules.bumper.radius, looks, mats);
  iced.position.set(R16.x + (glassRow.length + Object.keys(looks.colors.pickup).length) * R16.gap, rules.bumper.radius, R16.z);
  const iceShell = new THREE.Mesh(new THREE.SphereGeometry(rules.bumper.radius * PL.iceShell.scale, PL.iceShell.segments, PL.iceShell.segments), mats.ice);
  iced.add(iceShell);
  scene.add(iced);
  // (WO16) The pick's bursts and a shatter, frozen: the heal's red-pink, a mutation's violet, glass bits.
  ['heal', 'mutation', 'glass'].forEach((name, k) => {
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(partGeo, mats[name]);
      const a = (i / 8) * Math.PI * 2;
      m.position.set(R16.x + k * R16.gap + Math.cos(a) * 0.5, 0.4 + (i % 3) * 0.25, R16.z + R16.burstsDz + Math.sin(a) * 0.5);
      scene.add(m);
    }
  });

  // (WO21) Downward: two patches of floor tiles, each with an eye (its glow, then the ready amber); and the charged
  // jump's ring round the feet, just begun, half full and full.
  const A21 = AB.wo21;
  const D = rules.down;
  const tileGeo = new THREE.BoxGeometry(D.tile - looks.down.tileSeam, feel.floorThickness, D.tile - looks.down.tileSeam);
  [looks.down.eye.glow, looks.down.eye.ready].forEach((color, k) => {
    const ox = A21.x + k * A21.eyeGap;
    const [cols, rows] = A21.tiles;
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const tile = new THREE.Mesh(tileGeo, mats.court);
        tile.position.set(ox + (i - (cols - 1) / 2) * D.tile * 0.5, -feel.floorThickness / 2 + 0.01, A21.z + (j - (rows - 1) / 2) * D.tile * 0.5);
        tile.scale.set(0.5, 1, 0.5);
        tile.receiveShadow = true;
        scene.add(tile);
      }
    }
    const eye = buildEye(looks, mats, D.eye.r * 0.6, k + 1);
    eye.userData.mat.color.setHex(color);
    eye.position.set(ox, 0.02, A21.z);
    scene.add(eye);
  });
  [0.05, 0.5, 1].forEach((charge, k) => {
    const ring = buildChargeRing(looks, mats);
    setChargeRing(ring, looks, charge);
    ring.position.set(A21.ringX + k * A21.ringGap, looks.charge.lift, A21.z);
    scene.add(ring);
  });
  // (WO25) The shot's aim arc: off target (amber) and on target (white).
  const A25 = AB.wo25;
  [false, true].forEach((on, k) => {
    const arc = buildAimArc(looks, mats);
    const z = A25.z + k * A25.gap;
    setAimArc(arc, looks, A25.x, z, A25.startZ, A25.x + A25.len, z, A25.apex, on);
    scene.add(arc.group);
  });
  // (WO25) The release's dust, frozen, thrown back (toward -x) from the arc's start.
  const SR = looks.bursts.shootRelease;
  for (let i = 0; i < SR.count; i++) {
    const m = new THREE.Mesh(partGeo, mats[SR.mat]);
    const a = Math.PI + (i / (SR.count - 1) - 0.5) * SR.spread;
    const r = 0.3 + (i % 2) * 0.3;
    m.position.set(A25.x + Math.cos(a) * r, SR.at + 0.15 + (i % 3) * 0.12, A25.z + Math.sin(a) * r);
    m.rotation.set(a, a * 2, 0);
    scene.add(m);
  }

  // (WO14) The giant, shrunk to fit: his eyes calm, delighted, furious and bored; the glove open and as a fist.
  const giants = [];
  if (giantLooks) {
    const GA = giantLooks.artboard;
    const gm = createGiantMaterials(giantLooks);
    GA.moods.forEach(([, temper, bored], k) => {
      const h = createGiantHead(giantLooks, gm, giantLooks.eyes.textureSeeds.looks + k);
      h.head.scale.setScalar(GA.scale);
      h.head.position.set(GA.at[0] + (k % 2) * GA.gap[0], GA.at[1], GA.at[2] + Math.floor(k / 2) * GA.gap[1]);
      scene.add(h.head);
      giants.push({ h, temper, bored });
    });
    const GL = GA.glove;
    const L = giantLooks.glove;
    GL.at.forEach((at, k) => {
      const holder = new THREE.Group();
      const s = GL.scale / L.scale;
      holder.scale.setScalar(s);
      scene.add(holder);
      const g = buildGlove(giantLooks, gm);
      holder.add(g.root);
      const hand = new THREE.Vector3(...at).divideScalar(s);
      const shoulder = hand.clone().add(new THREE.Vector3(...GL.shoulderFrom));
      g.pose(hand, shoulder, GL.curl[k], GL.open[k], L.restPitch, 1);
      gloves.push(g);
    });
  }

  // Every floating word, in its style, as a list down the left.
  if (wordsLayer) {
    const list = document.createElement('div');
    list.style.cssText = 'position:absolute;left:12px;top:12px;display:grid;gap:2px;text-shadow:0 1px 3px #000;font-weight:700';
    for (const id of stringIds().filter((s) => s.startsWith('word.'))) {
      const el = document.createElement('div');
      el.textContent = t(id, { n: 3 });
      el.style.color = id === 'word.points' ? looks.words.points.color : looks.words.plain.color;
      list.appendChild(el);
    }
    wordsLayer.appendChild(list);
  }

  const camera = new THREE.PerspectiveCamera(looks.camFov, 1, looks.camNear, looks.camFar);
  // (WO14) The board keeps its own tilt (55°), whatever the game's camera does (WO14 lowered it for the giant;
  // WO15 put it back, and #giant lowers it again).
  const tilt = THREE.MathUtils.degToRad(AB.camTiltDeg);
  const dist = art ? AB.creatureCamDistance : AB.camDistance;
  const at = art ? AB.creatureLookAt : AB.lookAt;
  camera.position.set(0, Math.sin(tilt) * dist, Math.cos(tilt) * dist + at);
  camera.lookAt(0, 0, at);
  camera.updateMatrixWorld();
  clayPieces?.(camera);

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }
  resize();
  globalThis.addEventListener?.('resize', resize);

  let last = performance.now();
  let time = 0;
  const keyDir = new THREE.Vector3();
  return {
    draw() {
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, AB.maxFrame);
      last = now;
      time += dt;
      if (art) {
        camera.updateMatrixWorld();
        keyDir.copy(lights.userData.key.position).transformDirection(camera.matrixWorldInverse);
        skins.shared.uKeyV.value.copy(keyDir);
        skins.shared.uTime.value = time;
        for (const s of standing) {
          // (WO27) The dented player keeps its dents on the board.
          if (s.c.keepDents) for (const d of s.c.dents) if (d) d.age = 0;
          s.update(dt, time, camera, s.o ?? undefined);
        }
        clayKit?.sync();
        lab.update(dt, camera);
      }
      for (const { h, temper, bored } of giants) {
        h.pose(h.acting.update(dt, { temper, bored, scheming: false, act: null, scale: { drop: 1, slam: 1 } }), camera.position);
      }
      for (const g of gloves) g.view(camera, giantKey);
      renderer.render(scene, camera);
    },
  };
}

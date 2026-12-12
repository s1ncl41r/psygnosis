// Visible responses to sim events (pillar 5): squash and stretch, expanding rings, particles, camera shake,
// floating words, and the hoop flash. Reads events and sim state; never changes the sim.
// Random looks use their own seeded stream, never the sim's.
import * as THREE from 'three';
import { makeRng } from '../rng.js';
import { t } from '../i18n/index.js';
import { buildRing, setSquash } from './shapes.js';

// Which events say a word, and in which style. word: an i18n id, or a function of the event.
const WORDS = {
  dizzy: (e) => (e.word ? ['word.' + e.word, 'plain'] : null),
  steal: () => ['word.stolen', 'danger'],
  gone: () => ['word.gone', 'plain'],
  hug: () => ['word.hug', 'plain'],
  tag: () => ['word.hey', 'plain'],
  windup: () => ['word.alert', 'alert'],
  hit: (e) => (e.lost ? ['word.lost', 'danger', { n: e.lost }] : ['word.ouch', 'danger']),
  streakLost: () => ['word.streakLost', 'plain'],
  drop: (e) => (e.reason === 'hug' ? ['word.dropOne', 'plain'] : null),
  // The loop (WO8).
  buzzer: () => ['word.buzzer', 'dunk'],
  lost: () => ['word.lostOne', 'danger'],
  roundStart: (e) => ['word.round', 'streak', { n: e.round }],
  trampoline: () => ['word.trampoline', 'plain'],
  doubleJump: () => ['word.doubleJump', 'plain'],
  // (WO9) A decoy's word comes with the grabber's dizzy event ('word.decoy').
  palSave: () => ['word.pal', 'streak'],
  palDown: () => ['word.palDown', 'danger'],
  // (WO12)
  swat: () => ['word.swat', 'danger'],
  // (WO14) The giant.
  giantGift: () => ['word.giantGift', 'plain'],
  giantSlam: () => ['word.giantSlam', 'danger'],
  // (WO16) The target loop and pickups.
  targetReached: () => ['word.target', 'target'],
  pickupTaken: (e) => ['word.pickup.' + e.kind, 'pickup'],
  // (WO19) The pitch: a carrying player gets past a line. (A trip's value shows over the goal as its bank's
  // value word.)
  lineBeaten: () => ['word.lineBeaten', 'plain'],
  // (WO20) Three touches: out.
  out: () => ['word.out', 'danger'],
  // (WO21) Downward: through the floor, and a creature off the edge.
  breakthrough: () => ['word.breakthrough', 'dunk'],
  knockout: () => ['word.knockout', 'danger'],
  floorReached: (e) => ['word.floor', 'streak', { n: e.floor }],
  // (WO24) The arena's creatures.
  newCreature: (e) => ['word.newCreature', 'streak', { name: t('creature.' + e.kind) }],
  blocked: () => ['word.blocked', 'plain'],
  split: () => ['word.split', 'plain'],
  // (WO25) Shoot: a press with nothing carried, and a shot landing short or long. (A shot caught by the hoop says
  // "Shot!" with its dunk, below.)
  denied: (e) => (e.action === 'shoot' && e.why === 'empty' ? ['word.shootEmpty', 'plain'] : null),
  shotMiss: (e) => [e.side === 'long' ? 'word.missLong' : 'word.missShort', 'plain'],
};

// (WO27) The clay look's craft effects replace the particle looks: which events make which (the rest puff).
const CRAFTED = new Set([
  'jump', 'land', 'plant', 'airDash', 'dashCharge', 'slamLand', 'leap', 'chargeJump', 'shootRelease',
  'hit', 'tackleHit', 'bonk', 'stomp', 'swat', 'blocked', 'bowled', 'bank', 'dunk', 'dizzy', 'out',
]);

// craft (WO27): the clay look's craft effects (createClayFx), or null in the gummy look. colorOf(id): a creature's
// body colour ('player' or a defender id), for crumbs and splats.
export function createEffects(scene, mats, looks, wordsLayer, craft = null, colorOf = () => null) {
  const sq = looks.squash;
  let quiet = false; // (WO27) this event has its own craft effect: its particle burst says nothing
  const rng = makeRng('looks');
  let s = sq.rest;
  let sv = 0;
  let shake = 0;
  let hoopFlash = 0;
  // The hole of the last bank (a style word follows its bank, sometimes a few steps later).
  let lastHole = [0, 0];
  const rings = [];
  const parts = [];
  const words = [];
  const partGeo = new THREE.BoxGeometry(looks.particles.size, looks.particles.size, looks.particles.size);
  const v3 = new THREE.Vector3();
  // (WO20) The out's red flash over the whole screen (on the words layer), fading over looks.sudden.outFlash.time.
  let flashT = 0;
  // (WO26) The launch speed of the shot in flight (its streak's length).
  let shotStreak = 0;
  const flashEl = wordsLayer ? document.createElement('div') : null;
  if (flashEl) {
    Object.assign(flashEl.style, {
      position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', transform: 'none',
      background: looks.sudden.outFlash.color, opacity: '0', pointerEvents: 'none',
    });
    flashEl.dataset.flash = 'out';
    wordsLayer.appendChild(flashEl);
  }

  function ring(spec, x, y) {
    const mat = mats.impactRing.clone();
    const m = buildRing(looks, spec, mat);
    m.position.x = x;
    m.position.z = y;
    scene.add(m);
    rings.push({ m, mat, spec, age: 0 });
  }

  // x, y, z in sim axes.
  // dir: optional sim-axes angle (radians) to throw toward, within spec.spread; otherwise all round.
  function burst(spec, x, y, z, n = 0, speed = 0, dir = null) {
    const P = looks.particles;
    if (speed < (spec.minSpeed ?? 0)) return;
    // (WO27) Clay: any other burst is one cotton puff.
    if (craft) {
      if (!quiet) craft.puff(x, y, z, dir);
      return;
    }
    let count = spec.count + (spec.perBlock ?? 0) * n + (spec.perSpeed ?? 0) * speed;
    count = Math.floor(Math.min(spec.maxCount ?? Infinity, count));
    const sp = spec.speed + (spec.speedPerSpeed ?? 0) * speed;
    for (let i = 0; i < count && parts.length < P.max; i++) {
      const a = dir === null ? rng.range(0, Math.PI * 2) : dir + rng.range(-spec.spread / 2, spec.spread / 2);
      const v = rng.range(sp * 0.3, sp);
      spawnPart(mats[spec.mat], x, z + spec.at, y, Math.cos(a) * v, rng.range(P.up[0], P.up[1]), Math.sin(a) * v, rng.range(P.life[0], P.life[1]));
    }
  }

  // Three.js axes here.
  function spawnPart(mat, x, y, z, vx, vy, vz, ttl) {
    const m = new THREE.Mesh(partGeo, mat);
    m.position.set(x, y, z);
    scene.add(m);
    parts.push({ m, vx, vy, vz, ttl });
  }

  // x, y, z in sim axes; style: a key of looks.words. size: optional px, instead of the style's.
  function say(id, style, x, y, z, vars, size) {
    if (!wordsLayer) return;
    const w = looks.words[style];
    const el = document.createElement('span');
    el.textContent = t(id, vars);
    el.style.color = w.color;
    el.style.fontSize = (size ?? w.size) + 'px';
    wordsLayer.appendChild(el);
    words.push({ el, x, y, z: w.at ?? z + (w.up ?? 0), ttl: w.ttl, life: w.ttl });
  }

  // (WO28) Clay motion (the clay look with looks.clay.springs off): the player's WO2 spring isn't used. A squash kick
  // goes to the creature as a kick (always a squash, so the stomp's bounce presses it down too); a stretch kick does
  // nothing (the jump reads from the body leaving the ground). Otherwise the kick moves the spring, as before.
  let clayKick = 0;
  const clayMotion = () => !!craft && !looks.clay.springs;
  function kick(v, squashes) {
    if (!clayMotion()) sv += v;
    else if (squashes) clayKick -= Math.abs(v);
  }

  function addShake(a) {
    shake = Math.min(looks.shake.max, Math.max(shake, a));
  }

  // (WO27) An event's craft effect in the clay look: puffs (a ring of them on a slam landing), a star beside an
  // impact, crumbs in the hit thing's colour, worm confetti on a bank or dunk, a floor splat on a wave's daze or an out.
  function craftEvent(e, W) {
    const X = looks.clay.fx;
    const S = looks.clay.splat;
    const dark = (id) => colorOf(id)?.clone().multiplyScalar(S.colorMul) ?? new THREE.Color(looks.colors.dark);
    const n = X.puffs[e.type] ?? 0;
    const dir = e.dirX != null ? Math.atan2(-e.dirY, -e.dirX) : null;
    if (e.type === 'slamLand') craft.puffRing(e.x, e.y, n);
    else if (e.type !== 'land' || e.speed >= (looks.bursts.land.minSpeed ?? 0)) {
      for (let i = 0; i < n; i++) craft.puff(e.x, e.y, e.type === 'airDash' ? e.z : 0, dir);
    }
    const z = e.z ?? W.player.radius;
    if (X.stars.includes(e.type)) craft.star(e.x, e.y, z);
    if (e.type === 'hit') craft.crumbs(e.x, e.y, W.player.radius, colorOf('player') ?? looks.colors.white, X.crumbs.hit);
    if (e.type === 'stomp') craft.crumbs(e.x, e.y, z, colorOf(e.id) ?? looks.colors.white, X.crumbs.stomp);
    if (e.type === 'bank') craft.worms(e.hx ?? 0, e.hy ?? 0, X.worms.bank);
    if (e.type === 'dunk') craft.worms(e.hx ?? 0, e.hy ?? 0, Math.min(X.worms.max, X.worms.dunk + X.worms.perSphere * (e.n ?? 0)));
    const splat = (id, x, y) => {
      craft.floorSplat(x, y, dark(id));
      craft.crumbs(x, y, 0, colorOf(id) ?? looks.colors.white, X.crumbs.splat);
    };
    if (e.type === 'dizzy' && e.wave) splat(e.id, e.x, e.y);
    if (e.type === 'out') splat('player', e.x, e.y);
    if (e.type === 'runOver') splat('player', W.player.x, W.player.y);
  }

  return {
    // events: drained sim events. W: the sim world (read only).
    onEvents(events, W) {
      const B = looks.bursts;
      const R = looks.rings;
      const S = looks.shake;
      for (const e of events) {
        const word = WORDS[e.type]?.(e);
        if (word) say(word[0], word[1], e.x ?? 0, e.y ?? 0, e.z ?? 0, word[2]);
        quiet = !!craft && CRAFTED.has(e.type);
        if (craft && (quiet || e.type === 'runOver')) craftEvent(e, W);
        switch (e.type) {
          case 'jump':
            kick(sq.jumpKick, false);
            burst(B.jump, e.x, e.y, 0);
            break;
          case 'tackle':
            kick(sq.tackleKick, true);
            break;
          case 'land':
            kick(-sq.landKickPerSpeed * e.speed, true);
            burst(B.land, e.x, e.y, 0, 0, e.speed);
            if (e.speed >= R.hardLandSpeed) ring(R.land, e.x, e.y);
            if (e.speed > S.hardLandSpeed) addShake(S.hardLand);
            break;
          case 'slamLand':
            kick(-sq.slamLandKickPerSpeed * e.speed, true);
            ring(R.slamLand, e.x, e.y);
            burst(B.slamLand, e.x, e.y, 0);
            addShake(S.slamLand);
            break;
          case 'stomp':
            kick(sq.stompKick, true);
            burst(B.stomp, e.x, e.y, e.z);
            break;
          // (WO17) A bounce off a head while carrying: the stomp's squash, a smaller puff, nothing dazed.
          case 'bounce':
            kick(sq.stompKick, true);
            burst(B.bounce, e.x, e.y, e.z);
            break;
          case 'bank':
          case 'dunk': {
            // At the hole banked in (WO9: it can move, and there can be a second one).
            const dunk = e.type === 'dunk';
            const hx = e.hx ?? 0;
            const hy = e.hy ?? 0;
            // (WO17) Rift rules: the dunk ring grows to the wave's reach, and the shake by e.grow.
            ring(dunk && e.rift ? { ...R.dunk, to: e.reach } : dunk ? R.dunk : R.bank, hx, hy);
            if (dunk) ring(R.dunkInner, hx, hy);
            burst(dunk ? B.dunk : B.bank, hx, hy, 0, e.n);
            addShake(((dunk ? S.dunk : S.bank) + e.n * S.perBlock) * (e.grow ?? 1));
            // (WO17) Rift rules: the bank's value toward the target, small and plain for a walk-in, big for a dunk.
            // (WO24) The arena's points come with the style event (below), so no value word here.
            if (e.arena) { /* points word from the style event */ } else if (e.rift) say('word.value', dunk ? 'riftDunk' : 'riftWalk', hx, hy, 0, { n: e.value.toFixed(1) });
            else say('word.points', 'points', hx, hy, 0, { n: e.points });
            if (e.big) say('word.bigDunk', 'monster', hx, hy, 0);
            if (e.streak > 1) say('word.streak', 'streak', hx, hy, 0, { n: e.streak });
            lastHole = [hx, hy];
            if (dunk) {
              // (WO25) A shot caught by the hoop says so instead.
              say(e.shot === 'longShot' ? 'word.longShot' : e.shot ? 'word.shot' : 'word.dunk', 'dunk', hx, hy, 0);
              hoopFlash = looks.hoopFlashTime;
            }
            break;
          }
          // (WO25) Shoot: the release's burst at the feet, thrown back from the shot's line; a stretch.
          // (WO26) Both scale with the throw: the stretch with its speed, the dust with the hold.
          case 'shootRelease': {
            kick(sq.shotKickPer * (e.v ?? 0), false);
            const RL = looks.shoot.release;
            const f = e.f ?? 1;
            const k = RL.countBase + RL.countPerF * f;
            const ks = RL.speedBase + RL.speedPerF * f;
            burst({ ...B.shootRelease, count: B.shootRelease.count * k, speed: B.shootRelease.speed * ks }, e.x, e.y, 0, 0, 0, Math.atan2(-e.dirY, -e.dirX));
            shotStreak = e.v ?? 0;
            break;
          }
          // (WO25) The rest of a swarm fleeing: a puff where the mite struck.
          case 'swarmFlees':
            burst(B.pop, e.x, e.y, 0);
            break;
          case 'decoyPop':
            burst(B.decoyPop, e.x, e.y, e.z);
            addShake(S.decoyPop);
            break;
          case 'palSave':
            burst(B.palSave, e.x, e.y, e.z);
            break;
          case 'hit':
            burst(B.hit, e.x, e.y, 0);
            addShake(S.hit);
            break;
          case 'bonk':
            burst(B.bonk, e.x, e.y, 0);
            addShake(S.bonk);
            break;
          case 'oof':
            addShake(S.oof);
            break;
          case 'tackleHit':
            burst(B.tackleHit, e.x, e.y, e.z);
            addShake(S.tackleHit);
            break;
          case 'expire':
            burst(B.expire, e.x, e.y, 0);
            break;
          // The loop (WO8).
          case 'buzzer':
            addShake(S.buzzer);
            break;
          case 'lost':
            // Each block pops where it was drawn on the stack (view.js passes that spot).
            burst(B.lost, e.x, e.y, e.z);
            addShake(S.lost);
            break;
          case 'style':
            // (WO24) The arena: every bank's points at its hole, a walk-in's small and plain.
            if (e.arena && e.value === 0) say('word.points', 'points', e.hx ?? 0, e.hy ?? 0, 0, { n: e.earned });
            else if (e.value > 0) {
              const big = looks.words.style;
              const [hx, hy] = e.arena ? [e.hx ?? 0, e.hy ?? 0] : lastHole;
              say('word.style', 'style', hx, hy, 0, { move: t('style.' + e.move), n: e.earned }, big.size + big.perValue * e.value);
              burst(B.style, hx, hy, 0, e.value);
            }
            break;
          case 'doubleJump':
            kick(sq.jumpKick, false);
            burst(B.doubleJump, e.x, e.y, e.z);
            break;
          case 'trampoline':
            if (e.id === 0) kick(sq.trampolineKick, false);
            ring(R.trampoline, e.x, e.y);
            burst(B.trampoline, e.x, e.y, 0);
            break;
          case 'magnet':
            ring(R.magnet, e.x, e.y);
            break;
          // (WO10) The momentum plant: dust thrown backward from the direction of travel.
          case 'plant':
            burst(B.plant, e.x, e.y, 0, 0, 0, Math.atan2(-e.dirY, -e.dirX));
            break;
          // (WO13) The dash wind-up's dust at the feet.
          case 'dashCharge':
            burst(B.dashCharge, e.x, e.y, 0);
            break;
          // (WO12) The air dash's puff, thrown backward; a Leaper's leap; a swat.
          case 'airDash':
            kick(sq.jumpKick, false);
            burst(B.airDash, e.x, e.y, e.z, 0, 0, Math.atan2(-e.dirY, -e.dirX));
            break;
          case 'leap':
            burst(B.leap, e.x, e.y, 0);
            break;
          case 'swat':
            burst(B.swat, e.x, e.y, e.z);
            addShake(S.swat);
            break;
          // (WO14) The giant: a gift landing, a defender dropped in, his fist.
          case 'giantGift':
            burst(B.giantGift, e.x, e.y, 0);
            break;
          case 'giantDrop':
            burst(B.giantDrop, e.x, e.y, 0);
            break;
          case 'giantSlam':
            ring(R.giantSlam, e.x, e.y);
            burst(B.giantSlam, e.x, e.y, 0);
            addShake(S.giantSlam);
            break;
          // (WO16) A sphere picked up: the player gives a little as it is absorbed.
          case 'pickup':
            kick(-sq.absorbKick, true);
            break;
          // (WO16) The round's target banked: a ring and a shake; then everything left pops.
          case 'targetReached':
            ring(R.bank, e.x, e.y);
            addShake(S.targetReached);
            break;
          case 'vanish':
          // (WO19) A defender popping back in at its home for the pitch's next trip.
          case 'popIn':
            burst(B.vanish, e.x, e.y, e.z);
            break;
          // (WO16) The pick: the taken orb bursts in its core's colour and the player squashes; the others shatter.
          case 'picked':
            burst(e.item === 'heal' ? B.pickedHeal : B.pickedMutation, e.x, e.y, 0);
            kick(-sq.pickedKick, false);
            addShake(S.picked);
            break;
          case 'pickGone':
            burst(B.shatter, e.x, e.y, 0);
            break;
          // (WO16) A pickup taken: a burst in its colour.
          case 'pickupTaken':
            burst({ ...B.pickup, mat: `pickup_${e.kind}` }, e.x, e.y, 0);
            break;
          case 'bowled':
            burst(B.tackleHit, e.x, e.y, e.z);
            addShake(S.tackleHit);
            break;
          // (WO20) Three touches: out (a big red burst, a shake and a red flash over the screen); the carried load
          // reaching a medal's load.
          case 'out':
            burst(B.out, e.x, e.y, e.z ?? 0);
            addShake(S.out);
            flashT = looks.sudden.outFlash.time;
            break;
          case 'medalLoad':
            burst(B.medalLoad, e.x, e.y, 0);
            break;
          // (WO21) The charged jump's launch: a big stretch and dust. Downward: the floor breaking and a bomb (the
          // WO17 dunk wave's ring at its reach, its value word, "MONSTER!" for a big load), the next floor.
          case 'chargeJump':
            kick(sq.chargeJumpKick, false);
            burst(B.chargeJump, e.x, e.y, 0);
            break;
          case 'breakthrough':
          case 'bomb': {
            const through = e.type === 'breakthrough';
            ring({ ...R.dunk, to: e.reach }, e.x, e.y);
            ring(R.dunkInner, e.x, e.y);
            burst(through ? B.breakthrough : B.bomb, e.x, e.y, 0, e.n);
            addShake((through ? S.breakthrough : S.bomb) * (e.grow ?? 1));
            say('word.value', through ? 'riftDunk' : 'riftWalk', e.x, e.y, 0, { n: e.power.toFixed(1) });
            if (e.big) say('word.bigDunk', 'monster', e.x, e.y, 0);
            break;
          }
          case 'knockout':
            burst(B.knockout, e.x, e.y, e.z);
            break;
          case 'floorReached':
            burst(B.floorReached, e.x, e.y, 0);
            break;
          // (WO24) The arena's creatures: a spit landing, a split, a pop, a block on a shield, a shove, spheres
          // knocked loose by a bump or a nibble, a newcomer's arrival.
          case 'splat':
            burst(B.splat, e.x, e.y, 0);
            break;
          case 'split':
            burst(B.split, e.x, e.y, e.z ?? 0);
            addShake(S.split);
            break;
          case 'splitlingPop':
          case 'mitePop':
            burst(B.pop, e.x, e.y, e.z ?? 0);
            break;
          case 'blocked':
            burst(B.blocked, e.x, e.y, e.z ?? 0);
            addShake(S.blocked);
            break;
          case 'shove':
            burst(B.shove, e.x, e.y, 0);
            addShake(S.shove);
            break;
          case 'bump':
          case 'nibble':
            burst(B.knocked, e.x, e.y, e.z ?? 0);
            break;
          case 'newCreature':
            burst(B.newCreature, e.x, e.y, 0);
            break;
          default:
            break;
        }
      }
      quiet = false;
    },

    // dt: frame seconds (0 while frozen in hit-stop: effects keep moving in real time via realDt).
    update(realDt, W, playerObj, camera, view) {
      const p = W.player;
      const P = looks.particles;
      // (WO21) Charging a jump: squashed down, loaded.
      // (WO25) Aiming a shot: crouched (looks.squash.aimRest).
      const rest = p.aim ? sq.aimRest : p.charging ? sq.chargeRest : p.phase === 'none' ? sq.rest : p.phase === 'windup' ? sq.windupRest : sq.tackleRest;
      // Semi-implicit spring, in small steps so a long frame can't blow it up. (WO28) Clay motion: no spring; the
      // squash is the phase's rest value (the creature scales it by looks.clay.squash.amount).
      if (clayMotion()) {
        s = rest;
        sv = 0;
      }
      let left = clayMotion() ? 0 : Math.min(realDt, sq.maxFrame);
      while (left > 0) {
        const h = Math.min(left, sq.subStep);
        sv += (-sq.stiffness * (s - rest) - sq.damping * sv) * h;
        s += sv * h;
        if (s < sq.min) { s = sq.min; if (sv < 0) sv = 0; }
        if (s > sq.max) { s = sq.max; if (sv > 0) sv = 0; }
        left -= h;
      }
      setSquash(playerObj, s);

      // Tackle trail. (WO25) And the streak behind a shot in flight: (WO26) more particles (a longer streak) the
      // faster the throw, one more per looks.shoot.streakPer of launch speed.
      // (WO27) Clay has no trail: the smear on the creature says "fast" instead.
      const trail = craft ? 0 : p.phase === 'tackle' ? 1 : p.shot ? Math.max(1, Math.round(shotStreak / looks.shoot.streakPer)) : 0;
      for (let i = 0; i < trail && parts.length < P.trailMax; i++) {
        spawnPart(mats.white, p.x, p.z + p.radius, p.y, rng.range(-P.trailSpread, P.trailSpread), rng.range(P.trailUp[0], P.trailUp[1]), rng.range(-P.trailSpread, P.trailSpread), P.trailLife);
      }

      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.age += realDt;
        const k = Math.min(1, r.age / r.spec.time);
        const ease = 1 - (1 - k) * (1 - k);
        const radius = r.spec.from + (r.spec.to - r.spec.from) * ease;
        r.m.scale.setScalar(radius / r.spec.to);
        r.mat.opacity = r.spec.opacity * (1 - k);
        if (k >= 1) {
          scene.remove(r.m);
          r.m.geometry.dispose();
          r.mat.dispose();
          rings.splice(i, 1);
        }
      }

      for (let i = parts.length - 1; i >= 0; i--) {
        const q = parts[i];
        q.ttl -= realDt;
        q.vy -= P.gravity * realDt;
        q.m.position.x += q.vx * realDt;
        q.m.position.y = Math.max(P.floor, q.m.position.y + q.vy * realDt);
        q.m.position.z += q.vz * realDt;
        q.m.rotation.x += realDt * P.spin[0];
        q.m.rotation.y += realDt * P.spin[1];
        if (q.ttl <= 0) {
          scene.remove(q.m);
          parts.splice(i, 1);
        }
      }

      if (wordsLayer) {
        const w = view.width;
        const h = view.height;
        for (let i = words.length - 1; i >= 0; i--) {
          const q = words[i];
          q.ttl -= realDt;
          q.z += looks.words.rise * realDt;
          if (q.ttl <= 0) {
            q.el.remove();
            words.splice(i, 1);
            continue;
          }
          v3.set(q.x, q.z, q.y).project(camera);
          q.el.style.left = (v3.x * 0.5 + 0.5) * w + 'px';
          q.el.style.top = (-v3.y * 0.5 + 0.5) * h + 'px';
          q.el.style.opacity = String(Math.min(1, (q.ttl / q.life) * 2));
        }
      }

      craft?.update(realDt, camera);
      shake = Math.max(0, shake - looks.shake.decay * realDt);
      hoopFlash = Math.max(0, hoopFlash - realDt);
      flashT = Math.max(0, flashT - realDt);
      if (flashEl) {
        const F = looks.sudden.outFlash;
        flashEl.style.opacity = String((F.opacity * flashT) / F.time);
      }
    },

    // A random camera offset for this frame (three.js axes).
    shakeOffset(out) {
      out.set(rng.range(-1, 1) * shake, rng.range(-1, 1) * shake * 0.5, rng.range(-1, 1) * shake);
      return out;
    },
    get hoopFlash() {
      return hoopFlash;
    },
    get squash() {
      return s;
    },
    // (WO28) The squash kicks since the last call (clay motion only), for the player creature; then cleared.
    takeSquashKick() {
      const k = clayKick;
      clayKick = 0;
      return k;
    },
    // (WO22) One spark off the bomb's fuse (three.js axes; the library's spark material).
    spark(x, y, z, vx, vy, vz, ttl) {
      if (parts.length < looks.particles.max) spawnPart(mats.spark, x, y, z, vx, vy, vz, ttl);
    },
    // For the art board: a frozen burst and rings.
    burst,
    ring,
    clear() {
      for (const q of parts) scene.remove(q.m);
      for (const r of rings) scene.remove(r.m);
      for (const q of words) q.el.remove();
      parts.length = rings.length = words.length = 0;
      flashT = 0;
      craft?.clear();
    },
  };
}

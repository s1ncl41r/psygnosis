// The creature layer: the player and one creature per defender, drawn from what the sim says (drawing only;
// the sim is unchanged). Each creature is built in lab units and scaled (its c.space) so its body's width
// matches its collision shape. Also: blob shadows, the crown the stack sits on, and the grabber's gut.
import * as THREE from 'three';
import { buildCreature, createCreatureKit, disposeCreature } from './build.js';
import { addDent } from './animate.js';
import { createPoseClock } from './clock.js';
import { createExpressionPicker } from './expressions.js';
import { dressCreature, loadModel } from './model.js';
import { makeRng } from '../../rng.js';

// (WO30) The generated player model's file, under the build's base URL (the build uses base './').
export const playerModelUrl = (looks) => `${import.meta.env.BASE_URL}${looks.playerModel.file}`;

const q = new THREE.Quaternion();

// A soft round shadow texture, drawn in code.
function blobTexture(looks) {
  const B = looks.blobShadow;
  const cv = document.createElement('canvas');
  cv.width = cv.height = B.texture;
  const g = cv.getContext('2d');
  const half = B.texture / 2;
  const gr = g.createRadialGradient(half, half, 0, half, half, half);
  gr.addColorStop(0, 'rgba(0,0,0,1)');
  gr.addColorStop(B.solid, 'rgba(0,0,0,1)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, B.texture, B.texture);
  return new THREE.CanvasTexture(cv);
}

// A creature standing still at (x, y) on the court showing expr, for the art board: build it fitted to a
// collision half-width, and a function that animates it each frame.
// stand: optional stand height multiplier (a coiled Leaper's crouch, WO12).
// bomb (WO22): optional { cracks: how many cracks its shell has, swell, burn, open: cracks shown at this
// strength 0..1, spark: spark size }, for the bomb's states.
// extra (WO24): optional pose fields for a tell (snout, recoil, seam, shieldFlash, glow).
// clay (WO27): { kit, C, clock } to build it in clay and step its poses (clock: createPoseClock), or null.
export function standingCreature(role, seed, halfWidth, skins, T, x, y, expr, stand, bomb = null, extra = null, clay = null) {
  const c = buildCreature(T.recipes[role], seed, skins, createCreatureKit(T), T, { cracks: bomb?.cracks, clay });
  c.fit = halfWidth / c.halfWidth;
  c.space.scale.setScalar(c.fit);
  const f = c.fit;
  const r = (c.stand + c.H * c.S * 0.5) * f; // stand it so its feet are on the court
  const pose = { x: x / f, y: 0, z: y / f, cx: x / f, cy: r / f, cz: y / f, r: r / f, vx: 0, vy: 0, vz: 0, heading: 0, grounded: true, expr, stand, ...extra };
  if (bomb) {
    pose.swell = bomb.swell ?? 0;
    pose.burn = bomb.burn ?? 1;
    if (c.cracks && bomb.open) {
      c.cracks.visible = true;
      c.cracksM.opacity = bomb.open;
      c.cracksM.color.multiplyScalar(bomb.glow ?? 1);
    }
    if (c.sparkCore) c.sparkCore.scale.setScalar((T.spark.core * (bomb.spark ?? 1)) / pose.burn);
  }
  const clock = clay?.clock ?? createPoseClock({ clay: null }, null);
  // o: the pose clock's options (WO27: the art board forces a mouth shape).
  return { c, pose, update: (dt, time, camera, o) => clock.drive(c, pose, dt, time, camera, o) };
}

// scene: the three.js scene. tuning: { looks, rules, creatures }. skins: from materials/skins.js.
// clayKit (WO27): createClay(looks) (materials/clay.js) in the clay look, else null (the gummy look).
export function createCreatureLayer(scene, { looks, rules, creatures: T }, skins, clayKit = null) {
  const kit = createCreatureKit(T);
  const picker = createExpressionPicker(T);
  const rng = makeRng('creature-layer');
  // (WO27) The clay look: its pose clock (its own looks stream), and what clay creatures are built with.
  const clock = createPoseClock(looks, makeRng('clay-poses'));
  const clayOpts = clayKit ? { kit: clayKit, C: looks.clay } : null;
  const forced = new Set(); // 'player' or defender ids that strike a new pose on their next frame
  const lastKey = new Map();
  // Seconds the player stays splatted after an out (the pitch's three touches).
  let outSplat = 0;
  const C = looks.clay;
  const shadowTex = blobTexture(looks);
  const discGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const B = looks.blobShadow;

  function make(role, seed, halfWidth, opts = {}) {
    const c = buildCreature(T.recipes[role], seed, skins, kit, T, { cracks: looks.down.bomb.cracks.count, clay: clayOpts, ...opts });
    c.fit = halfWidth / c.halfWidth;
    c.space.scale.setScalar(c.fit);
    c.shadow = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: B.opacity, depthWrite: false }));
    c.shadow.renderOrder = 1;
    scene.add(c.space, c.shadow);
    return c;
  }
  function drop(c) {
    scene.remove(c.space, c.shadow);
    c.shadow.material.dispose();
    disposeCreature(c);
  }

  // (WO22) The player's recipe follows the mode: the bomb in Downward, the player everywhere else. A change of
  // mode rebuilds it (same seed, same fit radius).
  let playerRole = 'player';
  let player = make(playerRole, 'player', looks.playerRadius);
  // (WO30) The generated model, once loaded (the gummy player is drawn until then). Loaded the first time it is
  // switched on; a failed load keeps the gummy player.
  const PM = looks.playerModel;
  let model = null;
  let loading = false;
  function wantModel() {
    if (!PM.on || playerRole !== 'player') return false;
    if (!loading) {
      loading = true;
      loadModel(playerModelUrl(looks)).then((g) => { model = g; }, (err) => console.warn(`player model not loaded: ${err?.message ?? err}`));
    }
    return !!model;
  }
  const defenders = new Map(); // id -> creature
  let builtSkin = T.skinAll ?? null; // (WO33) the skinAll every creature on the court was built with
  // (WO22) The bomb's looks state: swell (eased), cracks (0..1, eased), the gutter timer, sparks owed, and how many
  // sparks to burst on the next frame.
  const bomb = { swell: 0, cracks: 0, gutter: 0, owed: 0, burst: 0 };
  // (WO24) Seconds of shield flash left per shielder id, from 'blocked' events.
  const shieldFlash = new Map();
  const tip = new THREE.Vector3();

  // Sim (game units, sim axes) to a creature's pose (lab units, three.js axes).
  function pose(c, x, y, ground, centre, r, vx, vy, vz, heading, grounded, expr) {
    const f = c.fit;
    return {
      x: x / f, y: ground / f, z: y / f, cx: x / f, cy: centre / f, cz: y / f, r: r / f,
      vx: vx / f, vy: vz / f, vz: vy / f, heading: Math.PI / 2 - heading, grounded, expr,
    };
  }

  function placeShadow(c, x, y, groundGame, heightGame) {
    const sk = 1 - Math.min(heightGame * B.shrink, B.maxShrink);
    const size = c.shadowR * c.fit * B.size * sk;
    c.shadow.position.set(x, groundGame + B.lift, y);
    c.shadow.scale.set(size, 1, size);
    c.shadow.material.opacity = B.opacity * sk;
  }

  // The body centre of the drawn player, in game units above its feet.
  const playerCentre = () => (player.stand + player.H * player.S * 0.5) * player.fit;

  // (WO22) The bomb's looks, set on the player's pose: the spark's size, the fuse's length, the swell, the cracks.
  // ready: a dunk in the eye now would break the floor. extras.spark throws a spark particle.
  function bombLooks(W, pp, dt, ready, extras) {
    const Bm = looks.down.bomb;
    const p = W.player;
    const n = W.chain.length;
    let size = Math.min(Bm.spark.max, Bm.spark.base + Bm.spark.perSphere * n);
    if (p.charging) size *= 1 + (Bm.chargeFlare - 1) * p.charge;
    bomb.gutter = Math.max(0, bomb.gutter - dt);
    if (bomb.gutter > 0) size *= Bm.gutterSize;
    pp.burn = Math.max(Bm.minLength, 1 - Bm.burn * n);
    bomb.swell += (Math.min(Bm.swellMax, Bm.swell * n) - bomb.swell) * (1 - Math.exp(-dt * Bm.swellRate));
    pp.swell = bomb.swell;
    bomb.cracks += ((ready ? 1 : 0) - bomb.cracks) * (1 - Math.exp(-dt * Bm.cracksRate));
    const Ck = Bm.cracks;
    player.cracks.visible = bomb.cracks > 0.01;
    player.cracksM.opacity = Math.min(1, bomb.cracks * (0.5 + 0.5 * Math.sin(time0 * Ck.pulse * Math.PI * 2)));
    player.cracksM.color.set(T.color.crack).multiplyScalar(Ck.glow);
    const Sk = T.spark;
    const flick = 1 + Sk.flicker[1] * Math.sin(time0 * Sk.flicker[0]);
    player.sparkCore.scale.setScalar((Sk.core * size * flick) / pp.burn);
    // Sparks thrown off the tip: a steady trickle that grows with the size, plus a burst on a bomb.
    bomb.owed += Bm.sparkRate * size * dt;
    let k = Math.floor(bomb.owed) + bomb.burst;
    bomb.owed -= Math.floor(bomb.owed);
    const burst = bomb.burst > 0;
    bomb.burst = 0;
    if (k <= 0 || extras.frozen) return;
    tip.copy(player.fuseTipLocal);
    player.fuse.localToWorld(tip);
    const f = player.fit;
    for (; k > 0; k--) {
      const sp = Sk.speed * f * (burst ? Sk.burstSpeed : 1) * rng.range(0.3, 1);
      const a = rng.range(0, Math.PI * 2);
      extras.spark(tip.x, tip.y, tip.z, Math.cos(a) * sp, Sk.up * f * rng.range(0.5, 1.5), Math.sin(a) * sp, rng.range(Sk.life[0], Sk.life[1]));
    }
  }
  let time0 = 0;

  // (WO27) What the sim's events do to clay creatures: every reaction strikes a pose at once; hits and stomps dent;
  // a wave's daze splats; a dash, a charge (by its state, below), a leap or a shot smears.
  function clayEvents(events, W) {
    const who = (id) => (id === 'player' ? player : defenders.get(id));
    const smear = (key) => {
      const c = who(key);
      if (c?.clay && C.smear.on) c.smearT = C.smear.poses * (c.period ?? clock.period(c, key === 'player'));
    };
    for (const e of events) {
      switch (e.type) {
        case 'hit':
        case 'swat':
          forced.add('player');
          if (player.clay) addDent(player, 'hit', rng);
          break;
        case 'stomp':
        case 'tackleHit':
        case 'bonk':
        case 'bowled': {
          const c = who(e.id);
          if (c?.clay) addDent(c, e.type === 'stomp' ? 'stomp' : 'hit', rng);
          forced.add(e.id);
          break;
        }
        case 'dizzy': {
          const c = who(e.id);
          if (c && e.wave) c.splatting = true;
          forced.add(e.id);
          break;
        }
        case 'tackle':
        case 'shootRelease':
          smear('player');
          forced.add('player');
          break;
        case 'leap':
          smear(e.id);
          forced.add(e.id);
          break;
        case 'bank':
        case 'dunk':
        case 'jump':
        case 'land':
        case 'slamLand':
        case 'airDash':
        case 'dashCharge':
        case 'stompBounce':
          forced.add('player');
          break;
        case 'out':
          outSplat = rules.sudden.outPause;
          forced.add('player');
          break;
        default:
          if (e.id != null && defenders.has(e.id)) forced.add(e.id);
      }
    }
    void W;
  }

  // (WO27) One frame of a clay creature (or the gummy look's every-frame animation): strike a pose when its clock
  // is due, its state changed (key) or an event forced one; ease its splat toward on or off.
  function drive(c, id, key, pose, dt, time, camera, frozen, mouth) {
    if (!c.clay) return clock.drive(c, pose, dt, time, camera);
    const force = forced.delete(id) || lastKey.get(id) !== key;
    lastKey.set(id, key);
    const S = C.splat;
    const target = c.splatting ? 1 : 0;
    if (c.splat !== target) {
      // Squashing in over tuck seconds, reforming over reform (seen on its poses, like everything else).
      const step = dt / (target ? S.tuck : S.reform);
      c.splat = target ? Math.min(1, c.splat + step) : Math.max(0, c.splat - step);
      // Reformed: its dents smooth away.
      if (!target && c.splat === 0) c.dents.length = 0;
    }
    return clock.drive(c, pose, dt, time, camera, { force, player: id === 'player', mouth, frozen });
  }

  return {
    get player() {
      return player;
    },
    onEvents(events, W) {
      picker.onEvents(events, W);
      // (WO22) A bomb or a breakthrough: the fuse bursts and the swell snaps back (the slam's squash kick is the
      // effects' own). Hurt: the spark gutters.
      for (const e of events) {
        if (e.type === 'bomb' || e.type === 'breakthrough') {
          bomb.swell = 0;
          bomb.burst = looks.down.bomb.burstSparks;
        } else if (e.type === 'hit') bomb.gutter = looks.down.bomb.gutter;
        else if (e.type === 'blocked') shieldFlash.set(e.id, looks.shieldFlash);
      }
      if (clayOpts) clayEvents(events, W);
    },
    // (WO27) A creature's body colour (THREE.Color): 'player' or a defender id; null if it isn't drawn.
    colorOf(id) {
      const c = id === 'player' ? player : defenders.get(id);
      return c?.colorC ?? null;
    },
    // W: the sim world. lerpPos(t): the drawn (blended) sim position of thing t, [x, y, z].
    // extras: { squash, lean, visible, frozen, windupPulse(t) }.
    update(W, lerpPos, dt, time, camera, extras) {
      picker.update(dt);
      time0 = time;
      for (const [id, s] of shieldFlash) {
        if (s - dt <= 0) shieldFlash.delete(id);
        else shieldFlash.set(id, s - dt);
      }
      const p = W.player;
      const role = W.mode === 'down' ? looks.down.playerRecipe : 'player';
      if (role !== playerRole) {
        drop(player);
        playerRole = role;
        player = make(role, 'player', looks.playerRadius);
        Object.assign(bomb, { swell: 0, cracks: 0, gutter: 0, owed: 0, burst: 0 });
      }
      // (WO30) Dressed in the generated model, or not: a change rebuilds the player (same seed and fit) and dresses it.
      // (WO33) A change of creatures.skinAll (the tuning panel's "Everyone see-through") rebuilds every creature
      // (same seed and fit): the player here, the defenders below (dropped, then built again as new).
      const skinChanged = (T.skinAll ?? null) !== builtSkin;
      if (skinChanged) {
        builtSkin = T.skinAll ?? null;
        for (const c of defenders.values()) drop(c);
        defenders.clear();
      }
      const dressed = wantModel();
      if (dressed !== !!player.model || skinChanged) {
        drop(player);
        player = make(role, 'player', looks.playerRadius);
        if (dressed) dressCreature(player, model, PM);
      }
      const [px, py, pz] = lerpPos(p);
      const still = extras.frozen;
      const pp = pose(player, px, py, pz, pz + p.radius, p.radius, still ? 0 : p.vx, still ? 0 : p.vy, still ? 0 : p.vz,
        p.facing, p.grounded, picker.player(W));
      // (WO12) The air dash is a dive too: feet swept back.
      pp.dash = p.phase === 'tackle' || p.phase === 'slide' || p.airDashLeft > 0;
      // (WO10) The momentum plant: the body leans back into the skid.
      pp.planting = p.planting;
      pp.sq = extras.squash;
      // (WO28) Clay motion: the player's squash kicks reach its creature as kicks (a held squash, in animate.js).
      if (player.clay && extras.squashKick) player.sqV += extras.squashKick;
      pp.lean = extras.lean;
      // (WO22) The bomb charging a jump squints: the windup face (unless a reaction is showing).
      const SP = T.states.player;
      if (player.fuse && p.charging && (pp.expr === SP.rest || pp.expr === SP.carry)) pp.expr = SP.charging;
      if (player.fuse) bombLooks(W, pp, dt, extras.ready, extras);
      // (WO27) The player splats on an out (for the out's pause) and at a run's end.
      outSplat = Math.max(0, outSplat - dt);
      player.splatting = outSplat > 0 || !!W.over;
      const pkey = `${pp.expr}|${p.phase}|${!!p.shot}|${!!p.aim}|${p.grounded}|${p.slamming}`;
      const bankFace = picker.reactionOf('player') === 'banked' ? C.mouths.banked : null;
      drive(player, 'player', pkey, pp, dt, time, camera, extras.frozen, bankFace);
      player.model?.update(dt);
      player.space.visible = extras.visible;
      player.groundGame ??= pz;
      if (p.grounded) player.groundGame = pz;
      placeShadow(player, px, py, player.groundGame, pz - player.groundGame);

      // Defenders: build new ones, drop gone ones.
      const seen = new Set();
      const latched = W.defenders.filter((d) => d.latched);
      // Pal (WO9) is drawn like a defender: a creature of its own recipe.
      for (const d of W.defenders.concat(W.pals)) {
        seen.add(d.id);
        let c = defenders.get(d.id);
        if (!c) {
          c = make(d.type, d.id, rules[d.type].radius, { shieldArc: rules.shielder.shieldArc });
          defenders.set(d.id, c);
        }
        const expr = picker.defender(d);
        let [dx, dy, dz] = lerpPos(d);
        let heading = d.yaw;
        let vx = d.vx;
        let vy = d.vy;
        let grounded = dz - d.r < T.groundedBelow;
        if (d.latched) {
          // Wrapped against the player's front, facing it; a second or third fans out round the sides.
          const k = latched.indexOf(d);
          const a = p.facing + (k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * T.cling.fan);
          const reach = p.radius + c.halfWidth * c.fit + T.cling.gap;
          dx = px + Math.cos(a) * reach;
          dy = py + Math.sin(a) * reach;
          dz = pz + playerCentre() * T.cling.height - (c.stand + c.H * c.S * 0.5) * c.fit + d.r;
          heading = a + Math.PI;
          vx = p.vx;
          vy = p.vy;
          grounded = false;
        }
        const dp = pose(c, dx, dy, dz - d.r, dz, d.r, still ? 0 : vx, still ? 0 : vy, still ? 0 : d.vz, heading, grounded, expr);
        if (d.dizzy > 0 && !d.latched) dp.tumble = q.set(-d.q[0], -d.q[2], -d.q[1], d.q[3]).clone();
        dp.dash = d.type === 'bumper' && d.st === 'charge';
        // (WO12) A coiled Leaper crouches low on folded legs.
        if (d.type === 'leaper' && d.st === 'coiled' && d.dizzy <= 0) dp.stand = T.stand.coilStand;
        // (WO24) The spitter's snout puffs with its wind-up and recoils after a spit; the glow pulses as the bumper's.
        if (d.type === 'spitter') {
          const Sp = rules.spitter;
          dp.snout = d.st === 'wind' ? Math.min(1, (d.windup ?? 0) / Sp.windup) : 0;
          dp.recoil = (d.recoil ?? 0) / Sp.recoil;
          if (d.st === 'wind') dp.glow = extras.windupPulse(time);
        }
        // (WO24) A splitter about to split: its seam glows and it shudders.
        if (d.type === 'splitter' && d.splitT > 0) {
          const Sm = T.seam;
          dp.seam = 1;
          dp.shudder = (Sm.shudder[0] * Math.sin(time * Sm.shudder[1])) / c.fit;
        }
        if (d.type === 'shielder') dp.shieldFlash = Math.max(0, (shieldFlash.get(d.id) ?? 0) / looks.shieldFlash);
        // (WO24) A mite hops as it moves (a bob, not walking).
        if (d.type === 'mite' && grounded) {
          const Hp = T.hop;
          c.hopPh = (c.hopPh ?? 0) + (Math.hypot(vx, vy) / c.fit) * Hp.rate * dt * Math.PI;
          dp.hop = Math.abs(Math.sin(c.hopPh)) * Hp.height;
        }
        if (d.type === 'bumper' && d.st === 'wind') {
          const sh = looks.windupShake / c.fit;
          dp.shake = [rng.range(-sh, sh), rng.range(-sh, sh)];
          dp.glow = extras.windupPulse(time);
        }
        // (WO27) A wave's splat lasts while it's dizzy; a bumper's charge smears (its state turning to charge).
        if (c.clay) {
          if (d.dizzy <= 0) c.splatting = false;
          if (d.type === 'bumper' && d.st === 'charge' && c.lastSt !== 'charge' && C.smear.on) c.smearT = C.smear.poses * (c.period ?? clock.period(c, false));
          c.lastSt = d.st;
        }
        drive(c, d.id, `${expr}|${d.st}|${d.dizzy > 0}|${!!d.latched}|${d.splitT > 0}`, dp, dt, time, camera, extras.frozen, null);
        c.groundGame ??= 0;
        if (grounded) c.groundGame = dz - d.r;
        placeShadow(c, dx, dy, c.groundGame, Math.max(0, dz - d.r - c.groundGame));
      }
      for (const [id, c] of defenders) {
        if (!seen.has(id)) {
          drop(c);
          defenders.delete(id);
          picker.forget(id);
        }
      }
    },
    // The top of the player's body, where the stack starts (three.js world axes).
    crown(out) {
      // (WO30) Dressed: the top of the model's body (its stalk base line, in the middle).
      if (player.model) return player.model.crown(out);
      out.set(0, player.H * T.crownT, 0);
      return player.body.localToWorld(out);
    },
    // Where a grabber holds a stolen block, and how big the block is drawn there: its nucleus.
    // (WO27) In clay the body is opaque: the block is held in front of its belly (looks.clay.gut), just outside.
    gut(id, out) {
      const c = defenders.get(id);
      if (!c) return null;
      if (c.clay) {
        const G = C.gut;
        out.set(0, c.H * G.at, (c.radiusAt(G.at) + T.gutSize * c.sh.W * 0.5) * G.out);
      } else out.copy(c.nuc);
      c.body.localToWorld(out);
      return T.gutSize * c.sh.W * c.S * c.fit;
    },
    // The expression each creature is showing: { player, <defender id>: name } (for checks).
    expressions() {
      const out = { player: player.expr };
      for (const [id, c] of defenders) out[id] = c.expr;
      return out;
    },
    // Each creature's legs after the last frame (for checks): { player: [{ stretch, ahead, starting, mode }], ... }.
    legs() {
      const copy = (c) => (c.legStats ?? []).map((s) => ({ ...s }));
      const out = { player: copy(player) };
      for (const [id, c] of defenders) out[id] = copy(c);
      return out;
    },
    // (WO30) The dressed player's model after the last frame (for checks), or null while it isn't dressed:
    // { ok, nLeg, nSt, drop, legs: [{ planted, soleY, courtY, footY, ankleErr, knee }] } (world units, degrees).
    model() {
      return player.model ? player.model.stats() : null;
    },
    glow() {
      const out = { player: player.glowNow };
      for (const [id, c] of defenders) out[id] = c.glowNow;
      return out;
    },
    // (WO27) Each creature's poses struck so far and its legs' first foot (for checks): { player: { poses, foot }, id: ... }.
    poses() {
      const one = (c) => ({ poses: c.poses ?? null, foot: c.legs[0] ? c.legs[0].foot.toArray() : null, root: c.root.position.toArray(), clay: !!c.clay });
      const out = { player: one(player) };
      for (const [id, c] of defenders) out[id] = one(c);
      return out;
    },
    reset() {
      for (const c of defenders.values()) drop(c);
      defenders.clear();
      shieldFlash.clear();
      picker.clear();
      forced.clear();
      lastKey.clear();
      outSplat = 0;
      player.splatting = false;
      player.splat = 0;
    },
  };
}

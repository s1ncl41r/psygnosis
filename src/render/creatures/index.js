// The creature layer: the player and one creature per defender, drawn from what the sim says (drawing only;
// the sim is unchanged). Each creature is built in lab units and scaled (its c.space) so its body's width
// matches its collision shape. Also: blob shadows, the crown the stack sits on, and the grabber's gut.
import * as THREE from 'three';
import { buildCreature, createCreatureKit, disposeCreature } from './build.js';
import { animate } from './animate.js';
import { createExpressionPicker } from './expressions.js';
import { makeRng } from '../../rng.js';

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
export function standingCreature(role, seed, halfWidth, skins, T, x, y, expr, stand) {
  const c = buildCreature(T.recipes[role], seed, skins, createCreatureKit(T), T);
  c.fit = halfWidth / c.halfWidth;
  c.space.scale.setScalar(c.fit);
  const f = c.fit;
  const r = (c.stand + c.H * c.S * 0.5) * f; // stand it so its feet are on the court
  const pose = { x: x / f, y: 0, z: y / f, cx: x / f, cy: r / f, cz: y / f, r: r / f, vx: 0, vy: 0, vz: 0, heading: 0, grounded: true, expr, stand };
  return { c, update: (dt, time, camera) => animate(c, pose, dt, time, camera) };
}

// scene: the three.js scene. tuning: { looks, rules, creatures }. skins: from materials/skins.js.
export function createCreatureLayer(scene, { looks, rules, creatures: T }, skins) {
  const kit = createCreatureKit(T);
  const picker = createExpressionPicker(T);
  const rng = makeRng('creature-layer');
  const shadowTex = blobTexture(looks);
  const discGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const B = looks.blobShadow;

  function make(role, seed, halfWidth) {
    const c = buildCreature(T.recipes[role], seed, skins, kit, T);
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

  const player = make('player', 'player', looks.playerRadius);
  const defenders = new Map(); // id -> creature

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

  return {
    player,
    onEvents(events, W) {
      picker.onEvents(events, W);
    },
    // W: the sim world. lerpPos(t): the drawn (blended) sim position of thing t, [x, y, z].
    // extras: { squash, lean, visible, frozen, windupPulse(t) }.
    update(W, lerpPos, dt, time, camera, extras) {
      picker.update(dt);
      const p = W.player;
      const [px, py, pz] = lerpPos(p);
      const still = extras.frozen;
      const pp = pose(player, px, py, pz, pz + p.radius, p.radius, still ? 0 : p.vx, still ? 0 : p.vy, still ? 0 : p.vz,
        p.facing, p.grounded, picker.player(W));
      // (WO12) The air dash is a dive too: feet swept back.
      pp.dash = p.phase === 'tackle' || p.phase === 'slide' || p.airDashLeft > 0;
      // (WO10) The momentum plant: the body leans back into the skid.
      pp.planting = p.planting;
      pp.sq = extras.squash;
      pp.lean = extras.lean;
      animate(player, pp, dt, time, camera);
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
          c = make(d.type, d.id, rules[d.type].radius);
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
        if (d.type === 'bumper' && d.st === 'wind') {
          const sh = looks.windupShake / c.fit;
          dp.shake = [rng.range(-sh, sh), rng.range(-sh, sh)];
          dp.glow = extras.windupPulse(time);
        }
        animate(c, dp, dt, time, camera);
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
      out.set(0, player.H * T.crownT, 0);
      return player.body.localToWorld(out);
    },
    // Where a grabber holds a stolen block, and how big the block is drawn there: its nucleus.
    gut(id, out) {
      const c = defenders.get(id);
      if (!c) return null;
      out.copy(c.nuc);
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
    glow() {
      const out = { player: player.glowNow };
      for (const [id, c] of defenders) out[id] = c.glowNow;
      return out;
    },
    reset() {
      for (const c of defenders.values()) drop(c);
      defenders.clear();
      picker.clear();
    },
  };
}

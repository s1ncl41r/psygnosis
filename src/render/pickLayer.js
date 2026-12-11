// (WO16) What the target loop and the pickups put on the court, drawn from sim state: the pick's orbs with their
// floating labels and the coming twist's label over the hole; pickups floating, spinning and blinking; a thin
// ring round the player's feet for each effect running; freeze's icy shell over each defender.
// Drawing only: reads the sim, never changes it.
import * as THREE from 'three';
import { t } from '../i18n/index.js';
import { buildFlatRing, buildGlassSphere, buildPickup } from './shapes.js';

// Keeps one drawn object per key: creates new ones, removes gone ones (with an optional cleanup).
function keyed(scene, build, drop = () => {}) {
  const map = new Map();
  return {
    sync(list, keyOf, each) {
      const seen = new Set();
      for (const thing of list) {
        const key = keyOf(thing);
        seen.add(key);
        let obj = map.get(key);
        if (!obj) {
          obj = build(thing);
          map.set(key, obj);
          scene.add(obj.root ?? obj);
        }
        each(thing, obj);
      }
      for (const [key, obj] of map) {
        if (seen.has(key)) continue;
        scene.remove(obj.root ?? obj);
        drop(obj);
        map.delete(key);
      }
    },
    clear() {
      for (const obj of map.values()) {
        scene.remove(obj.root ?? obj);
        drop(obj);
      }
      map.clear();
    },
    get size() {
      return map.size;
    },
  };
}

// wordsLayer: the DOM layer floating words live in (labels go there too).
export function createPickLayer(scene, looks, rules, mats, wordsLayer) {
  const O = looks.pickOrb;
  const L = looks.pickupLook;
  const c = looks.colors;
  const v3 = new THREE.Vector3();
  let time = 0;

  // anchor: 'below' hangs the label under its point; 'above' stands it on top.
  const label = (lines, anchor = 'above') => {
    const el = document.createElement('div');
    el.className = 'pickLabel';
    Object.assign(el.style, {
      position: 'absolute', transform: anchor === 'below' ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
      // (Wraps at looks.pickOrb.label.width px, so two neighbouring orbs' descriptions don't run together.)
      textAlign: 'center', whiteSpace: 'normal', width: `${looks.pickOrb.label.width}px`,
      textShadow: '0 1px 3px #000', fontWeight: '700', pointerEvents: 'none',
    });
    el.innerHTML = lines;
    wordsLayer?.appendChild(el);
    return el;
  };
  const place = (el, x, y, z, camera, size) => {
    v3.set(x, z, y).project(camera);
    el.style.left = (v3.x * 0.5 + 0.5) * size.width + 'px';
    el.style.top = (-v3.y * 0.5 + 0.5) * size.height + 'px';
    el.style.display = v3.z < 1 ? '' : 'none';
  };
  const escape = (s) => String(s).replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch]);

  // The orbs: the glass round a violet (mutation) or red-pink (heal) core, over a thin ring, with a label.
  const orbs = keyed(scene, (o) => {
    const root = new THREE.Group();
    const heal = o.item === 'heal';
    const ball = buildGlassSphere(looks, mats, rules.pick.radius, heal ? mats.healCore : mats.mutationCore);
    const ringMat = mats.pickupRing.clone();
    ringMat.color.setHex(heal ? c.heal : c.mutation);
    ringMat.opacity = O.ring.opacity;
    const ring = buildFlatRing(O.ring, ringMat, looks.rings.segments);
    ring.position.y = O.ring.lift;
    root.add(ball, ring);
    // Under the orb's ring: above it, the far orbs' labels ran into the HUD at the top of the screen.
    return { root, ball, ringMat, el: label('', 'below'), text: '' };
  }, (obj) => {
    obj.el.remove();
    obj.ringMat.dispose();
  });

  // The coming twist, over the main hole during the pick.
  let twistEl = null;

  // Pickups: their own shape, spinning and bobbing over a soft ring.
  const pickups = keyed(scene, (q) => {
    const root = new THREE.Group();
    const shape = buildPickup(q.kind, looks, mats, rules.pickups.radius);
    const ringMat = mats.pickupRing.clone();
    ringMat.color.setHex(c.pickup[q.kind]);
    ringMat.opacity = L.ring.opacity;
    const ring = buildFlatRing(L.ring, ringMat, looks.rings.segments);
    ring.position.y = L.ring.lift;
    root.add(shape, ring);
    return { root, shape, ringMat };
  }, (obj) => obj.ringMat.dispose());

  // Effect rings round the player's feet: one per effect, stacked outward, in the pickup's colour.
  const effectRings = keyed(scene, (kind) => {
    const E = L.effectRing;
    const mat = mats.pickupRing.clone();
    mat.color.setHex(c.pickup[kind]);
    mat.opacity = E.opacity;
    // Built at radius 1 and scaled to its place in the stack.
    const ring = buildFlatRing({ radius: 1, width: E.width }, mat, E.segments);
    return { root: ring, mat };
  }, (obj) => obj.mat.dispose());

  // Freeze: an icy shell over each defender.
  const shellGeo = new THREE.SphereGeometry(1, L.iceShell.segments, L.iceShell.segments);
  const ice = keyed(scene, () => new THREE.Mesh(shellGeo, mats.ice));

  return {
    // W: the sim world. lerpPos(t): t's drawn position (sim axes). player: the drawn player's [x, y, z].
    update(W, dt, camera, size, lerpPos, player) {
      time += dt;
      const run = W.run;
      const showOrbs = run?.loop === 'target' && run.phase === 'pick' ? run.orbs : [];
      orbs.sync(showOrbs, (o) => `${o.item}@${o.x.toFixed(2)},${o.y.toFixed(2)}`, (o, obj) => {
        const bob = Math.sin(time * O.bobRate + o.x) * O.bob;
        obj.root.position.set(o.x, 0, o.y);
        obj.ball.position.y = o.z + bob;
        obj.ball.rotation.y = time * O.spin;
        let name;
        let desc;
        if (o.item === 'heal') {
          name = t('pick.heal.name');
          desc = W.hp >= W.maxHp ? t('pick.heal.full') : t('pick.heal.desc', { n: rules.pick.heal, hp: W.hp, max: W.maxHp });
        } else {
          name = t(`shop.${o.item}.name`);
          desc = t(`shop.${o.item}.desc`);
        }
        const text = `<div style="font-size:${O.label.nameSize}px;color:${O.label.nameColor}">${escape(name)}</div>` +
          `<div style="font-size:${O.label.descSize}px;color:${O.label.descColor};font-weight:600">${escape(desc)}</div>`;
        if (text !== obj.text) {
          obj.text = text;
          obj.el.innerHTML = text;
        }
        place(obj.el, o.x, o.y + O.label.below, 0, camera, size);
      });

      const twist = showOrbs.length && run.nextTwist ? run.nextTwist : null;
      if (twist && !twistEl) {
        twistEl = label('');
        twistEl.style.color = looks.words.danger.color;
        twistEl.style.fontSize = O.twist.size + 'px';
        twistEl.innerHTML = `<div>${escape(t('pick.twist', { name: t(`twist.${twist}.name`) }))}</div>` +
          `<div style="font-size:${O.label.descSize}px;font-weight:600">${escape(t(`twist.${twist}.desc`))}</div>`;
      } else if (!twist && twistEl) {
        twistEl.remove();
        twistEl = null;
      }
      if (twistEl) {
        const h = W.holes[0];
        place(twistEl, h.x, h.y, O.twist.at, camera, size);
      }

      pickups.sync(W.pickups, (q) => q.id, (q, obj) => {
        obj.root.position.set(q.x, 0, q.y);
        obj.shape.position.y = q.z + Math.sin(time * L.bobRate + q.id) * L.bob;
        obj.shape.rotation.y = time * L.spin;
        // Blinks in its last seconds.
        const blink = q.life < rules.pickups.blinkAt && Math.sin(time * L.blinkRate) > 0;
        obj.shape.visible = !blink;
      });

      const E = L.effectRing;
      const kinds = Object.keys(W.effects).filter((k) => W.effects[k] > 0);
      effectRings.sync(kinds, (k) => k, (k, obj) => {
        const i = kinds.indexOf(k);
        obj.root.scale.setScalar(E.first + i * E.gap);
        obj.root.position.set(player[0], player[2] + E.lift, player[1]);
      });

      const frozen = (W.effects.freeze ?? 0) > 0 ? W.defenders : [];
      ice.sync(frozen, (d) => d.id, (d, m) => {
        const [x, y, z] = lerpPos(d);
        m.position.set(x, z, y);
        m.scale.setScalar(d.r * L.iceShell.scale);
      });
    },
    // For the art board: a pickup's shape, a pick orb.
    buildPickup: (kind) => buildPickup(kind, looks, mats, rules.pickups.radius),
    reset() {
      orbs.clear();
      pickups.clear();
      effectRings.clear();
      ice.clear();
      twistEl?.remove();
      twistEl = null;
    },
  };
}

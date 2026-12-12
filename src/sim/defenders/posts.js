// Post maths shared by the Rift defence (defence.js, WO17) and the pitch's formations (formation.js, WO19):
// where each defender stands in the carry defence round a hole, and keeping posts inside the court and apart.
// Plain math on sim data; no state of its own.

import { insideBy, outward } from '../court.js';

const DEG = Math.PI / 180;
const GAP_PASSES = 3;

// The unit line from hole H to point P (u), its sideways normal (n) and its length L. If P is on H, u points +y.
export function lineFrame(H, P) {
  let ux = P.x - H.x;
  let uy = P.y - H.y;
  const L = Math.hypot(ux, uy);
  if (L < 1e-6) {
    ux = 0;
    uy = 1;
  } else {
    ux /= L;
    uy /= L;
  }
  return { ux, uy, L, px: -uy, py: ux };
}

// Slot k's sideways step: 0, +1, -1, +2, -2, ...
export const sideStep = (k) => (k === 0 ? 0 : (k % 2 === 1 ? 1 : -1) * Math.ceil(k / 2));

// The carry defence round hole H against point P, into posts (Map id -> { x, y }), for the defenders in list (in
// the order given): Leapers on the rim (rimPost toward P, more rimSpread degrees to alternating sides), bumpers in
// lanes (laneAt of the way to P, offset sideways by slot), huggers trapBack beyond trapFrom(d) (default P) on the
// line from H. Grabbers get no post.
export function carryPosts(W, list, H, P, posts, trapFrom = () => P) {
  const R = W.rules.rift;
  const f = lineFrame(H, P);
  const slots = { bumper: 0, leaper: 0 };
  for (const d of list) {
    if (d.type === 'leaper') {
      const a = sideStep(slots.leaper++) * R.rimSpread * DEG;
      const c = Math.cos(a);
      const s = Math.sin(a);
      posts.set(d.id, { x: H.x + (f.ux * c - f.uy * s) * R.rimPost, y: H.y + (f.ux * s + f.uy * c) * R.rimPost });
    } else if (d.type === 'bumper' || d.type === 'shielder') {
      // (WO24) A shielder takes a lane like a bumper, sharing the bumpers' slots.
      const off = sideStep(slots.bumper++) * R.laneSpread;
      posts.set(d.id, { x: H.x + f.ux * R.laneAt * f.L + f.px * off, y: H.y + f.uy * R.laneAt * f.L + f.py * off });
    } else if (d.type === 'hugger') {
      const T = trapFrom(d);
      const g = lineFrame(H, T);
      posts.set(d.id, { x: T.x + g.ux * R.trapBack, y: T.y + g.uy * R.trapBack });
    }
  }
  return f;
}

// A small hop from an idle defender on the ground, turning to face the player: the defence setting (WO17), or
// (WO19) a beaten line's defender turning to chase. Returns whether it hopped.
export function setHop(W, d) {
  if (d.leaving || d.latched || d.dizzy > 0 || d.loot !== null) return false;
  if (d.st !== 'stalk' && d.st !== 'prowl') return false;
  if (d.z >= d.r + W.rules.groundSteerHeight) return false;
  d.vz = W.rules.rift.setHop;
  d.yaw = Math.atan2(W.player.y - d.y, W.player.x - d.x);
  W.physics.setVel(d.body, d.vx, d.vy, d.vz);
  return true;
}

// Inside the court by the defender's radius plus postEdge.
function keepInside(W, d, q) {
  const need = d.r + W.rules.rift.postEdge;
  const inside = insideBy(W.court, q.x, q.y);
  if (inside >= need) return;
  const [nx, ny] = outward(W.court, q.x, q.y);
  q.x -= nx * (need - inside);
  q.y -= ny * (need - inside);
}

// Every post inside the court, and at least postGap from every other: overlapping pairs are pushed apart
// (coincident ones along (px, py), sideways to the defence's line).
export function settlePosts(W, posts, px, py) {
  const gap = W.rules.rift.postGap;
  const byId = new Map(W.defenders.map((d) => [d.id, d]));
  const ids = [...posts.keys()];
  for (let pass = 0; pass < GAP_PASSES; pass++) {
    for (const id of ids) keepInside(W, byId.get(id), posts.get(id));
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = posts.get(ids[i]);
        const b = posts.get(ids[j]);
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let m = Math.hypot(dx, dy);
        if (m >= gap) continue;
        if (m < 1e-6) {
          dx = px;
          dy = py;
          m = 1;
        }
        const push = (gap - m) / 2;
        a.x -= (dx / m) * push;
        a.y -= (dy / m) * push;
        b.x += (dx / m) * push;
        b.y += (dy / m) * push;
      }
    }
  }
  for (const id of ids) keepInside(W, byId.get(id), posts.get(id));
}

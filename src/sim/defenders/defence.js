// The defence (WO17, Rift rules): a layer that gives each defender a post to stand on. Each type's own state
// machine stays; the post replaces where it steers to while idle (bumper stalk, Leaper prowl, hugger walk).
// Grabbers get no post: they press the ball carrier as before, and race you to spheres when you're empty-handed.
//
// Stance: 'carry' while the player carries anything (the defence collapses round the hole they're nearest), else
// 'zone' (a ring round that hole). A change of stance waits rules.rift.react seconds before it takes effect, so
// the switch is a beat the player can read; the switch to 'carry' emits { type: 'defenceSet' } and every idle,
// grounded defender gives a small hop.
//
// Posts (H: the nearest hole, P: the player, u: the unit line from H to P):
// - carry: Leaper at H + u x rimPost (more Leapers rimSpread degrees to alternating sides); bumpers on H->P at
//   laneAt of the way, offset sideways by slot (0, +laneSpread, -laneSpread, +2x, ...); huggers trapBack behind P.
// - zone: bumpers, Leapers and huggers evenly on a ring zoneRing round H, the first slot facing P.
// Posts are kept inside the court (the defender's radius plus postEdge) and at least postGap apart.
// W.defence: { stance, pending, t, posts: Map(id -> { x, y }) }. Empty (no posts) without Rift rules.

import { insideBy, outward } from '../court.js';
import { riftOn } from '../owned.js';
import { steer } from './common.js';

const DEG = Math.PI / 180;
const ROLE_ORDER = { bumper: 0, leaper: 1, hugger: 2 };
const GAP_PASSES = 3;

// The hole the defence forms round: the nearest to the player.
export function defendedHole(W) {
  const p = W.player;
  let best = W.holes[0];
  let bd = Infinity;
  for (const h of W.holes) {
    const q = Math.hypot(p.x - h.x, p.y - h.y);
    if (q < bd) {
      bd = q;
      best = h;
    }
  }
  return best;
}

// Slot k's sideways step: 0, +1, -1, +2, -2, ...
const sideStep = (k) => (k === 0 ? 0 : (k % 2 === 1 ? 1 : -1) * Math.ceil(k / 2));

function postsFor(W, stance) {
  const R = W.rules.rift;
  const p = W.player;
  const H = defendedHole(W);
  let ux = p.x - H.x;
  let uy = p.y - H.y;
  const L = Math.hypot(ux, uy);
  if (L < 1e-6) {
    ux = 0;
    uy = 1;
  } else {
    ux /= L;
    uy /= L;
  }
  const px = -uy;
  const py = ux;
  const posts = new Map();
  const active = W.defenders.filter((d) => !d.leaving && d.type in ROLE_ORDER).sort((a, b) => a.id - b.id);
  if (stance === 'carry') {
    const slots = { bumper: 0, leaper: 0 };
    for (const d of active) {
      if (d.type === 'leaper') {
        const a = sideStep(slots.leaper++) * R.rimSpread * DEG;
        const c = Math.cos(a);
        const s = Math.sin(a);
        posts.set(d.id, { x: H.x + (ux * c - uy * s) * R.rimPost, y: H.y + (ux * s + uy * c) * R.rimPost });
      } else if (d.type === 'bumper') {
        const off = sideStep(slots.bumper++) * R.laneSpread;
        posts.set(d.id, { x: H.x + ux * R.laneAt * L + px * off, y: H.y + uy * R.laneAt * L + py * off });
      } else {
        posts.set(d.id, { x: p.x + ux * R.trapBack, y: p.y + uy * R.trapBack });
      }
    }
  } else {
    const ring = active.slice().sort((a, b) => ROLE_ORDER[a.type] - ROLE_ORDER[b.type] || a.id - b.id);
    const a0 = Math.atan2(uy, ux);
    ring.forEach((d, i) => {
      const a = a0 + (i / ring.length) * Math.PI * 2;
      posts.set(d.id, { x: H.x + Math.cos(a) * R.zoneRing, y: H.y + Math.sin(a) * R.zoneRing });
    });
  }
  keepApart(W, posts, px, py);
  return posts;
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

// At least postGap between any two posts: push overlapping pairs apart (coincident ones sideways to H->P).
function keepApart(W, posts, px, py) {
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

// Each step, before the defenders move: the stance, and every post.
export function updateDefence(W) {
  const D = W.defence;
  if (!riftOn(W)) {
    D.posts.clear();
    D.stance = 'zone';
    D.pending = null;
    return;
  }
  const want = W.chain.length > 0 ? 'carry' : 'zone';
  if (want === D.stance) D.pending = null;
  else if (D.pending !== want) {
    D.pending = want;
    D.t = W.rules.rift.react;
  } else {
    D.t -= W.dt;
    if (D.t <= 0) {
      D.stance = want;
      D.pending = null;
      if (want === 'carry') setDefence(W);
    }
  }
  D.posts = postsFor(W, D.stance);
}

// The defence sets: a whistle (the event), and a small hop from every idle defender on the ground.
function setDefence(W) {
  W.emit({ type: 'defenceSet', x: W.player.x, y: W.player.y });
  const hop = W.rules.rift.setHop;
  for (const d of W.defenders) {
    if (d.leaving || d.latched || d.dizzy > 0 || d.loot !== null) continue;
    if (d.st !== 'stalk' && d.st !== 'prowl') continue;
    if (d.z >= d.r + W.rules.groundSteerHeight) continue;
    d.vz = hop;
    d.yaw = Math.atan2(W.player.y - d.y, W.player.x - d.x);
    W.physics.setVel(d.body, d.vx, d.vy, d.vz);
  }
}

// Defender d's post, or null (no Rift rules, a grabber, or leaving).
export const postOf = (W, d) => W.defence.posts.get(d.id) ?? null;

// Whether the defence is in its zone (empty-handed) stance under Rift rules: grabbers race for ground spheres.
export const inZone = (W) => riftOn(W) && W.defence.stance === 'zone';

// Steer to a post at speed, slowing as it arrives (rules.rift.arrive), so it settles on the spot.
export function steerToPost(W, d, q, speed, grip) {
  const m = Math.hypot(q.x - d.x, q.y - d.y);
  return steer(W, d, q.x, q.y, speed * Math.min(1, m / W.rules.rift.arrive), grip);
}

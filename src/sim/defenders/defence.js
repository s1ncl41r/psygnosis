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
// - zone: shielders, bumpers, Leapers and huggers evenly on a ring zoneRing round H, the first slot facing P.
//   (WO24) Shielders take lanes like bumpers in the carry defence. Spitters, splitters and swarms take no posts.
// Posts are kept inside the court (the defender's radius plus postEdge) and at least postGap apart.
// W.defence: { stance, pending, t, posts: Map(id -> { x, y }) }. Empty (no posts) without Rift rules.
// (WO19) On the pitch the team's formation gives the posts instead (formation.js): homes, and the goal's last stand.
// The post maths is in posts.js.

import { riftOn } from '../owned.js';
import { steer } from './common.js';
import { carryPosts, lineFrame, setHop, settlePosts } from './posts.js';
import { pitchPosts, updateFormation } from './formation.js';

// (WO24) The shielder comes first, so in the zone it takes the ring slot facing the player: between you and the
// hole. In the carry defence it takes a lane like a bumper (posts.js).
const ROLE_ORDER = { shielder: 0, bumper: 1, leaper: 2, hugger: 3 };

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

function postsFor(W, stance) {
  // (WO19) The pitch: the team's formation.
  if (W.mode === 'pitch') return pitchPosts(W);
  const R = W.rules.rift;
  const p = W.player;
  const H = defendedHole(W);
  const posts = new Map();
  // (WO25) In the arena bumpers hunt (rules.arena.bumpersHunt): no post, so they stalk and wind up within windupRange.
  const hunt = W.mode === 'arena' && W.rules.arena.bumpersHunt;
  const active = W.defenders.filter((d) => !d.leaving && d.type in ROLE_ORDER && !(hunt && d.type === 'bumper')).sort((a, b) => a.id - b.id);
  let f;
  if (stance === 'carry') {
    f = carryPosts(W, active, H, p, posts);
  } else {
    f = lineFrame(H, p);
    const ring = active.slice().sort((a, b) => ROLE_ORDER[a.type] - ROLE_ORDER[b.type] || a.id - b.id);
    const a0 = Math.atan2(f.uy, f.ux);
    ring.forEach((d, i) => {
      const a = a0 + (i / ring.length) * Math.PI * 2;
      posts.set(d.id, { x: H.x + Math.cos(a) * R.zoneRing, y: H.y + Math.sin(a) * R.zoneRing });
    });
  }
  settlePosts(W, posts, f.px, f.py);
  return posts;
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
  // (WO19) The pitch: which lines are beaten (their defenders drop back to the goal), before the posts.
  if (W.mode === 'pitch') updateFormation(W, D.stance);
  D.posts = postsFor(W, D.stance);
}

// The defence sets: a whistle (the event), and a small hop from every idle defender on the ground.
function setDefence(W) {
  W.emit({ type: 'defenceSet', x: W.player.x, y: W.player.y });
  for (const d of W.defenders) setHop(W, d);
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

// The pitch's formations (WO19): a team's defenders each have a role and a home (src/tuning/teams.js), and the
// defence layer (defence.js) asks here for their posts instead of the round court's zone and carry defence.
//
// Defender fields (set by src/sim/match.js when the team is placed):
//   home: { x, y } (a line defender's spot), or null (a goal defender, or one added by hand);
//   line: the index of its line in the team, or -1; goal: whether it defends the goal; beaten: see below.
//
// - Holding: a line defender's post is its home. Its own triggers fire from there: a bumper winds up when the
//   player comes within rift.laneGuard of its home (WO18's rule), a Leaper coils at a grounded player within its
//   coilRange, a hugger goes for you within rift.trapClose, a grabber presses a carrier within pitch.pressRange of
//   its home (grabber.js).
// - Beaten: while the defence is in its carry stance and the player is pitch.passBy past its line, a line defender
//   drops back to defend the goal (with the set-hop, so you see it turn). It stays beaten until the player is
//   empty-handed, then returns home.
// - The goal's last stand: goal defenders and beaten ones take the WO17 carry posts round the goal (Leapers on
//   the rim, bumpers in lanes, huggers trapping; grabbers get no post and chase the carrier), against the
//   player's line to the goal cut to pitch.goalWatch. Goal defenders first, so they keep the middle lane and the
//   first rim spot; huggers trap behind that cut point if they defend the goal, behind the real player if beaten.
// - rift.zoneRing is not used here: homes replace the zone.

import { carryPosts, setHop, settlePosts } from './posts.js';

// The player's line to the goal H, cut to rules.pitch.goalWatch long.
function watchPoint(W, H) {
  const p = W.player;
  const g = W.rules.pitch.goalWatch;
  const dx = p.x - H.x;
  const dy = p.y - H.y;
  const L = Math.hypot(dx, dy);
  const k = L > g ? g / L : 1;
  return { x: H.x + dx * k, y: H.y + dy * k };
}

// Every post on the pitch: holding defenders at home; the goal's last stand round the goal.
export function pitchPosts(W) {
  const H = W.holes[0];
  const p = W.player;
  const posts = new Map();
  const stand = [];
  for (const d of W.defenders) {
    if (d.leaving || (!d.home && !d.goal)) continue;
    if (d.goal || d.beaten) {
      if (d.type !== 'grabber') stand.push(d);
      continue;
    }
    posts.set(d.id, { x: d.home.x, y: d.home.y });
  }
  stand.sort((a, b) => Number(b.goal) - Number(a.goal) || a.id - b.id);
  const watch = watchPoint(W, H);
  const f = carryPosts(W, stand, H, watch, posts, (d) => (d.goal ? watch : p));
  settlePosts(W, posts, f.px, f.py);
  return posts;
}

// Each step on the pitch, before the posts: which lines are beaten, and the "Through!" word (once per line per
// trip, the moment a carrying player is passBy past it). stance: the defence's stance now ('carry' or 'zone').
export function updateFormation(W, stance) {
  const M = W.match;
  if (!M) return;
  const P = W.rules.pitch;
  const p = W.player;
  if (W.chain.length > 0 && M.phase === 'play') {
    M.lines.forEach((x, i) => {
      if (M.passed.includes(i) || p.x <= x + P.passBy) return;
      M.passed.push(i);
      W.emit({ type: 'lineBeaten', line: i, x: p.x, y: p.y, z: p.z + p.radius });
    });
  }
  for (const d of W.defenders) {
    if (!d.home || d.goal) continue;
    if (stance !== 'carry') d.beaten = false;
    else if (!d.beaten && p.x > d.home.x + P.passBy) {
      d.beaten = true;
      setHop(W, d);
    }
  }
}

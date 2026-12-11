// A match on the pitch (WO19, mode 'pitch'): a one-way attack against one team of the ladder (src/tuning/teams.js).
// You start at the far left and attack; the team only defends. A match is several trips: get spheres to the goal,
// bank or dunk them, and the trip ends; after rules.pitch.tripPause the next trip starts from the start. The match
// ends when its clock or your health runs out. Rift rules are always on here (src/sim/owned.js).
//
// W.match: { team, lines, trip, score, tripValue, best, timeLeft, phase, resetT, tripT, passed, trips }.
//   phase: 'intro' (the team card is up; the world is set but stands still) -> 'play' -> 'reset' (a trip ended;
//   tripPause) -> 'play' ... -> 'over'. The clock only runs in 'play'.
//   lines: the x of each of the team's lines; passed: the lines a carrying player has got past this trip (for the
//   "Through!" word); trips: each trip's record { n, value, dunk, seconds }; best: the best trip's value.
// W.team: the team's tuning (a live reference, so the tuning panel's target and speed sliders work at once).
//
// Events: matchStart { team }, tripEnd { trip, value, n, dunk }, tripStart { trip }, tick { left }, buzzer,
// matchOver { score, target, beaten, medal, why: 'clock' | 'health' }, medal { medal, i } (one per medal earned,
// bronze first), lineBeaten { line } (formation.js), vanish / popIn (defenders popping out and back in at a reset).

import { removeBlock, spawnBlock } from './loot.js';
import { removeDefender, spawnDefender } from './defenders/index.js';
import { pitchPosts } from './defenders/formation.js';

export const MEDALS = ['bronze', 'silver', 'gold'];

// The scores for each medal on a team with this target.
export function medalScores(rules, target) {
  const M = rules.teamsMedals;
  return { bronze: target, silver: target * M.silver, gold: target * M.gold };
}

// The best medal a score earns against a target, or null (not beaten).
export function medalFor(rules, score, target) {
  const s = medalScores(rules, target);
  let best = null;
  for (const m of MEDALS) if (score >= s[m] - 1e-9) best = m;
  return best;
}

export function newMatch(rules, team) {
  return {
    team: team.id,
    lines: team.lines.map((l) => l.x),
    trip: 1,
    score: 0,
    tripValue: 0,
    best: 0,
    timeLeft: rules.pitch.time,
    phase: 'intro',
    resetT: 0,
    tripT: 0,
    passed: [],
    trips: [],
  };
}

// Put a defender somewhere, standing still.
function moveDefender(W, d, x, y) {
  W.physics.setPos(d.body, x, y, d.z);
  W.physics.setVel(d.body, 0, 0, 0);
  d.x = d.prevX = x;
  d.y = d.prevY = y;
  d.vx = d.vy = d.vz = 0;
}

// The team takes the pitch: each line's defenders at their homes, the goal's defenders on their posts round the
// goal (worked out from where the player stands now). pop: each one pops in (a trip's reset).
export function placeTeam(W, pop = false) {
  const team = W.team;
  team.lines.forEach((line, i) => {
    for (const s of line.slots) {
      const d = spawnDefender(W, s.type, [line.x, s.y]);
      if (d) Object.assign(d, { home: { x: line.x, y: s.y }, line: i, goal: false, beaten: false });
    }
  });
  const G = W.rules.pitch.goal;
  for (const type of team.goal) {
    const d = spawnDefender(W, type, [G.x, G.y]);
    if (d) Object.assign(d, { home: null, line: -1, goal: true, beaten: false });
  }
  const posts = pitchPosts(W);
  for (const d of W.defenders) {
    const q = d.goal ? posts.get(d.id) : null;
    if (q) moveDefender(W, d, q.x, q.y);
    if (pop) W.emit({ type: 'popIn', id: d.id, x: d.x, y: d.y, z: d.z });
  }
}

// A fresh scatter of spheres for a trip.
export function scatterLoot(W) {
  for (let i = 0; i < W.rules.pitch.loot.count; i++) spawnBlock(W);
}

// The confirm on the team card: the match starts.
export function startMatch(W) {
  const M = W.match;
  if (!M || M.phase !== 'intro') {
    W.emit({ type: 'denied', action: 'matchStart' });
    return;
  }
  M.phase = 'play';
  W.emit({ type: 'matchStart', team: M.team });
}

// A bank or dunk at the goal ends the trip (called from src/sim/bank.js, after the bank itself).
export function matchOnBank(W, n, value, dunk) {
  const M = W.match;
  if (!M || M.phase !== 'play') return;
  const v = Math.round(value * 10) / 10;
  M.score = Math.round((M.score + v) * 10) / 10;
  M.tripValue = v;
  M.best = Math.max(M.best, v);
  M.trips.push({ n, value: v, dunk, seconds: Math.round(M.tripT * 10) / 10 });
  M.phase = 'reset';
  M.resetT = W.rules.pitch.tripPause;
  W.stats.trips = M.trips.length;
  W.stats.bestTrip = M.best;
  W.emit({ type: 'tripEnd', trip: M.trip, value: v, n, dunk, x: W.player.x, y: W.player.y });
}

// The next trip: the player back at the start, every sphere gone and a fresh scatter, every defender popped back to
// its home with its state reset (they are taken off and put back), the defence back to its empty-handed stance.
// Pickups on the pitch stay.
function nextTrip(W) {
  const M = W.match;
  for (const d of W.defenders.slice()) {
    W.emit({ type: 'vanish', what: 'defender', x: d.x, y: d.y, z: d.z });
    removeDefender(W, d);
  }
  for (const b of W.blocks.slice()) removeBlock(W, b);
  W.chain.length = 0;
  W.respawn.length = 0;
  W.hitStopSteps = 0;
  W.resetPlayer(W);
  Object.assign(W.defence, { stance: 'zone', pending: null, t: 0 });
  W.defence.posts.clear();
  if (W.options.scene !== 'empty') {
    placeTeam(W, true);
    scatterLoot(W);
  }
  M.trip++;
  M.tripT = 0;
  M.passed = [];
  M.phase = 'play';
  W.emit({ type: 'tripStart', trip: M.trip });
}

// The match is over: by the clock or by health. Spheres still carried count for nothing.
export function endMatch(W, why) {
  const M = W.match;
  if (!M || M.phase === 'over') return;
  const target = W.team.target;
  const medal = medalFor(W.rules, M.score, target);
  const beaten = medal !== null;
  M.phase = 'over';
  W.over = true;
  const s = W.stats;
  Object.assign(s, { medal, matchEnd: why, matchScore: M.score, matchTarget: target, trips: M.trips.length, bestTrip: M.best });
  W.emit({ type: 'matchOver', team: M.team, score: M.score, target, beaten, medal, why });
  // One chime per medal earned, bronze to gold.
  if (medal) MEDALS.slice(0, MEDALS.indexOf(medal) + 1).forEach((m, i) => W.emit({ type: 'medal', medal: m, i }));
}

// Each step of the match that the world steps (not the intro): the clock, its warning ticks, the end of a reset.
export function updateMatch(W) {
  const M = W.match;
  if (M.phase === 'reset') {
    M.resetT -= W.dt;
    if (M.resetT <= 0) nextTrip(W);
    return;
  }
  if (M.phase !== 'play') return;
  const P = W.rules.pitch;
  const before = Math.ceil(M.timeLeft);
  M.timeLeft -= W.dt;
  M.tripT += W.dt;
  // A whole number of steps leaves a rounding crumb; anything under a millionth of a step is zero.
  if (M.timeLeft < W.dt * 1e-6) M.timeLeft = 0;
  const after = Math.ceil(M.timeLeft);
  if (after < before && after > 0 && after <= P.warnAt) W.emit({ type: 'tick', left: after });
  if (M.timeLeft > 0) return;
  W.emit({ type: 'buzzer', carried: W.chain.length, x: W.player.x, y: W.player.y });
  endMatch(W, 'clock');
}

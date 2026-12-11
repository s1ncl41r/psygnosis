// A match on the pitch (WO19, mode 'pitch'): a one-way attack against one team of the ladder (src/tuning/teams.js).
// You start at the far left and attack; the team only defends. Rift rules are always on here (src/sim/owned.js).
//
// Two kinds of match, fixed when the match is made (rules.sudden.on then):
// - (WO20) Three touches, one score (M.sudden): any bank or dunk with at least one sphere wins; the medal is by
//   load (bronze for any score, silver for a dunk of team.silver spheres, gold for team.gold). Every touch from a
//   defender hurts unless you're attacking (src/sim/contacts.js); the third is "out", and after
//   rules.sudden.outPause a new attempt starts at once, full and the same as the first (the same scatter of
//   spheres, seeded from the team's id; the same homes). No clock: a timer counts up from the attempt's start.
//   The restart action does the same reset at any time. The team's `sudden` layout.
// - (WO19, shelved behind #trips) Trips and a clock: a bank or dunk ends the trip and adds its value; after
//   rules.pitch.tripPause the next trip starts from the start. The match ends when its clock or your health runs
//   out. The team's `trips` layout.
//
// W.match: { team, sudden, lines, trip, score, tripValue, best, timeLeft, phase, resetT, tripT, passed, trips,
//            attempt, time, touches, outT, loadMedal }.
//   phase: 'intro' (the team card is up; the world is set but stands still) -> 'play' -> 'reset' (WO19: a trip
//   ended; tripPause) or 'out' (WO20: the third touch; outPause) -> 'play' ... -> 'over'. Clocks only run in 'play'.
//   lines: the x of each of the team's lines; passed: the lines a carrying player has got past this trip (for the
//   "Through!" word); trips: each trip's record { n, value, dunk, seconds }; best: the best trip's value.
//   (WO20) attempt: this attempt's number (from 1); time: seconds into it; touches: touches taken in it;
//   outT: seconds left of the out pause; loadMedal: the medal the carried load is worth now (null, silver, gold).
// W.team: the team's tuning (a live reference, so the tuning panel's sliders work at once).
//
// Events: matchStart { team }, tripEnd { trip, value, n, dunk }, tripStart { trip }, tick { left }, buzzer,
// matchOver { team, beaten, medal, ... } (WO19: score, target, why: 'clock' | 'health'; WO20: n, dunk, time,
// attempts, touches), medal { medal, i } (one per medal earned, bronze first), lineBeaten { line }
// (formation.js), vanish / popIn (defenders popping out and back in at a reset), (WO20) out { by, kind, carried },
// retry { attempt }, medalLoad { medal, n } (the carried load reaches a medal's load).

import { makeRng } from '../rng.js';
import { removeBlock, spawnBlock } from './loot.js';
import { removeDefender, spawnDefender } from './defenders/index.js';
import { pitchPosts } from './defenders/formation.js';
import { clearPickups } from './pickups.js';
import { hitStop } from './actions.js';

export const MEDALS = ['bronze', 'silver', 'gold'];

// (WO20) The medal a winning score earns: any score is bronze; a dunk of the team's silver or gold load is silver
// or gold. A walk-in, however big, is bronze.
export function medalForLoad(team, n, dunk) {
  if (n < 1) return null;
  if (dunk && n >= team.gold) return 'gold';
  if (dunk && n >= team.silver) return 'silver';
  return 'bronze';
}

// (WO20) The medal the carried load would earn as a dunk: null below silver.
function loadMedal(team, n) {
  if (n >= team.gold) return 'gold';
  if (n >= team.silver) return 'silver';
  return null;
}

// (WO19) The scores for each medal on a team with this target (the trips match).
export function medalScores(rules, target) {
  const M = rules.teamsMedals;
  return { bronze: target, silver: target * M.silver, gold: target * M.gold };
}

// (WO19) The best medal a score earns against a target, or null (not beaten).
export function medalFor(rules, score, target) {
  const s = medalScores(rules, target);
  let best = null;
  for (const m of MEDALS) if (score >= s[m] - 1e-9) best = m;
  return best;
}

// The team's layout for this kind of match: (WO20) `sudden`, or (WO19) `trips`.
export const layoutOf = (team, sudden) => (sudden ? team.sudden : team.trips);

export function newMatch(rules, team) {
  const sudden = !!rules.sudden?.on;
  return {
    team: team.id,
    sudden,
    lines: layoutOf(team, sudden).lines.map((l) => l.x),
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
    attempt: 1,
    time: 0,
    touches: 0,
    outT: 0,
    loadMedal: null,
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
// goal (worked out from where the player stands now). pop: each one pops in (a trip's or attempt's reset).
export function placeTeam(W, pop = false) {
  const layout = layoutOf(W.team, W.match.sudden);
  layout.lines.forEach((line, i) => {
    for (const s of line.slots) {
      const d = spawnDefender(W, s.type, [line.x, s.y]);
      if (d) Object.assign(d, { home: { x: line.x, y: s.y }, line: i, goal: false, beaten: false });
    }
  });
  const G = W.rules.pitch.goal;
  for (const type of layout.goal) {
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

// A fresh scatter of spheres for a trip or an attempt. (WO20) Three touches: the loot stream starts again from
// the team's id, so every attempt at a team has the same spheres in the same places.
export function scatterLoot(W) {
  if (W.match.sudden) W.rngLoot = makeRng(`loot:${W.team.id}`);
  const L = W.match.sudden ? W.rules.sudden.loot : W.rules.pitch.loot;
  for (let i = 0; i < L.count; i++) spawnBlock(W);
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

// One chime per medal earned, bronze up to this one.
function chimes(W, medal) {
  if (medal) MEDALS.slice(0, MEDALS.indexOf(medal) + 1).forEach((m, i) => W.emit({ type: 'medal', medal: m, i }));
}

// (WO20) A score at the goal wins: the medal by load. The spheres in it are kept (the ladder adds them up).
function win(W, n, dunk) {
  const M = W.match;
  const medal = medalForLoad(W.team, n, dunk);
  const time = Math.round(M.time * 10) / 10;
  M.phase = 'over';
  W.over = true;
  Object.assign(W.stats, { medal, matchEnd: 'score', attempts: M.attempt, winLoad: n, winDunk: dunk, winTime: time, winTouches: M.touches });
  W.emit({ type: 'matchOver', team: M.team, beaten: true, medal, n, dunk, time, attempts: M.attempt, touches: M.touches });
  chimes(W, medal);
}

// A bank or dunk at the goal (called from src/sim/bank.js, after the bank itself): (WO20) wins, or (WO19) ends
// the trip.
export function matchOnBank(W, n, value, dunk) {
  const M = W.match;
  if (!M || M.phase !== 'play') return;
  if (M.sudden) {
    win(W, n, dunk);
    return;
  }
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

// The court back to the start: the player at the start, every sphere gone and a fresh scatter, every defender
// popped back to its home with its state reset (they are taken off and put back), the defence back to its
// empty-handed stance.
function resetCourt(W) {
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
  W.match.passed = [];
}

// (WO19) The next trip. Pickups on the pitch stay.
function nextTrip(W) {
  const M = W.match;
  resetCourt(W);
  M.trip++;
  M.tripT = 0;
  M.phase = 'play';
  W.emit({ type: 'tripStart', trip: M.trip });
}

// (WO20) A new attempt, at once: the court reset as for a trip, health full, pickups and their effects gone (so
// every attempt starts the same), and the attempt counted.
export function nextAttempt(W) {
  const M = W.match;
  resetCourt(W);
  clearPickups(W);
  W.hp = W.maxHp = W.rules.sudden.hits;
  M.attempt++;
  M.time = 0;
  M.touches = 0;
  M.outT = 0;
  M.loadMedal = null;
  M.phase = 'play';
  W.stats.attempts = M.attempt;
  W.emit({ type: 'retry', attempt: M.attempt });
}

// (WO20) A touch on the pitch (src/sim/actions.js, after its cost): counted, by type.
export function matchOnTouch(W, d) {
  const M = W.match;
  if (!M?.sudden) return;
  M.touches++;
  const kind = d?.type ?? 'other';
  W.stats.touchedBy[kind] = (W.stats.touchedBy[kind] ?? 0) + 1;
}

// (WO20) The third touch: out. A freeze of rules.sudden.outPause (its hit-stop counts inside it), then the retry.
export function matchOut(W, d, carried) {
  const M = W.match;
  if (!M || M.phase !== 'play') return;
  M.phase = 'out';
  M.outT = W.rules.sudden.outPause;
  W.stats.outs++;
  hitStop(W, W.feel.hitStop.out);
  W.emit({ type: 'out', by: d?.id ?? null, kind: d?.type ?? null, carried, x: W.player.x, y: W.player.y, z: W.player.z });
}

// (WO20) The restart action: a new attempt at once (it counts as one). Only while an attempt is under way.
export function matchRestart(W) {
  const M = W.match;
  if (!M?.sudden || (M.phase !== 'play' && M.phase !== 'out')) return;
  nextAttempt(W);
}

// (WO19) The match is over: by the clock or by health. Spheres still carried count for nothing.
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
  chimes(W, medal);
}

// (WO20) Each step of hit-stop: the out pause runs through it, so the retry comes outPause after the out.
export function matchFrozenStep(W) {
  if (W.match?.phase === 'out') W.match.outT -= W.dt;
}

// Each step of the match that the world steps (not the intro): the clock or timer, the clock's warning ticks, the
// end of a reset or an out, the carried load reaching a medal's load.
export function updateMatch(W) {
  const M = W.match;
  if (M.phase === 'out') {
    M.outT -= W.dt;
    if (M.outT <= 0) nextAttempt(W);
    return;
  }
  if (M.phase === 'reset') {
    M.resetT -= W.dt;
    if (M.resetT <= 0) nextTrip(W);
    return;
  }
  if (M.phase !== 'play') return;
  if (M.sudden) {
    M.time += W.dt;
    const n = W.chain.length;
    const now = loadMedal(W.team, n);
    if (now && MEDALS.indexOf(now) > MEDALS.indexOf(M.loadMedal)) W.emit({ type: 'medalLoad', medal: now, n, x: W.player.x, y: W.player.y });
    M.loadMedal = now;
    return;
  }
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

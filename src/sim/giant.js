// The giant (WO14): a vast, temperamental being beyond the far rim who owns the creatures and runs the games.
// The player is his favourite. This is what he feels and does, as plain data and rules; the renderer
// (src/render/giant/) only shows it. Randomness comes from his own seeded stream (W.rngGiant).
//
// Mood: temper runs from -1 (delighted) through 0 (calm) to +1 (furious). Style, banks and a tall stack please
// him; hits, steals, blocks lost at the buzzer and boredom (no bank for a while) sour him; it drifts back to 0.
// Acts, one at a time, each after a cooldown: delighted, he drops a gift of blocks near the player; furious, he
// slams his fist where the player is; bored (and neither), he meddles, dropping a defender onto the court.
// Every act starts with a scheme: shifty eyes for rules.giant.schemeLead seconds (his tell), then the act.
// He also decides which reactions to show (a nod for a bank, a wince or a laugh for a hit...), as
// { type: 'giantReact', react } events, so the renderer and sound only listen.
//
// W.giant: { temper, dull (seconds since a bank), bored, act, cooldown, ... }. act: null, or
// { kind, phase: 'scheme' | 'act' | 'after', startTick (when the act proper started), t (seconds into it),
// schemeLeft, x, y (its spot; a slam's follows the player until it locks), done, forced }.

import { insideBy, randomSpot } from './court.js';
import { spawnBlock } from './loot.js';
import { spawnDefender } from './defenders/index.js';
import { hurt, wave } from './actions.js';

export const GIANT_ACTS = ['gift', 'meddle', 'slam'];

export function newGiant() {
  return {
    temper: 0,
    dull: 0,
    bored: false,
    act: null,
    cooldown: 0,
    // Whether he acts on his own (a check's empty court starts without; setGiant turns it on).
    auto: true,
    // Reaction bookkeeping: whether the stack was tall last step, the closest each charging bumper has come
    // (between surfaces, by id), and whether he has shown he's sad that the run is over.
    tall: false,
    near: {},
    sad: false,
  };
}

const clampTemper = (g) => { g.temper = Math.max(-1, Math.min(1, g.temper)); };
const react = (W, name) => W.emit({ type: 'giantReact', react: name });

// A seeded spot `range` [near, far] from the player, inside the court; avoidHoles: not in or near a hole.
function spotNear(W, range, avoidHoles) {
  const G = W.rules.giant;
  const rng = W.rngGiant;
  const p = W.player;
  for (let i = 0; i < G.spotTries; i++) {
    const a = rng.range(0, Math.PI * 2);
    const d = rng.range(range[0], range[1]);
    const x = p.x + Math.cos(a) * d;
    const y = p.y + Math.sin(a) * d;
    if (insideBy(W.court, x, y) < G.spotMargin) continue;
    if (avoidHoles && W.holes.some((h) => Math.hypot(x - h.x, y - h.y) < h.r + G.spotMargin)) continue;
    return [x, y];
  }
  return randomSpot(W.court, rng, G.spotMargin);
}

// Start an act: the scheme first (his tell), then the act proper. forced: a sandbox button (skips the cooldown).
export function startScheme(W, kind, forced = false) {
  const G = W.rules.giant;
  W.giant.act = { kind, phase: 'scheme', startTick: null, t: 0, schemeLeft: G.schemeLead, x: W.player.x, y: W.player.y, done: false, forced };
  W.emit({ type: 'giantScheme', kind });
}

// The sandbox's buttons: force an act now (still with its scheme and tell). Denied while one runs or he's off.
export function forceAct(W, kind) {
  if (W.rules.giant.shelved || !W.rules.giant.enabled || W.giant.act || !GIANT_ACTS.includes(kind)) {
    W.emit({ type: 'denied', action: 'giant', kind });
    return false;
  }
  startScheme(W, kind, true);
  return true;
}

function endAct(W) {
  W.giant.act = null;
  W.giant.cooldown = W.rules.giant.actCooldown;
}

// The act proper begins: choose its spot.
function beginAct(W) {
  const G = W.rules.giant;
  const a = W.giant.act;
  a.phase = 'act';
  a.startTick = W.tick;
  a.t = 0;
  const p = W.player;
  if (a.kind === 'gift') [a.x, a.y] = spotNear(W, G.giftDistance, true);
  else if (a.kind === 'meddle') [a.x, a.y] = spotNear(W, G.meddleDistance, false);
  else [a.x, a.y] = [p.x, p.y];
  W.emit({ type: 'giantAct', kind: a.kind, x: a.x, y: a.y });
}

function gift(W, a) {
  const G = W.rules.giant;
  const rng = W.rngGiant;
  let n = 0;
  for (let i = 0; i < G.giftBlocks; i++) {
    const s = G.giftSpread;
    const at = [a.x + rng.range(-s, s), a.y + rng.range(-s, s), rng.range(G.giftDropHeight[0], G.giftDropHeight[1])];
    if (spawnBlock(W, at)) n++;
  }
  W.giant.temper += G.giftVent;
  W.stats.giantGifts++;
  W.emit({ type: 'giantGift', x: a.x, y: a.y, n });
}

function meddle(W, a) {
  const G = W.rules.giant;
  const d = spawnDefender(W, undefined, [a.x, a.y]);
  if (d) {
    const z = d.r + G.meddleDropHeight;
    W.physics.setPos(d.body, a.x, a.y, z);
    d.z = d.prevZ = z;
  }
  W.giant.temper += G.meddleVent;
  W.stats.giantMeddles++;
  W.emit({ type: 'giantDrop', kind: d ? d.type : null, x: a.x, y: a.y });
}

function slam(W, a) {
  const G = W.rules.giant;
  const p = W.player;
  const hit = Math.hypot(p.x - a.x, p.y - a.y) < G.slamRadius && p.safe <= 0;
  W.stats.giantSlams++;
  W.emit({ type: 'giantSlam', x: a.x, y: a.y, hit });
  // Defenders inside are dazed and thrown, loose blocks and props kicked outward (Magnet slam is the player's).
  wave(W, a.x, a.y, { radius: G.slamRadius, magnet: false, hitStop: W.feel.hitStop.giantSlam });
  if (hit) {
    W.stats.giantSlammed++;
    hurt(W, { id: 'giant', x: a.x, y: a.y }, { damage: G.slamDamage, knock: G.slamThrow, up: G.slamUp, why: 'giant' });
  }
  W.giant.temper += G.slamVent;
}

// One step of an act in progress.
function stepAct(W) {
  const G = W.rules.giant;
  const a = W.giant.act;
  const dt = W.dt;
  if (a.phase === 'scheme') {
    a.schemeLeft -= dt;
    if (a.schemeLeft <= 0) beginAct(W);
    return;
  }
  a.t += dt;
  if (a.kind === 'slam' && !a.done && a.t < G.slamAt - G.slamLockBefore) {
    // Re-aimed at the player each step until it locks.
    a.x = W.player.x;
    a.y = W.player.y;
    W.emit({ type: 'giantAim', x: a.x, y: a.y });
  }
  const at = { gift: G.giftDropAt, meddle: G.meddleDropAt, slam: G.slamAt }[a.kind];
  if (!a.done && a.t >= at) {
    a.done = true;
    a.phase = 'after';
    if (a.kind === 'gift') gift(W, a);
    else if (a.kind === 'meddle') meddle(W, a);
    else slam(W, a);
  }
  if (a.t >= G.actLength[a.kind]) endAct(W);
}

// What this step's events do to his mood, and the reactions they draw.
function feel(W, events) {
  const G = W.rules.giant;
  const g = W.giant;
  for (const e of events) {
    switch (e.type) {
      case 'style':
        g.temper -= G.styleDelight * e.value * e.n;
        if (e.move === 'dunk') react(W, 'grin');
        else if (e.move === 'slamDunk' || e.move === 'stompDunk') react(W, 'delight');
        break;
      case 'bank':
      case 'dunk':
        g.temper -= G.bankDelight;
        g.dull = 0;
        // In the loop a dunk's reaction waits for its style move; elsewhere there are no style moves.
        if (e.type === 'bank') react(W, 'nod');
        else if (!W.run) react(W, 'grin');
        if (e.streak === G.aweStreak) react(W, 'awe');
        break;
      case 'hit':
        g.temper += G.hitSour;
        delete g.near[e.by];
        if (e.by !== 'giant') react(W, g.temper > G.laughAbove ? 'laugh' : 'wince');
        break;
      case 'steal':
        g.temper += G.stealSour * (e.n ?? 1);
        react(W, 'skeptic');
        break;
      case 'lost':
        g.temper += G.lostSour;
        break;
      default:
        break;
    }
  }
}

// A charge that passes close without hitting draws a double take.
function watchCharges(W) {
  const G = W.rules.giant;
  const g = W.giant;
  const p = W.player;
  const seen = new Set();
  for (const d of W.defenders) {
    if (d.type !== 'bumper') continue;
    const key = String(d.id);
    if (d.st === 'charge') {
      seen.add(key);
      const gap = Math.hypot(d.x - p.x, d.y - p.y, d.z - (p.z + p.radius)) - d.r - p.radius;
      g.near[key] = Math.min(g.near[key] ?? Infinity, gap);
    }
  }
  for (const key of Object.keys(g.near)) {
    if (seen.has(key)) continue;
    if (g.near[key] <= G.nearMiss) react(W, 'doubletake');
    delete g.near[key];
  }
}

// Called at the end of every sim step with the events emitted during it. live: false between rounds (the buzzer
// and the home) and once the run is over: only the events count, no time passes and nothing new starts.
export function updateGiant(W, events, live) {
  const G = W.rules.giant;
  const g = W.giant;
  // (WO15) Shelved counts as switched off.
  if (G.shelved || !G.enabled) {
    g.act = null;
    return;
  }
  const wasFurious = g.temper >= G.furyAt;
  feel(W, events);
  if (live) {
    const dt = W.dt;
    g.dull += dt;
    g.bored = g.dull >= G.dullAfter;
    if (W.chain.length >= G.tallStack) g.temper -= G.tallDelight * dt;
    if (g.bored) g.temper += G.dullSour * dt;
    // Ease toward calm.
    const k = G.drift * dt;
    g.temper = Math.abs(g.temper) <= k ? 0 : g.temper - Math.sign(g.temper) * k;
    clampTemper(g);
    const tall = W.chain.length >= G.tallStack;
    if (tall && !g.tall) react(W, 'lean');
    g.tall = tall;
    watchCharges(W);
    g.cooldown = Math.max(0, g.cooldown - dt);
    if (g.act) stepAct(W);
    else maybeAct(W);
  } else if (W.run && W.run.phase !== 'play' && g.act) {
    // The round is over: an act in progress is called off.
    endAct(W);
  }
  clampTemper(g);
  if (!wasFurious && g.temper >= G.furyAt) W.emit({ type: 'giantFury' });
  if (W.over && !g.sad) {
    g.sad = true;
    react(W, 'sad');
  }
}

// His mood picks an act when he's free to act.
function maybeAct(W) {
  const G = W.rules.giant;
  const g = W.giant;
  if (!g.auto || g.cooldown > 0) return;
  if (W.run && W.run.roundT < G.firstActAfter) return;
  const kind = g.temper <= G.delightAt ? 'gift' : g.temper >= G.furyAt ? 'slam' : g.bored ? 'meddle' : null;
  if (kind) startScheme(W, kind);
}

// A new round: no act carries over, and his boredom starts again.
export function giantNewRound(W) {
  const g = W.giant;
  g.act = null;
  g.dull = 0;
  g.bored = false;
  g.near = {};
}

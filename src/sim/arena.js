// (WO24) The arena (endless): one big round court, one hole, spheres respawning, health and pickups. No rounds,
// target, pick, mutations or twists; the run ends when health runs out. Creatures join over time:
// - the roster (rules.arena.roster): each type joins the spawn pool at its `at` seconds (on: false keeps it out);
//   when one first appears, { type: 'newCreature', kind } (a word over it and a sting);
// - how many: base.start + 1 per base.every seconds, up to base.max, plus heat (one per blocksPerDefender carried)
//   up to heatMax, never past maxDefenders (a swarm counts as rules.swarm.slots);
// - which: drawn from the joined types with the defenders stream, weighted by rules.arena.weights.
// Scoring is by style (style.js). W.arena: { t, met: [types in the order first seen], pendingStyle }.

import { slotsUsed, defenderCap, spawnDefender } from './defenders/index.js';

export function newArena() {
  return { t: 0, met: [], pendingStyle: null };
}

// The base count now.
export function arenaBase(rules, t) {
  const B = rules.arena.base;
  return Math.min(B.max, B.start + Math.floor(t / B.every));
}

// The types in the spawn pool now: on, and joined by t.
export function arenaPool(rules, t) {
  return rules.arena.roster.filter((e) => e.on && e.at <= t).map((e) => e.type);
}

// A type drawn from the pool, weighted; a swarm only if its slots fit under the cap. null: nothing fits.
function draw(W, pool, room) {
  const w = W.rules.arena.weights;
  const fits = pool.filter((t) => (t === 'swarm' ? W.rules.swarm.slots : 1) <= room && (w[t] ?? 0) > 0);
  const total = fits.reduce((s, t) => s + w[t], 0);
  if (total <= 0) return null;
  let x = W.rngDefenders.range(0, total);
  for (const t of fits) {
    x -= w[t];
    if (x < 0) return t;
  }
  return fits[fits.length - 1];
}

// Each step while playing: the clock, and (spawn: not on a check's empty court) one arrival every heatCheckEvery
// seconds while under the count. (Nobody is sent away: the count only rises with time, and what heat brought in
// stays.)
export function updateArena(W, spawn = true) {
  const A = W.arena;
  const r = W.rules;
  A.t += W.dt;
  if (!spawn) return;
  W.heatTimer -= W.dt;
  if (W.heatTimer > 0) return;
  W.heatTimer = r.heatCheckEvery;
  const heat = Math.floor(W.chain.length / r.blocksPerDefender);
  const want = Math.min(defenderCap(W), Math.max(arenaBase(r, A.t), Math.min(r.arena.heatMax, arenaBase(r, A.t) + heat)));
  const used = slotsUsed(W, false);
  if (used >= want) return;
  const kind = draw(W, arenaPool(r, A.t), defenderCap(W) - slotsUsed(W));
  if (!kind) return;
  const d = spawnDefender(W, kind);
  if (!d) return;
  if (!A.met.includes(kind)) {
    A.met.push(kind);
    W.emit({ type: 'newCreature', kind, id: d.id, x: d.x, y: d.y, z: d.z });
  }
}

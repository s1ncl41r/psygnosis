// The pick (WO16): between rounds of the target loop, on the court. The court is empty (no defenders, no loot;
// holes and props stay) and the player can move, jump and dash. Orbs hover in an arc on the far side: one heal
// and rules.pick.mutations mutations drawn (rngShop) from the pool. Touch one to take it; the others shatter, and
// after rules.pick.after the next round starts (src/sim/round.js starts it: this file never imports round.js).
//
// Events: { type: 'orbsAppear', orbs, round }, { type: 'picked', item, round, x, y, z },
// { type: 'pickGone', item, x, y, z }. item 'heal' is the heal orb.

import { ownedCount } from './owned.js';

// Mutations that can be offered now: shop items not shelved from the pick and not at their limit.
export function mutationPool(W) {
  const S = W.rules.shop;
  return S.items.filter((id) => !S.shelved.includes(id) && (S[id].limit === null || ownedCount(W, id) < S[id].limit));
}

// Apply a mutation (as the timed loop's buy did, with no price).
function applyItem(W, id) {
  const item = W.rules.shop[id];
  W.run.owned[id] = ownedCount(W, id) + 1;
  if (item.maxHp) W.maxHp += item.maxHp;
  if (item.heal) W.hp = Math.min(W.maxHp, W.hp + item.heal);
}

// Lay out the orbs: n slots spread round the far side of the court from the player's start.
function slots(W, n) {
  const P = W.rules.pick;
  const [sx, sy] = W.rules.playerStart;
  const far = Math.atan2(-sy, -sx);
  const spread = (P.spread * Math.PI) / 180;
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = n === 1 ? far : far - spread / 2 + (spread * i) / (n - 1);
    out.push([Math.cos(a) * P.ring, Math.sin(a) * P.ring]);
  }
  return out;
}

// The pick opens: draw the mutations, place them and the heal (its slot drawn too).
export function openPick(W) {
  const run = W.run;
  const P = W.rules.pick;
  const rng = W.rngShop;
  const pool = mutationPool(W);
  const items = [];
  while (items.length < P.mutations && pool.length) items.push(pool.splice(rng.int(pool.length), 1)[0]);
  const n = items.length + 1;
  const healSlot = rng.int(n);
  const at = slots(W, n);
  run.orbs = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    const item = i === healSlot ? 'heal' : items[k++];
    run.orbs.push({ item, x: at[i][0], y: at[i][1], z: P.height });
  }
  run.phase = 'pick';
  run.pickT = 0;
  W.emit({ type: 'orbsAppear', round: run.round, orbs: run.orbs.map((o) => ({ ...o })), nextTwist: run.nextTwist });
}

function take(W, orb) {
  const run = W.run;
  const P = W.rules.pick;
  if (orb.item === 'heal') {
    W.hp = Math.min(W.maxHp, W.hp + P.heal);
    W.stats.heals++;
  } else applyItem(W, orb.item);
  W.stats.picks.push(orb.item);
  W.emit({ type: 'picked', item: orb.item, round: run.round, x: orb.x, y: orb.y, z: orb.z });
  for (const o of run.orbs) {
    if (o === orb) continue;
    if (o.item !== 'heal') W.stats.skipped.push(o.item);
    W.emit({ type: 'pickGone', item: o.item, x: o.x, y: o.y, z: o.z });
  }
  run.orbs = [];
  run.pickT = P.after;
}

// Each step of the pick. Returns true when it's time for the next round.
export function updatePick(W) {
  const run = W.run;
  if (run.orbs.length) {
    const p = W.player;
    const reach = W.rules.pick.radius + p.radius;
    // Touching an orb, on the ground or in the air: within reach across the court (any height).
    const orb = run.orbs.find((o) => Math.hypot(o.x - p.x, o.y - p.y) < reach);
    if (orb) take(W, orb);
    return false;
  }
  run.pickT -= W.dt;
  return run.pickT <= 0;
}

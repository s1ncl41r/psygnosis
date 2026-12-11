// The loop (mode 'run'). rules.loop picks which:
//
// 'target' (WO16): a round ends when the player banks its target (rules.target). Phases: 'play', 'clear' (the
// target is banked: defenders, spheres and pickups vanish; the player still moves; rules.target.clearPause),
// 'pick' (the pick on the court, src/sim/pick.js), then the next round. No timer. Death ends the run.
//
// 'timed' (WO8-WO9, shelved, #timed): timed rounds, the buzzer, a home between rounds, two currencies and the
// shop. Phases: 'play' (the timer counts down), 'buzzer' (time is up: the court stops and every carried block
// pops off, one at a time), 'home' (the shop is open; nothing on the court moves).
//
// Health carries over from round to round; loot and style are kept for the whole run.

import { findBlock, removeBlock, spawnBlock, spawnDecoy, stackSpot } from './loot.js';
import { removeDefender, spawnDefender } from './defenders/index.js';
import { addBuild, clearProps } from './props.js';
import { updateStyle } from './style.js';
import { ownedCount, owns, priceOf, rerollPrice, roundTime } from './owned.js';
import { makeHoles } from './holes.js';
import { addPal, removePal } from './pal.js';
import { giantNewRound } from './giant.js';
import { hitStop } from './actions.js';
import { openPick, updatePick } from './pick.js';
import { clearPickups } from './pickups.js';

export { owns };

// Defenders a round starts with.
export function startDefenders(rules, round) {
  const R = rules.round;
  return Math.min(R.maxStartDefenders, R.defenders + (round - 1) * R.defendersPerRound);
}

// (WO16) Round n's target: spheres to bank this round.
// (WO17) Under Rift rules the target is in bank value, from rules.rift.target.
export function targetFor(rules, n) {
  const T = rules.rift?.on ? rules.rift.target : rules.target;
  return Math.min(T.max, T.first + (n - 1) * T.perRound);
}

export function newRun(rules) {
  const target = rules.loop === 'target';
  return {
    // (WO16) Which loop this run plays: 'target' or the shelved 'timed'.
    loop: target ? 'target' : 'timed',
    round: 1,
    phase: 'play',
    // The timed loop's clock (null in the target loop).
    timeLeft: target ? null : rules.round.time,
    // (WO16) The target loop: this round's target and what's been banked toward it; the 'clear' pause; the
    // pick's orbs ({ item, x, y, z }) and the pause after one is taken.
    target: target ? targetFor(rules, 1) : null,
    banked: 0,
    clearT: 0,
    orbs: [],
    pickT: 0,
    // Seconds of play so far this round (the moving hole's clock).
    roundT: 0,
    wallet: { loot: 0, style: 0 },
    // Times each shop item was bought this run: { id: n }.
    owned: {},
    // What this round earned and lost (shown at home).
    roundLog: { loot: 0, style: 0, lost: 0, banks: 0 },
    // Buzzer phase: seconds to the next pop, then to the home.
    popT: 0,
    endT: 0,
    // A dunk waiting to see if a tackle press makes it a slam-dunk (src/sim/style.js).
    pendingStyle: null,
    // (WO9) This home visit's draft: the picks on offer, those already bought, and rerolls made this visit.
    offer: [],
    taken: [],
    rerolls: 0,
    // (WO9) Twists in force (they stack), and the one coming next round (shown at home), or null.
    twists: [],
    nextTwist: null,
  };
}

// (WO16) The target loop, each step it runs (play, clear and pick all step the court).
function updateTarget(W) {
  const run = W.run;
  if (run.phase === 'play') {
    run.roundT += W.dt;
    if (run.banked >= run.target) reachTarget(W);
  } else if (run.phase === 'clear') {
    run.clearT -= W.dt;
    if (run.clearT > 0) return;
    // A dunk's slam-dunk window closes before the pick.
    updateStyle(W, true);
    drawNextTwist(W);
    W.resetPlayer(W);
    openPick(W);
  } else if (run.phase === 'pick') {
    if (updatePick(W)) nextRound(W, W.resetPlayer);
  }
}

// (WO16) The bank that reaches the target ends the round at once: everything on the court but the holes, the
// props and Pal vanishes with a pop each, and after clearPause the pick opens.
function reachTarget(W) {
  const run = W.run;
  W.emit({ type: 'targetReached', round: run.round, banked: run.banked, target: run.target, x: W.player.x, y: W.player.y });
  run.phase = 'clear';
  run.clearT = W.rules.target.clearPause;
  for (const d of W.defenders.slice()) {
    W.emit({ type: 'vanish', what: 'defender', x: d.x, y: d.y, z: d.z });
    removeDefender(W, d);
  }
  for (const b of W.blocks.slice()) {
    if (b.body !== null) W.emit({ type: 'vanish', what: 'sphere', x: b.x, y: b.y, z: b.z });
    removeBlock(W, b);
  }
  W.chain.length = 0;
  W.respawn.length = 0;
  W.heatTimer = 0;
  clearPickups(W);
  hitStop(W, W.feel.hitStop.targetReached);
}

// During play: the timer, the warning ticks, and the buzzer. (WO16) The target loop has its own driver.
export function updateRound(W) {
  const run = W.run;
  if (run.loop === 'target') {
    updateTarget(W);
    return;
  }
  const R = W.rules.round;
  const before = Math.ceil(run.timeLeft);
  run.roundT += W.dt;
  run.timeLeft -= W.dt;
  // Sixty steps of 1/60 leave a rounding crumb; anything under a millionth of a step is zero.
  if (run.timeLeft < W.dt * 1e-6) run.timeLeft = 0;
  const after = Math.ceil(run.timeLeft);
  if (after < before && after > 0 && after <= R.warnAt) W.emit({ type: 'tick', left: after });
  if (run.timeLeft > 0) return;
  // A bank made before the buzzer still earns its style.
  updateStyle(W, true);
  run.phase = 'buzzer';
  run.popT = R.popFirst;
  run.endT = R.endPause;
  W.hitStopSteps = 0;
  W.emit({ type: 'buzzer', carried: W.chain.length, round: run.round, x: W.player.x, y: W.player.y });
}

// During the buzzer: every carried block pops off, top first, each with its own event; then the home opens.
export function updateBuzzer(W) {
  const run = W.run;
  const R = W.rules.round;
  if (W.chain.length) {
    run.popT -= W.dt;
    if (run.popT > 0) return;
    run.popT = R.popEvery;
    const i = W.chain.length - 1;
    const b = findBlock(W, W.chain[i]);
    const [x, y, z] = stackSpot(W, i);
    removeBlock(W, b);
    run.roundLog.lost++;
    W.stats.lostAtBuzzer++;
    W.emit({ type: 'lost', id: b.id, left: W.chain.length, x, y, z });
    return;
  }
  run.endT -= W.dt;
  if (run.endT > 0) return;
  run.phase = 'home';
  openHome(W);
  W.emit({ type: 'roundEnd', round: run.round, ...run.roundLog, offer: run.offer.slice(), nextTwist: run.nextTwist });
}

// --- The home (WO9): a draft of picks, a reroll, and the twist coming next round ---

// Items the draft can offer now: not the fixed slot, not bought as many times as they can be.
function draftPool(W) {
  const S = W.rules.shop;
  return S.items.filter((id) => id !== S.draft.fixed && (S[id].limit === null || ownedCount(W, id) < S[id].limit));
}

// Draw up to draft.offer picks (seeded), preferring items not in `avoid` (the set being rerolled away).
function drawOffer(W, avoid = []) {
  const rng = W.rngShop;
  const pool = draftPool(W);
  const fresh = pool.filter((id) => !avoid.includes(id));
  const rest = pool.filter((id) => avoid.includes(id));
  const out = [];
  for (const list of [fresh, rest]) {
    const left = list.slice();
    while (out.length < W.rules.shop.draft.offer && left.length) out.push(left.splice(rng.int(left.length), 1)[0]);
  }
  return out;
}

// Whether a twist is drawn for round n: from twists.firstRound, then every twists.every rounds.
function twistDue(rules, n) {
  const T = rules.twists;
  return n >= T.firstRound && (n - T.firstRound) % T.every === 0;
}

// The twist coming next round, if one is due (seeded). (WO16) The target loop leaves out twists.targetShelved.
function drawNextTwist(W) {
  const run = W.run;
  const T = W.rules.twists;
  run.nextTwist = null;
  if (!twistDue(W.rules, run.round + 1)) return;
  const shelved = run.loop === 'target' ? T.targetShelved : [];
  const left = T.pool.filter((id) => !run.twists.includes(id) && !shelved.includes(id));
  if (left.length) run.nextTwist = left[W.rngTwists.int(left.length)];
}

function openHome(W) {
  const run = W.run;
  run.offer = drawOffer(W);
  run.taken = [];
  run.rerolls = 0;
  drawNextTwist(W);
}

// Picks on offer that weren't bought are gone: counted as skipped.
function skipUnbought(W) {
  const run = W.run;
  for (const id of run.offer) if (!run.taken.includes(id)) W.stats.skipped.push(id);
}

// The 'reroll' command: spend style, draw a fresh set of picks.
export function reroll(W) {
  const run = W.run;
  const D = W.rules.shop.draft;
  let why = null;
  if (!run) why = 'unknown';
  else if (run.phase !== 'home') why = 'notHome';
  else if (run.wallet[D.rerollCurrency] < rerollPrice(W)) why = 'poor';
  if (why) {
    W.emit({ type: 'denied', action: 'reroll', why });
    return false;
  }
  const price = rerollPrice(W);
  run.wallet[D.rerollCurrency] -= price;
  skipUnbought(W);
  run.offer = drawOffer(W, run.offer);
  run.taken = [];
  run.rerolls++;
  W.stats.rerolls++;
  W.emit({ type: 'rerolled', price, offer: run.offer.slice() });
  return true;
}

// A loot bank adds to the wallet (the style comes from src/sim/style.js).
// value: (WO17) the bank's value toward the target (the sphere count without Rift rules).
export function lootOnBank(W, n, value = n) {
  if (!W.run) return;
  // (WO16) Toward this round's target (the target loop checks it at the end of the step). Kept to one decimal,
  // as the HUD shows it, so 0.25 x 4 counts as exactly 1.0.
  if (W.run.phase === 'play') W.run.banked = Math.round((W.run.banked + value) * 10) / 10;
  W.run.wallet.loot += n;
  W.run.roundLog.loot += n;
  W.run.roundLog.banks++;
  W.stats.lootEarned += n;
}

// Why an item can't be bought now, or null if it can.
export function cannotBuy(W, id) {
  const run = W.run;
  const item = W.rules.shop[id];
  if (!run || !item || !W.rules.shop.items.includes(id)) return 'unknown';
  if (run.phase !== 'home') return 'notHome';
  if (item.limit !== null && ownedCount(W, id) >= item.limit) return 'owned';
  // (WO9) Only the fixed slot and this visit's picks can be bought, each pick once.
  const fixed = id === W.rules.shop.draft.fixed;
  if (!fixed && !run.offer.includes(id)) return 'notOffered';
  if (!fixed && run.taken.includes(id)) return 'taken';
  if (id === 'patchUp' && W.hp >= W.maxHp) return 'full';
  if (run.wallet[item.currency] < priceOf(W, id)) return 'poor';
  return null;
}

// The 'buy' command: check, spend, apply.
export function buy(W, id) {
  const why = cannotBuy(W, id);
  if (why) {
    W.emit({ type: 'denied', action: 'buy', item: id, why });
    return false;
  }
  const item = W.rules.shop[id];
  const price = priceOf(W, id);
  W.run.wallet[item.currency] -= price;
  W.run.owned[id] = ownedCount(W, id) + 1;
  if (id !== W.rules.shop.draft.fixed) W.run.taken.push(id);
  if (item.maxHp) W.maxHp += item.maxHp;
  if (item.heal) W.hp = Math.min(W.maxHp, W.hp + item.heal);
  W.stats.bought.push(id);
  W.emit({ type: 'bought', item: id, currency: item.currency, price });
  return true;
}

// The 'nextRound' command (from the home), or (WO16) the end of the pick: a fresh court. resetPlayer: puts the
// player back at the start.
export function nextRound(W, resetPlayer) {
  const run = W.run;
  if (!run || run.phase !== (run.loop === 'target' ? 'pick' : 'home')) {
    W.emit({ type: 'denied', action: 'nextRound' });
    return;
  }
  for (const d of W.defenders.slice()) removeDefender(W, d);
  for (const q of W.pals.slice()) removePal(W, q);
  for (const b of W.blocks.slice()) removeBlock(W, b);
  W.chain.length = 0;
  W.respawn.length = 0;
  clearProps(W, true);
  skipUnbought(W);
  run.offer = [];
  run.taken = [];
  if (run.nextTwist) run.twists.push(run.nextTwist);
  run.nextTwist = null;
  run.round++;
  run.phase = 'play';
  if (run.loop === 'target') {
    run.target = targetFor(W.rules, run.round);
    W.stats.target = run.target;
    run.banked = 0;
    run.orbs = [];
  } else run.timeLeft = roundTime(W);
  // (WO16) Pickups start over each round (the target loop cleared them at its end).
  clearPickups(W);
  run.roundT = 0;
  run.roundLog = { loot: 0, style: 0, lost: 0, banks: 0 };
  run.pendingStyle = null;
  W.stats.rounds = run.round;
  W.mult = 1;
  W.streakLeft = 0;
  W.hitStopSteps = 0;
  W.heatTimer = 0;
  resetPlayer(W);
  // (WO14) His temper carries over; no act does, and his boredom starts again.
  giantNewRound(W);
  W.holes = makeHoles(W);
  if (owns(W, 'wall')) addBuild(W, 'wall');
  if (owns(W, 'trampoline')) addBuild(W, 'trampoline');
  if (owns(W, 'pal')) addPal(W);
  if (owns(W, 'decoy')) for (let i = 0; i < W.rules.shop.decoy.count; i++) spawnDecoy(W);
  if (W.options.scene !== 'empty') {
    for (let i = 0; i < W.rules.lootCount; i++) spawnBlock(W);
    for (let i = 0; i < startDefenders(W.rules, run.round); i++) spawnDefender(W);
  }
  W.emit({ type: 'roundStart', round: run.round, twists: run.twists.slice(), time: run.timeLeft, target: run.target });
}

// The base the heat adds to: rules.baseDefenders in endless, this round's start in the loop.
export function heatBase(W) {
  return W.run ? startDefenders(W.rules, W.run.round) : W.rules.baseDefenders;
}

// The loop (WO8, mode 'run'): timed rounds, the buzzer, a home between rounds, two currencies and the shop.
//
// Phases: 'play' (the round runs and its timer counts down), 'buzzer' (time is up: the court stops and every
// carried block pops off, one at a time), 'home' (the shop is open; nothing on the court moves).
// Health carries over from round to round; loot and style are kept for the whole run.

import { findBlock, removeBlock, spawnBlock, stackSpot } from './loot.js';
import { removeDefender, spawnDefender } from './defenders/index.js';
import { addBuild, clearProps } from './props.js';
import { updateStyle } from './style.js';

// Defenders a round starts with.
export function startDefenders(rules, round) {
  const R = rules.round;
  return Math.min(R.maxStartDefenders, R.defenders + (round - 1) * R.defendersPerRound);
}

export function newRun(rules) {
  return {
    round: 1,
    phase: 'play',
    timeLeft: rules.round.time,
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
  };
}

const ownedCount = (W, id) => W.run.owned[id] ?? 0;
export const owns = (W, id) => ownedCount(W, id) > 0;

// During play: the timer, the warning ticks, and the buzzer.
export function updateRound(W) {
  const run = W.run;
  const R = W.rules.round;
  const before = Math.ceil(run.timeLeft);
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
  W.emit({ type: 'roundEnd', round: run.round, ...run.roundLog });
}

// A loot bank adds to the wallet (the style comes from src/sim/style.js).
export function lootOnBank(W, n) {
  if (!W.run) return;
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
  if (id === 'patchUp' && W.hp >= W.maxHp) return 'full';
  if (run.wallet[item.currency] < item.price) return 'poor';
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
  W.run.wallet[item.currency] -= item.price;
  W.run.owned[id] = ownedCount(W, id) + 1;
  if (item.maxHp) W.maxHp += item.maxHp;
  if (item.heal) W.hp = Math.min(W.maxHp, W.hp + item.heal);
  W.stats.bought.push(id);
  W.emit({ type: 'bought', item: id, currency: item.currency, price: item.price });
  return true;
}

// The 'nextRound' command (from the home): a fresh court. resetPlayer: puts the player back at the start.
export function nextRound(W, resetPlayer) {
  const run = W.run;
  if (!run || run.phase !== 'home') {
    W.emit({ type: 'denied', action: 'nextRound' });
    return;
  }
  for (const d of W.defenders.slice()) removeDefender(W, d);
  for (const b of W.blocks.slice()) removeBlock(W, b);
  W.chain.length = 0;
  W.respawn.length = 0;
  clearProps(W, true);
  run.round++;
  run.phase = 'play';
  run.timeLeft = W.rules.round.time;
  run.roundLog = { loot: 0, style: 0, lost: 0, banks: 0 };
  run.pendingStyle = null;
  W.stats.rounds = run.round;
  W.mult = 1;
  W.streakLeft = 0;
  W.hitStopSteps = 0;
  W.heatTimer = 0;
  resetPlayer(W);
  if (owns(W, 'wall')) addBuild(W, 'wall');
  if (owns(W, 'trampoline')) addBuild(W, 'trampoline');
  if (W.options.scene !== 'empty') {
    for (let i = 0; i < W.rules.lootCount; i++) spawnBlock(W);
    for (let i = 0; i < startDefenders(W.rules, run.round); i++) spawnDefender(W);
  }
  W.emit({ type: 'roundStart', round: run.round });
}

// The base the heat adds to: rules.baseDefenders in endless, this round's start in the loop.
export function heatBase(W) {
  return W.run ? startDefenders(W.rules, W.run.round) : W.rules.baseDefenders;
}

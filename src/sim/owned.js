// What the run owns and what is in force (WO8, WO9): shop items bought, their current prices, active twists,
// and the round's length. Plain lookups with no imports, so any sim file can ask without an import cycle.

// Times shop item id was bought this run (0 outside the run).
export const ownedCount = (W, id) => W.run?.owned[id] ?? 0;
export const owns = (W, id) => ownedCount(W, id) > 0;

// An item's price now: its base price plus priceStep for each time it was bought this run.
export function priceOf(W, id) {
  const item = W.rules.shop[id];
  return item.price + (item.priceStep ?? 0) * ownedCount(W, id);
}

// The home's reroll price now: it rises with each reroll in the same visit.
export function rerollPrice(W) {
  const D = W.rules.shop.draft;
  return D.rerollPrice + D.rerollStep * W.run.rerolls;
}

// (WO16) Whether a pickup's effect is running (W.effects: kind -> seconds left; src/sim/pickups.js).
export const effectOn = (W, kind) => (W.effects?.[kind] ?? 0) > 0;

// (WO16) The player's share of gravity: the moon pickup lowers it.
export const playerGravityScale = (W) => (effectOn(W, 'moon') ? W.rules.pickups.moon.gravity : 1);

// Whether twist id is in force this round.
export const hasTwist = (W, id) => !!W.run?.twists.includes(id);

// How long a round lasts now: the base, plus Overtime, minus the short-clock twist, never below round.minTime.
export function roundTime(W) {
  const R = W.rules;
  const t = R.round.time
    + ownedCount(W, 'overtime') * R.shop.overtime.seconds
    - (hasTwist(W, 'shortClock') ? R.twists.shortClock.seconds : 0);
  return Math.max(R.round.minTime, t);
}

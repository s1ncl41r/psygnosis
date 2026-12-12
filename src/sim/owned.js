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

// (WO17) Rift rules: whether they're on, and whether the player is disarmed by them (carrying anything).
// (WO19) Always on in the pitch, whatever rules.rift.on says (#classic only affects the run).
// (WO21) And in Downward, where the defence guards the eye (the slam is never disarmed there: src/sim/player.js).
// (WO24) And in the arena.
export const riftOn = (W) => W.mode === 'pitch' || W.mode === 'down' || W.mode === 'arena' || !!W.rules.rift?.on;
export const disarmed = (W) => riftOn(W) && W.chain.length > 0;

// (WO20) Three touches and one score: whether this pitch match plays it (rules.sudden.on when the match was made,
// so the tuning panel's switch takes effect at the next match).
export const suddenOn = (W) => !!W.match?.sudden;

// (WO25) Whether touching a creature hurts: the pitch's three touches, and the arena (rules.arena.touchHurts).
export const touchHurtsOn = (W) => suddenOn(W) || (W.mode === 'arena' && !!W.rules.arena.touchHurts);
// (WO25) Whether grabbers steal from the player: not in the arena unless rules.arena.grabberSteals.
export const grabbersSteal = (W) => W.mode !== 'arena' || !!W.rules.arena.grabberSteals;

// (WO17) A bank's value under Rift rules: a walk-in's spheres are worth walkValue each; a dunk of n is worth
// n x (1 + loadBonus x (n - 1)). Without Rift, the sphere count.
export function bankValue(W, n, dunk) {
  if (!riftOn(W)) return n;
  const R = W.rules.rift;
  return dunk ? n * (1 + R.loadBonus * (n - 1)) : n * R.walkValue;
}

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

// Style scoring (WO8, mode 'run'; WO24, the arena too): every bank is classed as one style move, the most stylish
// (highest rules.style.value) that applies:
//   walkIn    a plain bank
//   dashIn    a bank during the tackle lunge or its slide
//   dunk      a dunk
//   slamDunk  a dunk while slamming, or with a slam press (WO12: the slam button) within rules.style.slamWindow after it
//   stompDunk a dunk within rules.style.stompWindow of a stomp
// In the run: style earned = value x blocks banked, into the run's style wallet; (WO16) each point also adds
// rules.style.scorePer to the score. Emits { type: 'style', move, value, n, earned }.
// (WO24) In the arena the move sets the bank's points instead: n x (1 + rules.arena.stylePer x value) x the streak at
// the bank, all to the score. Emits { type: 'style', move, value, n, earned: points, arena: true, hx, hy }.

// (WO25) shot and longShot: a shot (B) caught by the hoop, from under or at least feel.shoot.longFrom away.
export const STYLE_MOVES = ['walkIn', 'dashIn', 'dunk', 'slamDunk', 'stompDunk', 'shot', 'longShot'];

// Where a dunk waiting for a slam press is kept: the run's state, or (WO24) the arena's.
const holder = (W) => W.run ?? W.arena;

function award(W, move, n, mult, hole) {
  const value = W.rules.style.value[move];
  const p = W.player;
  W.stats.styleBanks[move]++;
  if (W.arena) {
    const points = Math.round(n * (1 + W.rules.arena.stylePer * value) * mult);
    W.score += points;
    W.stats.bestBank = Math.max(W.stats.bestBank, points);
    W.emit({ type: 'style', move, value, n, earned: points, arena: true, hx: hole.x, hy: hole.y, x: p.x, y: p.y });
    return;
  }
  const earned = value * n;
  const run = W.run;
  run.wallet.style += earned;
  run.roundLog.style += earned;
  // (WO16) Style no longer buys anything in the target loop; each point also scores.
  if (run.loop === 'target') W.score += earned * W.rules.style.scorePer;
  W.stats.styleEarned += earned;
  W.emit({ type: 'style', move, value, n, earned, x: p.x, y: p.y });
}

// Called by the bank as it banks n blocks. dunk: whether it was a dunk. hole: the hole banked in.
// shot: (WO25) 'shot' or 'longShot' for a shot caught by the hoop.
export function styleOnBank(W, dunk, n, hole, shot = null) {
  const H = holder(W);
  if (!H) return;
  const p = W.player;
  const S = W.rules.style;
  const v = S.value;
  const applies = ['walkIn'];
  // A dash-in is the lunge or its slide; the wind-up before it (WO13) is not.
  if (!dunk && (p.phase === 'tackle' || p.phase === 'slide')) applies.push('dashIn');
  if (dunk) {
    applies.push('dunk');
    if (p.slamming) applies.push('slamDunk');
    if (p.sinceStomp <= S.stompWindow) applies.push('stompDunk');
    if (shot) applies.push(shot);
  }
  // A tie goes to the later move (WO25: a shot over the plain dunk it also is).
  const best = applies.reduce((a, b) => (v[b] >= v[a] ? b : a));
  // A slam can still make it a slam-dunk: wait slamWindow for a slam press before awarding.
  if (dunk && !applies.includes('slamDunk') && v.slamDunk > v[best]) {
    H.pendingStyle = { move: best, n, left: S.slamWindow, mult: W.mult, hole: { x: hole.x, y: hole.y } };
    return;
  }
  award(W, best, n, W.mult, hole);
}

// A slam press: if a dunk is waiting on it, it becomes a slam-dunk and the press is used up (returns true).
export function claimSlamDunk(W) {
  const H = holder(W);
  const pend = H?.pendingStyle;
  if (!pend) return false;
  H.pendingStyle = null;
  award(W, 'slamDunk', pend.n, pend.mult, pend.hole);
  const p = W.player;
  if (!p.grounded) {
    // Slam the rest of the way down, so the landing is a slam landing.
    p.slamming = true;
    p.jumping = false;
    p.vz = Math.min(p.vz, -W.feel.slamSpeed);
    W.emit({ type: 'slam', height: p.z, x: p.x, y: p.y });
  }
  return true;
}

// Each step: a waiting dunk is awarded as it stands once its window runs out. now: award it at once.
export function updateStyle(W, now = false) {
  const H = holder(W);
  const pend = H?.pendingStyle;
  if (!pend) return;
  pend.left -= W.dt;
  if (pend.left > 0 && !now) return;
  H.pendingStyle = null;
  award(W, pend.move, pend.n, pend.mult, pend.hole);
}

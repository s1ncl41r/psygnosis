// Style scoring (WO8, mode 'run' only): every bank is classed as one style move, the most stylish (highest
// rules.style.value) that applies:
//   walkIn    a plain bank
//   dashIn    a bank during the tackle lunge or its slide
//   dunk      a dunk
//   slamDunk  a dunk while slamming, or with a slam press (WO12: the slam button) within rules.style.slamWindow after it
//   stompDunk a dunk within rules.style.stompWindow of a stomp
// Style earned = value x blocks banked, into the run's style wallet; (WO16) each point also adds
// rules.style.scorePer to the score. Emits { type: 'style', move, value, n, earned }.

export const STYLE_MOVES = ['walkIn', 'dashIn', 'dunk', 'slamDunk', 'stompDunk'];

function award(W, move, n) {
  const value = W.rules.style.value[move];
  const earned = value * n;
  const run = W.run;
  run.wallet.style += earned;
  run.roundLog.style += earned;
  // (WO16) Style no longer buys anything in the target loop; each point also scores.
  if (run.loop === 'target') W.score += earned * W.rules.style.scorePer;
  W.stats.styleEarned += earned;
  W.stats.styleBanks[move]++;
  W.emit({ type: 'style', move, value, n, earned, x: W.player.x, y: W.player.y });
}

// Called by the bank as it banks n blocks. dunk: whether it was a dunk.
export function styleOnBank(W, dunk, n) {
  if (!W.run) return;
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
  }
  const best = applies.reduce((a, b) => (v[b] > v[a] ? b : a));
  // A slam can still make it a slam-dunk: wait slamWindow for a slam press before awarding.
  if (dunk && !applies.includes('slamDunk') && v.slamDunk > v[best]) {
    W.run.pendingStyle = { move: best, n, left: S.slamWindow };
    return;
  }
  award(W, best, n);
}

// A slam press: if a dunk is waiting on it, it becomes a slam-dunk and the press is used up (returns true).
export function claimSlamDunk(W) {
  const pend = W.run?.pendingStyle;
  if (!pend) return false;
  W.run.pendingStyle = null;
  award(W, 'slamDunk', pend.n);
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
  const pend = W.run?.pendingStyle;
  if (!pend) return;
  pend.left -= W.dt;
  if (pend.left > 0 && !now) return;
  W.run.pendingStyle = null;
  award(W, pend.move, pend.n);
}

// The holes the player banks in (WO9). The main hole sits at the court centre, or drifts round it with the
// moving-hole twist; the second hole (bought at home) sits at rules.builds.secondHole. Plain data on the world:
// W.holes = [{ x, y, r, main }].
import { hasTwist, owns } from './owned.js';

export function makeHoles(W) {
  // (WO19) The pitch has one hole: the goal at its right end. No second hole, no moving hole.
  if (W.mode === 'pitch') {
    const G = W.rules.pitch.goal;
    return [{ x: G.x, y: G.y, r: G.r, main: true }];
  }
  const holes = [{ x: 0, y: 0, r: W.rules.bankRadius, main: true }];
  if (owns(W, 'secondHole')) {
    const S = W.rules.builds.secondHole;
    holes.push({ x: S.x, y: S.y, r: S.radius, main: false });
  }
  return holes;
}

// Where the main hole is t seconds into a round with the moving-hole twist (round the centre, starting at +x).
export function movingHoleAt(rules, t) {
  const M = rules.twists.movingHole;
  const a = (t / M.period) * Math.PI * 2;
  return [Math.cos(a) * M.radius, Math.sin(a) * M.radius];
}

// Each step of play: the main hole drifts if the twist is in force.
export function updateHoles(W) {
  const h = W.holes[0];
  if (!hasTwist(W, 'movingHole')) {
    h.x = 0;
    h.y = 0;
    return;
  }
  [h.x, h.y] = movingHoleAt(W.rules, W.run.roundT);
}

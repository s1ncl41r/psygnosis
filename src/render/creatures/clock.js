// (WO27) The clay look's two clocks. Travel (where a creature is, its height and its turning) follows the sim every
// frame; only its pose (squash, lean, arms, legs, eyes, mouth, antennae, the clay's boil) steps, at its recipe's
// rate in 24ths of a second (looks.clay.timing). Between poses it glides (looks.clay.between): the root follows the
// sim and the held pose rides with it. A reaction forces a new pose at once, so a tell is never late.
// The gummy look (looks.style 'gummy') animates every frame as before.
import { animate, bakeGlide, glide, rememberRoot, strikePose } from './animate.js';

// looks: src/tuning/looks.js. rng: a looks stream (makeRng), for the boil, the nudge and the mouth's jitter.
export function createPoseClock(looks, rng) {
  // The creature's pose period, seconds: its rate (the player's own slider; 'twos' puts everyone at 2).
  function period(c, isPlayer) {
    const C = looks.clay;
    const rate = C.timing === 'twos' ? 2 : isPlayer ? C.playerRate : c.rc.clay?.rate ?? 2;
    return rate / C.fps;
  }

  // One frame for creature c. o: { force: strike a pose now, player: it is the player, mouth: a forced mouth
  // shape, frozen: the court stands still (paused): the clock doesn't run, but a forced pose still strikes }.
  // Returns true when a pose was struck this frame.
  function drive(c, pose, dt, time, camera, o = {}) {
    if (!c.clay) {
      animate(c, pose, dt, time, camera);
      return true;
    }
    const C = looks.clay;
    const smooth = C.timing === 'smooth';
    const per = period(c, o.player);
    c.period = per;
    if (!o.frozen) c.poseAcc += dt;
    const due = smooth || o.force || !c.posed || c.poseAcc >= per - 1e-6;
    if (!due) {
      if (C.between === 'glide') glide(c, pose);
      return false;
    }
    // The time this pose covers: everything since the last one (springs and blends catch up in one go).
    const pdt = smooth ? dt : c.poseAcc;
    c.poseAcc = smooth || o.force || !c.posed ? 0 : Math.min(Math.max(0, c.poseAcc - per), per * 0.999);
    bakeGlide(c);
    c.exprNext = pose.expr;
    strikePose(c, rng, pdt, o.mouth ?? null, !smooth);
    animate(c, pose, pdt, time, camera);
    rememberRoot(c);
    c.posed = true;
    return true;
  }

  return { drive, period };
}

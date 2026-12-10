// Visible responses to sim events: squash and stretch on the player, and expanding rings on the court.
// Reads events and sim state; never changes the sim.
import { buildRing, setSquash } from './shapes.js';

export function createEffects(scene, player, mats, looks) {
  const sq = looks.squash;
  let s = sq.rest;
  let sv = 0;
  const rings = [];

  function spawnRing(spec, x, z) {
    const mat = mats.impactRing.clone();
    const ring = buildRing(looks, spec, mat);
    ring.position.x = x;
    ring.position.z = z;
    scene.add(ring);
    rings.push({ ring, mat, spec, age: 0 });
  }

  return {
    // events: drained sim events. p: the sim player (for where to put rings).
    onEvents(events, p) {
      for (const e of events) {
        if (e.type === 'jump') sv += sq.jumpKick;
        else if (e.type === 'tackle') sv += sq.tackleKick;
        else if (e.type === 'land') {
          sv -= sq.landKickPerSpeed * e.speed;
          if (e.speed >= looks.rings.hardLandSpeed) spawnRing(looks.rings.land, p.x, p.y);
        } else if (e.type === 'slamLand') {
          sv -= sq.slamLandKickPerSpeed * e.speed;
          spawnRing(looks.rings.slamLand, p.x, p.y);
        }
      }
    },
    // dt: frame seconds. p: the sim player. playerObj: the drawn player.
    update(dt, p, playerObj) {
      const rest = p.phase === 'none' ? sq.rest : sq.tackleRest;
      // Semi-implicit spring, in small steps so a long frame can't blow it up.
      let left = Math.min(dt, sq.maxFrame);
      while (left > 0) {
        const h = Math.min(left, sq.subStep);
        sv += (-sq.stiffness * (s - rest) - sq.damping * sv) * h;
        s += sv * h;
        if (s < sq.min) { s = sq.min; if (sv < 0) sv = 0; }
        if (s > sq.max) { s = sq.max; if (sv > 0) sv = 0; }
        left -= h;
      }
      setSquash(playerObj, s);

      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.age += dt;
        const t = Math.min(1, r.age / r.spec.time);
        const ease = 1 - (1 - t) * (1 - t);
        const radius = r.spec.from + (r.spec.to - r.spec.from) * ease;
        r.ring.scale.setScalar(radius / r.spec.to);
        r.mat.opacity = r.spec.opacity * (1 - t);
        if (t >= 1) {
          scene.remove(r.ring);
          r.ring.geometry.dispose();
          r.mat.dispose();
          rings.splice(i, 1);
        }
      }
    },
    get squash() {
      return s;
    },
  };
}

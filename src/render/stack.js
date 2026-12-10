// The swaying tower on the player's head: the sim holds the stack as an ordered list of block ids; here each
// block chases the one below it, with more lag higher up (greybox). Drawing only.

export function createStack(looks, rules) {
  // id -> { x, y, z (sim axes), twist }
  const spots = new Map();
  const S = looks.stack;

  return {
    onEvents(events, W) {
      for (const e of events) {
        if (e.type !== 'pickup') continue;
        // Start from where the block was lying, so it flies up onto the stack.
        spots.set(e.id, { x: e.x, y: e.y, z: e.z, twist: (Math.sin(e.id * 12.9898) * 2 - 1) * S.twist });
      }
      void W;
    },
    // x, y, top: where the stack's base is drawn (sim axes; top: the height of the head it sits on).
    // meshFor(id): the block's mesh.
    update(dt, W, x, y, top, meshFor) {
      let tx = x;
      let ty = y;
      let tz = top + rules.stackStart;
      for (let i = 0; i < W.chain.length; i++) {
        const id = W.chain[i];
        let s = spots.get(id);
        if (!s) {
          s = { x: tx, y: ty, z: tz, twist: 0 };
          spots.set(id, s);
        }
        const k = Math.min(1, (S.chase - Math.min(S.chaseMinus, i * S.chaseDropPerBlock)) * dt);
        s.x += (tx - s.x) * k;
        s.y += (ty - s.y) * k;
        s.z += (tz - s.z) * Math.min(1, S.rise * dt);
        const m = meshFor(id);
        if (m) {
          m.position.set(s.x, s.z, s.y);
          // Lean away from the direction it lags (three.js axes: x across, z along the court).
          m.rotation.set((ty - s.y) * S.lean, s.twist, -(tx - s.x) * S.lean);
        }
        tx = s.x;
        ty = s.y;
        tz = s.z + rules.stackStep;
      }
      // Forget blocks no longer carried.
      if (spots.size > W.chain.length) {
        const keep = new Set(W.chain);
        for (const id of spots.keys()) if (!keep.has(id)) spots.delete(id);
      }
    },
    reset() {
      spots.clear();
    },
  };
}

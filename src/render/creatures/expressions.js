// Which expression each creature shows, from what the sim says it is doing (the map in
// src/tuning/creatures.js, states). Short reactions (hit, a stomp landing, a bank's burst) come from sim
// events and run for creatures.reactions seconds, over the state underneath.

export function createExpressionPicker(T) {
  const S = T.states;
  const R = T.reactions;
  const reacting = new Map(); // 'player' or a defender id -> { expr, left, kind }
  // kind: (WO27) what the reaction is for, where the clay look's mouth tells them apart (a bank shows wide).
  const react = (who, expr, secs, kind = null) => reacting.set(who, { expr, left: secs, kind });
  const now = (who) => reacting.get(who)?.expr ?? null;

  return {
    onEvents(events, W) {
      for (const e of events) {
        // (WO12) A Leaper's swat shows the same face as a charge hit.
        if (e.type === 'hit' || e.type === 'swat') react('player', S.player.hit, R.hit);
        else if (e.type === 'slamLand') {
          react('player', S.player.slamLand, R.stomp);
          // A slam landing on a defender's head stomps it too.
          if (e.on != null) stomped(W, e.on);
        } else if (e.type === 'bank' || e.type === 'dunk') react('player', S.player.banked, R.banked, 'banked');
        else if (e.type === 'stomp') stomped(W, e.id);
        else if (e.type === 'palSave') react(e.id, S.pal.saving, R.palSave);
        // (WO24) A shielder blocking shows it on its face.
        else if (e.type === 'blocked') react(e.id, S.shielder.blocked, R.blocked);
        // (WO25) Shoot pressed with nothing carried: a small shrug.
        else if (e.type === 'denied' && e.action === 'shoot' && e.why === 'empty') react('player', S.player.shootEmpty, R.shootEmpty);
      }
    },
    // Real seconds: reactions run out on screen time.
    update(dt) {
      for (const [who, r] of reacting) {
        r.left -= dt;
        if (r.left <= 0) reacting.delete(who);
      }
    },
    player(W) {
      const p = W.player;
      const P = S.player;
      return now('player')
        ?? (W.defenders.some((d) => d.latched) ? P.hugged : null)
        ?? (p.slamming ? P.slamFall : null)
        ?? (p.phase === 'tackle' ? P.tackle : p.phase === 'slide' ? P.slide : null)
        ?? (W.chain.length > 0 ? P.carry : P.rest);
    },
    defender(d) {
      const M = S[d.type];
      const r = now(d.id);
      if (r) return r;
      // (WO24) A splitter about to split shows its tell over the daze.
      if (d.type === 'splitter' && d.splitT > 0) return M.splitting;
      if (d.dizzy > 0) return M.dizzy;
      // (WO24) A spitter's snout recoiling just after a spit.
      if (d.type === 'spitter') return d.st === 'wind' ? M.wind : d.recoil > 0 ? M.spit : M.stalk;
      if (d.type === 'splitter' || d.type === 'splitling' || d.type === 'shielder' || d.type === 'mite') return M.stalk;
      if (d.type === 'bumper') return M[d.st] ?? M.stalk;
      if (d.type === 'grabber') return d.loot !== null ? M.holding : M.rest;
      if (d.type === 'leaper') return M[d.st] ?? M.prowl;
      if (d.type === 'pal') return d.st === 'chase' ? M.chase : M.rest;
      return d.latched ? M.latched : M.rest;
    },
    // (WO27) What the current reaction of 'player' or a defender id is for, or null.
    reactionOf(who) {
      return reacting.get(who)?.kind ?? null;
    },
    forget(id) {
      reacting.delete(id);
    },
    clear() {
      reacting.clear();
    },
  };

  function stomped(W, id) {
    const d = W.defenders.find((q) => q.id === id);
    if (d) react(id, S[d.type].stomped, R.stomp);
  }
}

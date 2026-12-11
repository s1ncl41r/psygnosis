// In-page helpers for checks that walk the player around. Pass DRIVE to page.evaluate and eval it there:
//   const { walkTo, pickUpRow } = eval(DRIVE);
// Kept as a string because page.evaluate can only ship source code into the page.

export const DRIVE = `(() => {
  const psy = globalThis.__psy;
  // Walk toward (x, y) until within reach, or until stop(state) is true. Returns the state.
  function walkTo(x, y, reach = 0.3, maxSteps = 600, stop = null) {
    let s = psy.state();
    for (let i = 0; i < maxSteps; i++) {
      const dx = x - s.player.x;
      const dy = y - s.player.y;
      const m = Math.hypot(dx, dy);
      if (m < reach || (stop && stop(s))) break;
      psy.feed({ stick: [dx / m, dy / m] });
      s = psy.advance(1);
    }
    psy.feed({});
    return s;
  }
  // Drop n loot spheres resting in a row to the right of the player, then walk over them.
  // (WO16) Loot is spheres: they rest with their centre at lootRadius.
  const restZ = () => psy.tuning().rules.lootRadius;
  function pickUpRow(n) {
    const p = psy.state().player;
    const half = restZ();
    for (let i = 0; i < n; i++) psy.command({ type: 'addBlocks', at: [p.x + 1.5 + i * 0.8, p.y, half + 0.01] });
    psy.advance(20);
    const s = walkTo(p.x + 1.5 + (n - 1) * 0.8 + 0.3, p.y, 0.2);
    psy.advance(30);
    return psy.state();
  }
  // The run (WO8): end the round now (one step left on the timer), then step through the buzzer until the
  // home is open. Returns the state.
  function toHome(maxSteps = 900) {
    psy.command({ type: 'set', timeLeft: 0.5 / psy.stepsPerSecond });
    let s = psy.state();
    for (let i = 0; i < maxSteps && s.run.phase !== 'home'; i++) s = psy.advance(1);
    return s;
  }
  // Events of a type since the last clearEvents.
  const evs = (type) => psy.events().filter((e) => e.type === type);
  // (WO16) The target loop: bank the rest of the round's target now (set banked to one short, carry one sphere
  // into the hole), then step until the pick is open. Returns the state.
  function toPick(maxSteps = 900) {
    let s = psy.state();
    psy.command({ type: 'set', banked: s.run.target - 1 });
    if (s.chain.length === 0) pickUpRow(1);
    walkTo(0, 0, 0.1, 900, (q) => q.run.phase !== 'play');
    s = psy.state();
    for (let i = 0; i < maxSteps && s.run.phase !== 'pick'; i++) s = psy.advance(1);
    return s;
  }
  // (WO16) Touch the pick orb for item (walk onto it: the orbs hover, the player's ball reaches up into them).
  function takeOrb(item) {
    const o = psy.state().run.orbs.find((q) => q.item === item);
    psy.command({ type: 'teleport', x: o.x, y: o.y });
    return psy.advance(2);
  }
  return { walkTo, pickUpRow, toHome, toPick, takeOrb, evs, restZ };
})()`;

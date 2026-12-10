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
  // Drop n blocks resting in a row to the right of the player, then walk over them.
  function pickUpRow(n) {
    const p = psy.state().player;
    const half = psy.tuning().rules.lootHalf;
    for (let i = 0; i < n; i++) psy.command({ type: 'addBlocks', at: [p.x + 1.5 + i * 0.8, p.y, half + 0.01] });
    psy.advance(20);
    const s = walkTo(p.x + 1.5 + (n - 1) * 0.8 + 0.3, p.y, 0.2);
    psy.advance(30);
    return psy.state();
  }
  return { walkTo, pickUpRow };
})()`;

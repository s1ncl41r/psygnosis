// A grabber takes the top block of the stack; touching the grabber makes it drop the block.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

export default async function steal(game) {
  const { page, errors } = await openGame(game);
  try {
    const r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { pickUpRow } = eval(DRIVE);
      const before = pickUpRow(2);
      const top = before.chain[before.chain.length - 1];
      const p = before.player;
      psy.command({ type: 'addDefender', kind: 'grabber', at: [p.x + 5, p.y] });
      psy.clearEvents();
      let steal = null;
      for (let i = 0; i < 900 && !steal; i++) {
        psy.advance(1);
        steal = psy.events().find((e) => e.type === 'steal') ?? null;
      }
      if (!steal) return { steal: null };
      const s = psy.state();
      // It grabs within touching range; the block must stay stolen through the grace, not drop at once.
      const graceSteps = Math.ceil(psy.tuning().rules.grabber.stealGrace * psy.stepsPerSecond) + 2;
      psy.advance(graceSteps);
      const keptThroughGrace = psy.state().blocks.find((b) => b.id === steal.block)?.state === 'stolen';
      const g = psy.state().defenders.find((d) => d.id === steal.id);
      // Step into the grabber's path, just inside touching range.
      const ahead = psy.tuning().rules.grabber.radius + s.player.radius + 0.05;
      const dir = (() => {
        const st = psy.advance(1).defenders.find((d) => d.id === steal.id);
        const dx = st.x - g.x;
        const dy = st.y - g.y;
        const m = Math.hypot(dx, dy) || 1;
        return { x: st.x, y: st.y, dx: dx / m, dy: dy / m };
      })();
      psy.clearEvents();
      psy.command({ type: 'teleport', x: dir.x + dir.dx * ahead, y: dir.y + dir.dy * ahead });
      let tag = null;
      for (let i = 0; i < 20 && !tag; i++) {
        psy.advance(1);
        tag = psy.events().find((e) => e.type === 'tag') ?? null;
      }
      const after = psy.state();
      const grabber = after.defenders.find((d) => d.id === steal.id);
      const block = after.blocks.find((b) => b.id === steal.block);
      return {
        steal, top, chainBefore: before.chain.length, chainAfterSteal: s.chain.length, keptThroughGrace,
        tag, grabber, blockState: block?.state ?? null,
      };
    }, DRIVE);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    expect(r.steal, 'the grabber never stole a block');
    expect(r.steal.block === r.top, `the grabber took block ${r.steal.block}, not the top block ${r.top}`);
    expect(r.chainAfterSteal === r.chainBefore - 1, `stack went from ${r.chainBefore} to ${r.chainAfterSteal}, want one fewer`);
    expect(r.keptThroughGrace, 'the grabber dropped the block right after stealing it');
    expect(r.tag, 'touching the grabber did not make it drop the block');
    expect(r.grabber.loot === null && r.grabber.dizzy > 0, `after the touch the grabber holds ${r.grabber.loot}, dizzy ${r.grabber.dizzy}`);
    expect(r.blockState === 'loose', `the dropped block is ${r.blockState}, want loose`);
    return `stole the top block (${r.chainBefore} -> ${r.chainAfterSteal}); a touch made it drop it, dizzy ${r.grabber.dizzy.toFixed(2)} s`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, steal);

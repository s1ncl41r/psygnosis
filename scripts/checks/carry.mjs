// Walking over a block adds it to the stack; walking into the bank with 3 blocks scores 30 at streak 1 and
// empties the stack; a second bank inside the streak window scores at streak 2.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

export default async function carry(game) {
  // (WO17) The WO16 scoring (blocks x 10 x streak): #classic. Rift rules' scoring is in rift.mjs.
  const { page, errors } = await openGame(game, { hash: 'classic' });
  try {
    const r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { walkTo, pickUpRow } = eval(DRIVE);
      const half = psy.tuning().rules.lootRadius; // (WO16) spheres rest with their centre at their radius
      const banks = () => psy.events().filter((e) => e.type === 'bank');

      // One block first: walking over it picks it up.
      const p0 = psy.state().player;
      psy.command({ type: 'addBlocks', at: [p0.x + 2, p0.y, half + 0.01] });
      psy.advance(20);
      const one = walkTo(p0.x + 2.2, p0.y, 0.2);
      const afterOne = one.chain.length;

      // Two more, then walk into the bank.
      const three = pickUpRow(2);
      psy.clearEvents();
      const atBank = walkTo(0, 0, 0.1, 600, () => banks().length > 0);
      const first = banks()[0] ?? null;
      const scoreAfterFirst = psy.state().score;
      const chainAfterFirst = psy.state().chain.length;

      // One more block just outside the bank, picked up and banked again inside the window.
      psy.command({ type: 'addBlocks', at: [0, 3.2, half + 0.01] });
      psy.advance(20);
      walkTo(0, 3.3, 0.2);
      const second = (() => {
        psy.clearEvents();
        walkTo(0, 0, 0.1, 600, () => banks().length > 0);
        return banks()[0] ?? null;
      })();
      return { afterOne, carried: three.chain.length, first, scoreAfterFirst, chainAfterFirst, second, atBank: atBank.player };
    }, DRIVE);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    expect(r.afterOne === 1, `walking over a block left ${r.afterOne} blocks on the stack, want 1`);
    expect(r.carried === 3, `carrying ${r.carried} blocks before the bank, want 3`);
    expect(r.first, `walking into the bank (reached ${r.atBank.x.toFixed(2)}, ${r.atBank.y.toFixed(2)}) did not bank`);
    expect(r.first.n === 3 && r.first.points === 30 && r.first.streak === 1, `first bank: ${r.first.n} blocks, ${r.first.points} points, streak ${r.first.streak}; want 3, 30, 1`);
    expect(r.scoreAfterFirst === 30, `score after the first bank is ${r.scoreAfterFirst}, want 30`);
    expect(r.chainAfterFirst === 0, `stack after banking has ${r.chainAfterFirst} blocks, want 0`);
    expect(r.second, 'the second bank never happened');
    expect(r.second.streak === 2 && r.second.points === 20, `second bank: streak ${r.second.streak}, ${r.second.points} points; want streak 2, 20 points`);
    return `bank 1: 3 blocks = ${r.first.points} at x${r.first.streak}; bank 2: 1 block = ${r.second.points} at x${r.second.streak}`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, carry);

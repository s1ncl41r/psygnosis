// The Leaper (WO12): the air is no longer safe.
// - A Leaper near a grounded player coils. The player jumps, and it leaps within 0.15 s. A swat event fires,
//   rules.leaper.swatBlocks blocks scatter, and health is unchanged.
// - A player who stays grounded is never leapt at, and the Leaper gives up after coilMax.
// - The same seed and inputs twice give the same path.
// Run mode on an empty court (health counts there; nothing else arrives).
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

export default async function leaper(game) {
  const { page, errors } = await openGame(game, { mode: 'run' });
  try {
    const r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { pickUpRow, evs } = eval(DRIVE);
      const sps = psy.stepsPerSecond;
      const L = psy.tuning().rules.leaper;
      // A fresh run, the player at (-6, 4) carrying `carry` blocks, a Leaper added 7 units to its right.
      const setUp = (carry) => {
        psy.restart('run');
        psy.command({ type: 'teleport', x: -9, y: 4 });
        psy.advance(10);
        if (carry) pickUpRow(carry);
        psy.command({ type: 'teleport', x: -6, y: 4 });
        psy.advance(10);
        psy.clearEvents();
        psy.command({ type: 'addDefender', kind: 'leaper', at: [1, 4] });
        psy.advance(1);
        return psy.state().defenders.find((d) => d.type === 'leaper').id;
      };
      const tick = () => psy.state().tick;

      // Jumping near a coiled Leaper.
      const jumpAtIt = () => {
        const id = setUp(3);
        let s = psy.state();
        const hp = s.hp;
        const carried = s.chain.length;
        for (let i = 0; i < 4 * sps && !evs('coil').length; i++) s = psy.advance(1);
        const coiled = s.defenders.find((d) => d.id === id);
        const coil = { events: evs('coil').length, st: coiled.st, dist: Math.hypot(coiled.x - s.player.x, coiled.y - s.player.y) };
        psy.advance(10);
        // (WO23) A full jump: held through the tap window, then let go.
        // (WO25: with the charged jump off, the jump fires on the press: hold it to the peak.)
        const F = psy.tuning().feel;
        psy.feed({ jump: true }, F.chargeJump.on ? Math.ceil(F.chargeJump.tapTime * sps) + 2 : Math.ceil((F.jumpPower / F.gravity) * sps) + 2);
        const path = [];
        for (let i = 0; i < 2 * sps; i++) {
          s = psy.advance(1);
          const d = s.defenders.find((q) => q.id === id);
          path.push([d.x, d.y, d.z, s.player.x, s.player.y, s.player.z]);
        }
        psy.feed({});
        const jump = evs('jump')[0];
        const leap = evs('leap')[0];
        const swat = evs('swat')[0];
        return {
          coil,
          jumpTick: jump?.tick ?? null,
          leapTick: leap?.tick ?? null,
          swat: swat ?? null,
          scattered: evs('scatter').reduce((n, e) => n + e.n, 0),
          carried,
          after: s.chain.length,
          hp, hpAfter: s.hp,
          path,
        };
      };
      const first = jumpAtIt();
      const again = jumpAtIt();

      // Staying grounded near it.
      const id = setUp(0);
      let s = psy.state();
      let coilTick = null;
      let uncoilTick = null;
      for (let i = 0; i < (L.coilMax + 3) * sps; i++) {
        s = psy.advance(1);
        if (coilTick === null && evs('coil').length) coilTick = tick();
        if (uncoilTick === null && evs('uncoil').length) uncoilTick = tick();
      }
      const grounded = { coils: evs('coil').length, coilTick, uncoilTick, leaps: evs('leap').length, swats: evs('swat').length, st: s.defenders.find((d) => d.id === id).st };
      return { first, again, grounded, L, sps };
    }, DRIVE);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    const { first: a, again: b, grounded: g, L, sps } = r;
    const secs = (n) => (n / sps).toFixed(3);
    expect(a.coil.events === 1 && a.coil.st === 'coiled', `near a grounded player the Leaper did not coil (${a.coil.events} coil events, state ${a.coil.st})`);
    expect(a.jumpTick !== null, 'the player never jumped');
    expect(a.leapTick !== null, 'the Leaper never leapt at the jumping player');
    const react = a.leapTick - a.jumpTick;
    expect(react / sps <= 0.15, `the Leaper leapt ${secs(react)} s after the jump, want within 0.15`);
    expect(a.swat, 'no swat event: the leap never reached the player');
    expect(a.swat.blocks === L.swatBlocks && a.carried - a.after === L.swatBlocks && a.scattered === L.swatBlocks, `the swat knocked ${a.swat.blocks} blocks loose (carried ${a.carried} -> ${a.after}), want ${L.swatBlocks}`);
    expect(a.hpAfter === a.hp, `health went ${a.hp} -> ${a.hpAfter} on a swat, want unchanged`);
    expect(JSON.stringify(a.path) === JSON.stringify(b.path), 'the same jump at a Leaper twice gave different paths');
    expect(g.coils >= 1 && g.leaps === 0 && g.swats === 0, `a grounded player: ${g.coils} coils, ${g.leaps} leaps, ${g.swats} swats; want a coil and no leap`);
    expect(g.uncoilTick !== null, 'the Leaper never gave up on a grounded player');
    const gave = (g.uncoilTick - g.coilTick) / sps;
    expect(Math.abs(gave - L.coilMax) <= 2 / sps, `it gave up ${gave.toFixed(3)} s after coiling, want coilMax ${L.coilMax}`);
    return `coiled ${a.coil.dist.toFixed(2)} away; leapt ${secs(react)} s after the jump; swatted at height ${a.swat.z.toFixed(2)}, ` +
      `${a.swat.blocks} blocks loose, health ${a.hp} -> ${a.hpAfter}; same path twice; grounded: no leap, gave up after ${gave.toFixed(2)} s`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, leaper);

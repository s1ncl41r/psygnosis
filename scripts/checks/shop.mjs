// The home's shop (WO8): with enough of each currency, buy every item (one with the pad, through the home
// panel) and check the price is spent and the effect applies: health, max health; the wall and trampoline on the
// court next round; double jump gives exactly one extra jump; the trampoline launches; magnet slam pulls blocks.
// Without enough currency (or buying a one-off twice) a purchase is denied and spends nothing.
import { expect, openGame, runIfMain, settle } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

export default async function shop(game) {
  const { page, errors } = await openGame(game, { mode: 'run' });
  try {
    const r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { toHome, evs } = eval(DRIVE);
      const rules = psy.tuning().rules;
      const S = rules.shop;
      const out = { buys: {} };
      toHome();
      psy.command({ type: 'set', loot: 100, style: 100, hp: 3 });
      psy.advance(1);
      psy.clearEvents();

      // Buy through the panel with the pad: the first row is chosen when the home opens; south buys it.
      out.firstRow = psy.home().selected;
      const before = psy.state();
      psy.feed({ jump: true }, 1);
      const after = psy.advance(1);
      out.buys.patchUp = { hp: [before.hp, after.hp], loot: [before.run.wallet.loot, after.run.wallet.loot], bought: evs('bought').length };
      // Move down with the stick and back up: the panel follows.
      psy.feed({ stick: [0, 1] }, 1);
      psy.advance(1);
      out.afterDown = psy.home().selected;
      psy.feed({ stick: [0, -1] }, 1);
      psy.advance(1);
      out.afterUp = psy.home().selected;

      // The rest by command.
      const buy = (item) => {
        const s0 = psy.state();
        psy.clearEvents();
        psy.command({ type: 'buy', item });
        const s1 = psy.advance(1);
        return {
          loot: s1.run.wallet.loot - s0.run.wallet.loot, style: s1.run.wallet.style - s0.run.wallet.style,
          hp: [s0.hp, s1.hp], maxHp: [s0.maxHp, s1.maxHp], bought: evs('bought').length, denied: evs('denied').filter((e) => e.action === 'buy').map((e) => e.why),
          owned: s1.run.owned[item] ?? 0,
        };
      };
      // Not enough of either currency first, then plenty.
      psy.command({ type: 'set', loot: 0, style: 0 });
      psy.advance(1);
      out.poorLoot = buy('biggerHeart');
      out.poorStyle = buy('doubleJump');
      psy.command({ type: 'set', loot: 100, style: 100 });
      psy.advance(1);
      for (const id of ['biggerHeart', 'wall', 'doubleJump', 'trampoline', 'magnetSlam']) out.buys[id] = buy(id);
      out.twice = buy('wall');
      out.prices = Object.fromEntries(S.items.map((id) => [id, [S[id].currency, S[id].price]]));

      // Next round: the builds are on the court.
      psy.command({ type: 'nextRound' });
      let s = psy.advance(2);
      out.props = s.props.map((q) => q.kind);
      out.builds = s.props.filter((q) => q.build).length;
      const tramp = s.props.find((q) => q.kind === 'trampoline');

      // Double jump: jump, then press jump twice more while still in the air. One extra jump only.
      // Jump is held through each press (a tap is a short hop), [from, to] steps.
      psy.advance(20);
      psy.clearEvents();
      let peak = 0;
      const held = [[0, 10], [14, 24], [28, 30]];
      for (let i = 0; i < 160; i++) {
        psy.feed({ jump: held.some(([a, b]) => i >= a && i <= b) });
        s = psy.advance(1);
        peak = Math.max(peak, s.player.z);
        if (i > 30 && s.player.grounded) break;
      }
      psy.feed({});
      out.doubleJump = { jumps: evs('jump').length, doubles: evs('doubleJump').length, peak, grounded: s.player.grounded };

      // Magnet slam: blocks lying around the player; jump, slam at the top, and see them come in.
      // (Away from the wall, the trampoline and the bank.)
      const [mx, my] = [4, -5];
      psy.command({ type: 'teleport', x: mx, y: my });
      psy.advance(10);
      const ring = [[3, 0], [-3, 0], [0, 3], [2.2, -2.2]];
      for (const [dx, dy] of ring) psy.command({ type: 'addBlocks', at: [mx + dx, my + dy, rules.lootHalf + 0.01] });
      psy.advance(30);
      const dist = (st) => st.blocks.filter((b) => b.state !== 'carried').map((b) => Math.hypot(b.x - st.player.x, b.y - st.player.y));
      psy.clearEvents();
      psy.feed({ jump: true });
      for (let i = 0; i < 22; i++) s = psy.advance(1);
      psy.feed({ jump: true, tackle: true }, 1);
      for (let i = 0; i < 60 && !evs('slamLand').length; i++) s = psy.advance(1);
      const atSlam = psy.state();
      const d0 = dist(atSlam);
      for (let i = 0; i < 25; i++) s = psy.advance(1);
      out.magnet = { slam: evs('slamLand').length, magnet: evs('magnet').length, before: d0, after: dist(s), carried: s.chain.length };

      // Trampoline: drop onto it from a little height; it launches the player high.
      psy.command({ type: 'teleport', x: tramp.x, y: tramp.y, z: 1 });
      psy.advance(1);
      psy.clearEvents();
      peak = 0;
      for (let i = 0; i < 90; i++) peak = Math.max(peak, psy.advance(1).player.z);
      out.trampoline = { launches: evs('trampoline').filter((e) => e.id === 0).length, peak };
      return out;
    }, DRIVE);
    await settle(page);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    const P = r.prices;
    const pu = r.buys.patchUp;
    expect(r.firstRow === 'patchUp', `the home opened on ${r.firstRow}, want the first item`);
    expect(pu.bought === 1 && pu.hp[1] === pu.hp[0] + 1 && pu.loot[0] - pu.loot[1] === P.patchUp[1], `pad buy of Patch up: health ${pu.hp.join('->')}, loot ${pu.loot.join('->')}`);
    expect(r.afterDown === 'biggerHeart' && r.afterUp === 'patchUp', `stick down/up chose ${r.afterDown} then ${r.afterUp}`);
    for (const [id, b] of Object.entries(r.buys)) {
      if (id === 'patchUp') continue;
      const [cur, price] = P[id];
      expect(b.bought === 1 && b.owned === 1, `${id}: not bought (${JSON.stringify(b)})`);
      expect(b[cur] === -price && b[cur === 'loot' ? 'style' : 'loot'] === 0, `${id}: spent ${b.loot} loot and ${b.style} style, want ${price} ${cur}`);
    }
    const bh = r.buys.biggerHeart;
    expect(bh.maxHp[1] === bh.maxHp[0] + 1 && bh.hp[1] === bh.hp[0] + 1, `Bigger heart: max ${bh.maxHp.join('->')}, health ${bh.hp.join('->')}`);
    for (const [name, b, why] of [['the wall twice', r.twice, 'owned'], ['Bigger heart with no loot', r.poorLoot, 'poor'], ['Double jump with no style', r.poorStyle, 'poor']]) {
      expect(b.bought === 0 && b.denied.length === 1 && b.denied[0] === why && b.loot === 0 && b.style === 0, `${name}: ${JSON.stringify(b)}, want denied (${why}) and nothing spent`);
    }
    expect(r.props.includes('trampoline') && r.props.filter((k) => k === 'wallPiece').length > 0, `round 2's court has ${r.props.join(', ') || 'nothing'}, want the wall and the trampoline`);
    expect(r.doubleJump.jumps === 1 && r.doubleJump.doubles === 1, `three presses gave ${r.doubleJump.jumps} jump(s) and ${r.doubleJump.doubles} double jump(s), want 1 and 1`);
    expect(r.doubleJump.grounded, 'the player never landed after the double jump');
    const sum = (a) => a.reduce((x, y) => x + y, 0);
    const m = r.magnet;
    expect(m.slam === 1 && m.magnet === 1, `slam landings ${m.slam}, magnet pulls ${m.magnet}, want 1 each`);
    const pulled = m.before.length - m.after.length + m.after.filter((d, i) => d < m.before[i]).length;
    expect(m.carried > 0 || sum(m.after) < sum(m.before) - 1, `magnet slam: blocks ${m.before.map((d) => d.toFixed(1)).join(',')} -> ${m.after.map((d) => d.toFixed(1)).join(',')}, carried ${m.carried}`);
    expect(r.trampoline.launches >= 1 && r.trampoline.peak > 4, `trampoline: ${r.trampoline.launches} launches, peak ${r.trampoline.peak.toFixed(2)}, want above 4`);
    return `6 items bought (Patch up with the pad), prices spent, effects on; 3 refusals spent nothing; double jump peak ${r.doubleJump.peak.toFixed(2)}; ` +
      `magnet: ${pulled} of ${m.before.length} blocks pulled in (${m.carried} picked up); trampoline peak ${r.trampoline.peak.toFixed(2)}`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, shop);

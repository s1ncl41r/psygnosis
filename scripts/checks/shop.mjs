// The home's shop (WO8, WO9): a draft, not a catalogue.
// - A visit offers rules.shop.draft.offer picks drawn from items below their limit, plus Patch up (fixed slot);
//   the panel lists the picks, the reroll, Patch up and the next-round button, and opens on the first pick.
// - Patch up bought three times with the pad costs 6, 10, 14 (its price rises by priceStep each buy).
// - A reroll spends its rising price (4, then 7) and draws a fresh set.
// - Without enough currency a purchase or reroll is denied and spends nothing; an item not on offer is denied.
// - An item at its limit is never offered (over many rerolls).
// - The same seed gives the same offers, rerolls included (two pages).
// - WO8's effects still apply: health, max health; the wall and trampoline on the court next round; double
//   jump gives exactly one extra jump; the trampoline launches; magnet slam pulls blocks.
import { expect, openGame, runIfMain, settle } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

// The offers of a fresh run's first visit, then after two rerolls (for the same-seed comparison).
// (WO16) The shop is the shelved timed loop's: these run on #timed.
async function offersOnce(game) {
  const { page, errors } = await openGame(game, { mode: 'run', hash: 'timed' });
  try {
    const r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { toHome } = eval(DRIVE);
      const seen = [toHome().run.offer];
      psy.command({ type: 'set', style: 100 });
      for (let i = 0; i < 2; i++) {
        psy.command({ type: 'reroll' });
        seen.push(psy.advance(1).run.offer);
      }
      return seen;
    }, DRIVE);
    expect(errors.length === 0, `page error: ${errors[0]}`);
    return r;
  } finally {
    await page.close();
  }
}

export default async function shop(game) {
  const { page, errors } = await openGame(game, { mode: 'run', hash: 'timed' });
  try {
    const r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { toHome, evs, jumpHold } = eval(DRIVE);
      const rules = psy.tuning().rules;
      const S = rules.shop;
      const out = { buys: {} };
      const s0 = toHome();
      out.offer = s0.run.offer;
      out.panel = psy.home();

      // The pad: choose a row by pressing down (a neutral read between presses), confirm with south.
      const press = (state) => {
        psy.feed(state, 1);
        psy.advance(1);
        psy.advance(1);
      };
      const goTo = (key) => {
        for (let i = 0; i < 12 && psy.home().selected !== key; i++) press({ stick: [0, 1] });
        return psy.home().selected;
      };
      // Patch up three times with the pad: health 1 of 5, plenty of loot.
      psy.command({ type: 'set', hp: 1, loot: 100, style: 0 });
      psy.advance(1);
      out.reachedPatch = goTo('patchUp');
      out.patch = [];
      for (let i = 0; i < 3; i++) {
        const a = psy.state();
        press({ jump: true });
        const b = psy.state();
        out.patch.push({ spent: a.run.wallet.loot - b.run.wallet.loot, hp: [a.hp, b.hp] });
      }
      // The stick moves the choice both ways.
      press({ stick: [0, -1] });
      out.afterUp = psy.home().selected;
      press({ stick: [0, 1] });
      out.afterDown = psy.home().selected;

      // Rerolls: a rising price, a fresh set each time.
      psy.command({ type: 'set', style: 20 });
      psy.advance(1);
      psy.clearEvents();
      out.rerolls = [];
      for (let i = 0; i < 2; i++) {
        const a = psy.state();
        psy.command({ type: 'reroll' });
        const b = psy.advance(1);
        out.rerolls.push({ spent: a.run.wallet.style - b.run.wallet.style, before: a.run.offer, after: b.run.offer });
      }
      out.rerolledEvents = evs('rerolled').length;

      const buy = (item) => {
        const a = psy.state();
        psy.clearEvents();
        psy.command({ type: 'buy', item });
        const b = psy.advance(1);
        return {
          loot: b.run.wallet.loot - a.run.wallet.loot, style: b.run.wallet.style - a.run.wallet.style,
          hp: [a.hp, b.hp], maxHp: [a.maxHp, b.maxHp], bought: evs('bought').length,
          denied: evs('denied').filter((e) => e.action === 'buy').map((e) => e.why), owned: b.run.owned[item] ?? 0,
        };
      };
      // Refusals: no currency (items on offer, and the reroll), and an item not on offer.
      psy.command({ type: 'set', loot: 0, style: 0, offer: ['biggerHeart', 'doubleJump', 'wall'] });
      psy.advance(1);
      out.poorLoot = buy('biggerHeart');
      out.poorStyle = buy('doubleJump');
      psy.clearEvents();
      const beforeReroll = psy.state();
      psy.command({ type: 'reroll' });
      const afterReroll = psy.advance(1);
      out.poorReroll = { denied: evs('denied').filter((e) => e.action === 'reroll').map((e) => e.why), offerKept: JSON.stringify(afterReroll.run.offer) === JSON.stringify(beforeReroll.run.offer), style: afterReroll.run.wallet.style };
      psy.command({ type: 'set', loot: 100, style: 100 });
      psy.advance(1);
      out.notOffered = buy('magnetSlam');

      // Buy WO8's five one-offs through two offers; a bought pick can't be bought again this visit.
      for (const id of ['biggerHeart', 'wall', 'doubleJump']) out.buys[id] = buy(id);
      // Bigger heart can be bought 3 times in a run, but a pick only once per visit.
      out.twice = buy('biggerHeart');
      psy.command({ type: 'set', offer: ['trampoline', 'magnetSlam', 'overtime'] });
      psy.advance(1);
      for (const id of ['trampoline', 'magnetSlam']) out.buys[id] = buy(id);
      out.prices = Object.fromEntries(S.items.map((id) => [id, [S[id].currency, S[id].price]]));

      // An item at its limit is never offered: many rerolls, every offer checked.
      const atLimit = (st) => S.items.filter((id) => S[id].limit !== null && (st.run.owned[id] ?? 0) >= S[id].limit);
      psy.command({ type: 'set', style: 10000 });
      psy.advance(1);
      const limited = atLimit(psy.state());
      let bad = [];
      let sizes = new Set();
      for (let i = 0; i < 25; i++) {
        psy.command({ type: 'reroll' });
        const st = psy.advance(1);
        sizes.add(st.run.offer.length);
        bad = bad.concat(st.run.offer.filter((id) => limited.includes(id) || id === S.draft.fixed));
      }
      out.limit = { limited, bad, sizes: [...sizes] };

      // Next round: the builds are on the court.
      psy.command({ type: 'nextRound' });
      let s = psy.advance(2);
      out.props = s.props.map((q) => q.kind);
      const tramp = s.props.find((q) => q.kind === 'trampoline');
      out.stats = { rerolls: s.stats.rerolls, skipped: s.stats.skipped.length };

      // Double jump: jump, then press jump twice more while still in the air. One extra jump only. (WO23: the
      // first press is held through the tap window, a full jump; the second double-jumps; the third, with no air
      // jump left, slams.)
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
      const [mx, my] = [4, -5];
      psy.command({ type: 'teleport', x: mx, y: my });
      psy.advance(10);
      for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [2.2, -2.2]]) psy.command({ type: 'addBlocks', at: [mx + dx, my + dy, rules.lootRadius + 0.01] });
      psy.advance(30);
      const dist = (st) => st.blocks.filter((b) => b.state !== 'carried').map((b) => Math.hypot(b.x - st.player.x, b.y - st.player.y));
      psy.clearEvents();
      // (WO23) A full jump, then the slam: jump pressed again at the top. Double jump is owned by now, so the first
      // air press double-jumps; press again at the next top.
      psy.feed({ jump: true }, jumpHold());
      s = psy.advance(1);
      for (let k = 0; k < 2 && !evs('slam').length; k++) {
        for (let i = 0; i < 60 && (s.player.grounded || s.player.vz > 0); i++) s = psy.advance(1);
        psy.feed({ jump: true }, 1);
        s = psy.advance(1);
      }
      for (let i = 0; i < 60 && !evs('slamLand').length; i++) s = psy.advance(1);
      const d0 = dist(psy.state());
      for (let i = 0; i < 25; i++) s = psy.advance(1);
      out.magnet = {
        slam: evs('slamLand').length, magnet: evs('magnet').length, before: d0, after: dist(s), carried: s.chain.length,
        seen: psy.events().map((e) => e.type + (e.action ? `:${e.action}:${e.why ?? ''}` : '')).slice(0, 12),
      };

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
    const sh = await page.evaluate(() => globalThis.__psy.tuning().rules.shop);
    const D = sh.draft;

    // The visit's offer and the panel.
    expect(r.offer.length === D.offer && new Set(r.offer).size === D.offer, `offer ${r.offer.join(', ')}, want ${D.offer} different picks`);
    expect(r.offer.every((id) => sh.items.includes(id) && id !== D.fixed), `offer ${r.offer.join(', ')} has an unknown item or the fixed slot`);
    const wantRows = [...r.offer, 'reroll', D.fixed, 'next'];
    expect(JSON.stringify(r.panel.rows) === JSON.stringify(wantRows), `panel rows ${r.panel.rows.join(', ')}, want ${wantRows.join(', ')}`);
    expect(r.panel.selected === r.offer[0], `the home opened on ${r.panel.selected}, want the first pick`);

    // Patch up's rising price, with the pad.
    const want = [0, 1, 2].map((k) => sh.patchUp.price + sh.patchUp.priceStep * k);
    expect(r.reachedPatch === 'patchUp', `the pad reached ${r.reachedPatch}, want patchUp`);
    expect(JSON.stringify(r.patch.map((p) => p.spent)) === JSON.stringify(want), `Patch up cost ${r.patch.map((p) => p.spent).join(', ')}, want ${want.join(', ')}`);
    expect(r.patch.every((p) => p.hp[1] === p.hp[0] + 1), `Patch up health: ${r.patch.map((p) => p.hp.join('->')).join(', ')}`);
    expect(r.afterUp === 'reroll' && r.afterDown === 'patchUp', `stick up/down chose ${r.afterUp} then ${r.afterDown}`);

    // Rerolls.
    const rr = r.rerolls;
    expect(rr[0].spent === D.rerollPrice && rr[1].spent === D.rerollPrice + D.rerollStep, `rerolls cost ${rr.map((x) => x.spent).join(', ')}, want ${D.rerollPrice}, ${D.rerollPrice + D.rerollStep}`);
    for (const x of rr) {
      expect(x.after.length === D.offer && x.after.every((id) => !x.before.includes(id)), `reroll ${x.before.join(',')} -> ${x.after.join(',')}: want a fresh set`);
    }
    expect(r.rerolledEvents === 2, `${r.rerolledEvents} rerolled events, want 2`);

    // Refusals.
    for (const [name, b, why] of [['Bigger heart twice in one visit', r.twice, 'taken'], ['Bigger heart with no loot', r.poorLoot, 'poor'], ['Double jump with no style', r.poorStyle, 'poor'], ['Magnet slam not on offer', r.notOffered, 'notOffered']]) {
      expect(b.bought === 0 && b.denied.length === 1 && b.denied[0] === why && b.loot === 0 && b.style === 0, `${name}: ${JSON.stringify(b)}, want denied (${why}) and nothing spent`);
    }
    expect(r.poorReroll.denied[0] === 'poor' && r.poorReroll.offerKept && r.poorReroll.style === 0, `reroll with no style: ${JSON.stringify(r.poorReroll)}`);

    // Purchases and effects.
    for (const [id, b] of Object.entries(r.buys)) {
      const [cur, price] = r.prices[id];
      expect(b.bought === 1 && b.owned === 1, `${id}: not bought (${JSON.stringify(b)})`);
      expect(b[cur] === -price && b[cur === 'loot' ? 'style' : 'loot'] === 0, `${id}: spent ${b.loot} loot and ${b.style} style, want ${price} ${cur}`);
    }
    const bh = r.buys.biggerHeart;
    expect(bh.maxHp[1] === bh.maxHp[0] + 1 && bh.hp[1] === bh.hp[0] + 1, `Bigger heart: max ${bh.maxHp.join('->')}, health ${bh.hp.join('->')}`);
    expect(r.limit.bad.length === 0, `items at their limit (${r.limit.limited.join(', ')}) were offered: ${r.limit.bad.join(', ')}`);
    expect(r.limit.limited.length >= 4 && r.limit.sizes.length === 1 && r.limit.sizes[0] === D.offer, `limit test: ${JSON.stringify(r.limit)}`);
    expect(r.stats.rerolls === 2 + 25, `stats.rerolls ${r.stats.rerolls}, want 27`);
    expect(r.props.includes('trampoline') && r.props.includes('wallPiece'), `round 2's court has ${r.props.join(', ') || 'nothing'}, want the wall and the trampoline`);
    expect(r.doubleJump.jumps === 1 && r.doubleJump.doubles === 1 && r.doubleJump.grounded, `three presses gave ${r.doubleJump.jumps} jump(s) and ${r.doubleJump.doubles} double jump(s), want 1 and 1, then landing`);
    const m = r.magnet;
    const sum = (a) => a.reduce((x, y) => x + y, 0);
    expect(m.slam === 1 && m.magnet === 1, `slam landings ${m.slam}, magnet pulls ${m.magnet}, want 1 each (events: ${m.seen.join(', ')})`);
    const pulled = m.before.length - m.after.length + m.after.filter((d, i) => d < m.before[i]).length;
    expect(m.carried > 0 || sum(m.after) < sum(m.before) - 1, `magnet slam: blocks ${m.before.map((d) => d.toFixed(1)).join(',')} -> ${m.after.map((d) => d.toFixed(1)).join(',')}`);
    expect(r.trampoline.launches >= 1 && r.trampoline.peak > 4, `trampoline: ${r.trampoline.launches} launches, peak ${r.trampoline.peak.toFixed(2)}, want above 4`);

    // Same seed, same offers.
    const a = await offersOnce(game);
    const b = await offersOnce(game);
    expect(JSON.stringify(a) === JSON.stringify(b), `same seed, different offers: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
    expect(JSON.stringify(a[0]) === JSON.stringify(r.offer), `a fresh run's first offer ${a[0].join(',')} differs from ${r.offer.join(',')}`);

    return `offer ${r.offer.join(', ')} (+ Patch up); Patch up cost ${want.join(', ')}; rerolls cost ${rr.map((x) => x.spent).join(', ')}, fresh sets; ` +
      `5 refusals spent nothing; ${r.limit.limited.length} items at their limit never offered in 25 rerolls; same seed, same offers (${a.map((o) => o.join('/')).join(' | ')}); ` +
      `WO8 effects: double jump peak ${r.doubleJump.peak.toFixed(2)}, magnet pulled ${pulled} of ${m.before.length}, trampoline peak ${r.trampoline.peak.toFixed(2)}`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, shop);

// The seven items WO9 adds, each bought and doing what it says, against a baseline measured without it:
//   Stack armour: a charge hit scatters 2 blocks (4 without).
//   Sticky stack: a clinging hugger shakes blocks loose half as often (the gap between shakes doubles).
//   Overtime: the next round is 10 s longer.
//   Decoys: two decoy blocks on the court; the player can't pick one up; a grabber takes one, pops and is dizzy.
//   Second hole: a bank there scores, as a bank in the main hole does.
//   Springy stomp: a held-jump stomp bounces higher than without, and gives the double jump back.
//   Pal: a grabber carrying the player's block drops it when Pal reaches it.
// Round 1 measures the baseline; the home buys six of them (and Double jump); round 2 tests them; Pal is bought
// at the next visit and tested alone in round 3. The empty court: only what the check adds.
import { expect, openGame, runIfMain, settle } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

export default async function items(game) {
  // (WO16) The timed loop is shelved: it buys these items at home, so it runs on #timed. The target loop applies
  // the same items through the pick (target.mjs).
  // (WO17) #classic too: the second hole's bank is checked in WO16 points.
  const { page, errors } = await openGame(game, { mode: 'run', hash: 'timed+classic' });
  try {
    const r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { walkTo, pickUpRow, toHome, evs } = eval(DRIVE);
      const rules = psy.tuning().rules;
      const sps = psy.stepsPerSecond;
      const out = {};
      const clear = () => {
        psy.command({ type: 'clearDefenders' });
        psy.feed({});
        psy.advance(30);
        psy.clearEvents();
      };
      // Teleport to (x, y), pick up n blocks, stand still.
      const load = (n, x, y) => {
        psy.command({ type: 'teleport', x, y });
        psy.advance(10);
        return pickUpRow(n).chain.length;
      };
      // A charge hit while carrying 6: how many blocks it scattered.
      const hitLoss = () => {
        clear();
        load(6, -6, 6);
        const p = psy.state().player;
        psy.command({ type: 'addDefender', kind: 'bumper', at: [p.x + 4, p.y] });
        for (let i = 0; i < 20 * sps && !evs('hit').length; i++) psy.advance(1);
        const hit = evs('hit')[0];
        return hit ? hit.lost : null;
      };
      // A hugger clinging on to a stack of 6: the seconds between its first two shakes.
      const shakeGap = () => {
        clear();
        load(6, 6, 6);
        const p = psy.state().player;
        psy.command({ type: 'addDefender', kind: 'hugger', at: [p.x - 2, p.y] });
        const at = [];
        for (let i = 0; i < 15 * sps && !evs('unhug').length; i++) {
          const s = psy.advance(1);
          const drops = psy.events().filter((e) => e.type === 'drop' && e.reason === 'hug').length;
          if (drops > at.length) at.push(s.tick);
        }
        return { drops: at.length, gap: at.length >= 2 ? (at[1] - at[0]) / sps : null };
      };
      // Fall onto a bumper's head with jump held: the bounce's peak. spendDouble: use the double jump first;
      // returns the air jumps just before and just after the stomp.
      const stomp = (spendDouble) => {
        clear();
        psy.command({ type: 'addDefender', kind: 'bumper', at: [6, -2] });
        psy.advance(5);
        const d = psy.state().defenders[0];
        psy.command({ type: 'teleport', x: d.x, y: d.y, z: 1.7 });
        psy.advance(1);
        psy.clearEvents();
        let s = psy.state();
        let before = null;
        let after = null;
        let peak = 0;
        let stomped = -1;
        for (let i = 0; i < 4 * sps; i++) {
          psy.feed({ jump: spendDouble ? i !== 1 : true });
          const prev = s;
          s = psy.advance(1);
          if (stomped < 0 && evs('stomp').length) {
            stomped = i;
            before = prev.player.airJumps;
            after = s.player.airJumps;
          }
          // The first bounce only: up to its top (the player may land on the dizzy bumper again after).
          if (stomped >= 0) peak = Math.max(peak, s.player.z);
          if (stomped >= 0 && i > stomped && s.player.vz <= 0) break;
        }
        psy.feed({});
        return { stomps: Math.min(1, evs('stomp').length), doubles: evs('doubleJump').length, peak, before, after };
      };
      const buyAll = (ids) => {
        psy.command({ type: 'set', loot: 999, style: 999 });
        for (let k = 0; k < ids.length; k += 3) {
          psy.command({ type: 'set', offer: ids.slice(k, k + 3) });
          for (const id of ids.slice(k, k + 3)) psy.command({ type: 'buy', item: id });
          psy.advance(1);
        }
        return psy.state().run.owned;
      };

      // --- Round 1: the baseline ---
      psy.command({ type: 'set', hp: 99, maxHp: 99, timeLeft: 999 });
      psy.advance(1);
      out.base = { lost: hitLoss(), shake: shakeGap(), stomp: stomp(false), time: rules.round.time };

      // --- Home: buy six of the seven, and Double jump (so Springy stomp has a jump to give back) ---
      clear();
      toHome();
      const six = ['stackArmour', 'stickyStack', 'overtime', 'decoy', 'secondHole', 'springyStomp', 'doubleJump'];
      out.owned = buyAll(six);
      psy.clearEvents();
      psy.command({ type: 'nextRound' });
      let s = psy.advance(1);
      out.roundStart = evs('roundStart')[0] ?? null;
      out.timeLeft = s.run.timeLeft;
      out.holes = s.holes;
      out.decoys = s.blocks.filter((b) => b.decoy).length;
      psy.command({ type: 'set', timeLeft: 999 });
      psy.advance(1);

      // Second hole: bank 2 blocks there (first, so no streak is running).
      {
        psy.clearEvents();
        load(2, -5, -8);
        const h = s.holes[1];
        walkTo(h.x, h.y, 0.2, 600, () => evs('bank').length > 0);
        psy.advance(20);
        const b = evs('bank')[0] ?? null;
        out.secondHole = b ? { main: b.main, hx: b.hx, hy: b.hy, n: b.n, points: b.points } : null;
      }

      // Decoys: the player walks over one and can't pick it up; a grabber takes both, popping each time.
      {
        clear();
        const decoy = psy.state().blocks.find((b) => b.decoy);
        psy.command({ type: 'teleport', x: decoy.x, y: decoy.y });
        s = psy.advance(40);
        out.decoyPick = { carried: s.chain.length, still: s.blocks.filter((b) => b.decoy).length };
        psy.command({ type: 'teleport', x: -8, y: 6 });
        psy.command({ type: 'addDefender', kind: 'grabber', at: [decoy.x + 3, decoy.y] });
        psy.advance(2);
        psy.clearEvents();
        const pops = [];
        for (let i = 0; i < 30 * sps && pops.length < 2; i++) {
          s = psy.advance(1);
          const now = evs('decoyPop').length;
          if (now > pops.length) pops.push({ dizzy: s.defenders[0]?.dizzy ?? 0 });
        }
        out.decoyPops = { pops, left: s.blocks.filter((b) => b.decoy).length, words: evs('dizzy').filter((e) => e.word === 'decoy').length };
      }

      out.items = { lost: hitLoss(), shake: shakeGap(), stomp: stomp(false), stompDouble: stomp(true) };

      // --- Home: buy Pal; round 3 ---
      clear();
      toHome();
      buyAll(['pal']);
      psy.command({ type: 'nextRound' });
      s = psy.advance(1);
      out.pals = s.pals.length;
      psy.command({ type: 'set', timeLeft: 999 });
      // Decoys are back each round: let a grabber pop them first, then load up and let it steal.
      clear();
      const n = load(3, -4, 6);
      let p = psy.state().player;
      psy.command({ type: 'addDefender', kind: 'grabber', at: [p.x + 5, p.y - 3] });
      for (let i = 0; i < 30 * sps && evs('decoyPop').length < 2; i++) psy.advance(1);
      for (let i = 0; i < 30 * sps && !evs('steal').length; i++) psy.advance(1);
      const stolen = evs('steal').length;
      for (let i = 0; i < 15 * sps && !evs('palSave').length && !evs('gone').length; i++) s = psy.advance(1);
      psy.advance(10);
      s = psy.state();
      out.pal = {
        loaded: n, stolen, saves: evs('palSave').length, gone: evs('gone').length,
        drops: evs('drop').filter((e) => e.reason === 'grabber').length, palSaves: s.stats.palSaves,
        grabberLoot: s.defenders.find((d) => d.type === 'grabber')?.loot ?? null,
      };
      return out;
    }, DRIVE);
    await settle(page);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    const sh = await page.evaluate(() => globalThis.__psy.tuning().rules);
    const S = sh.shop;
    const B = r.base;
    const I = r.items;

    // Stack armour.
    expect(B.lost === sh.hitScatter, `without Stack armour a hit scattered ${B.lost}, want ${sh.hitScatter}`);
    expect(I.lost === sh.hitScatter - S.stackArmour.scatterLess, `with Stack armour a hit scattered ${I.lost}, want ${sh.hitScatter - S.stackArmour.scatterLess}`);
    // Sticky stack.
    const near = (a, b) => Math.abs(a - b) < 0.05;
    expect(B.shake.gap !== null && near(B.shake.gap, sh.hugger.shakeEvery), `without Sticky stack the shakes came ${B.shake.gap} s apart, want ${sh.hugger.shakeEvery}`);
    expect(I.shake.gap !== null && near(I.shake.gap, sh.hugger.shakeEvery * S.stickyStack.shakeScale), `with Sticky stack the shakes came ${I.shake.gap} s apart, want ${sh.hugger.shakeEvery * S.stickyStack.shakeScale}`);
    // Overtime.
    const want = sh.round.time + S.overtime.seconds;
    expect(r.roundStart?.time === want && Math.abs(r.timeLeft - want) < 0.05, `round 2 with Overtime: ${r.roundStart?.time} s (${r.timeLeft.toFixed(2)} left after a step), want ${want}`);
    // Second hole.
    const h2 = sh.builds.secondHole;
    expect(r.holes.length === 2 && r.holes[1].x === h2.x && r.holes[1].y === h2.y && r.holes[1].r === h2.radius, `holes in round 2: ${JSON.stringify(r.holes)}`);
    expect(r.secondHole && r.secondHole.main === false && r.secondHole.n === 2 && r.secondHole.points === 2 * sh.pointsPerBlock, `bank in the second hole: ${JSON.stringify(r.secondHole)}`);
    // Decoys.
    expect(r.decoys === S.decoy.count, `${r.decoys} decoys at the start of round 2, want ${S.decoy.count}`);
    expect(r.decoyPick.carried === 0 && r.decoyPick.still === S.decoy.count, `walking over a decoy: carried ${r.decoyPick.carried}, decoys left ${r.decoyPick.still}`);
    const pops = r.decoyPops.pops;
    expect(pops.length === 2 && r.decoyPops.left === 0, `a grabber popped ${pops.length} decoys, ${r.decoyPops.left} left; want 2 and 0`);
    expect(pops.every((x) => Math.abs(x.dizzy - S.decoy.dizzy) < 0.05) && r.decoyPops.words === 2, `after each pop the grabber was dizzy ${pops.map((x) => x.dizzy.toFixed(2)).join(', ')} s (want ${S.decoy.dizzy}), words ${r.decoyPops.words}`);
    // Springy stomp.
    expect(B.stomp.stomps === 1 && I.stomp.stomps === 1, `stomps: ${B.stomp.stomps} without, ${I.stomp.stomps} with`);
    expect(I.stomp.peak > B.stomp.peak + 0.5, `stomp bounce peak ${B.stomp.peak.toFixed(2)} without Springy stomp, ${I.stomp.peak.toFixed(2)} with: want clearly higher`);
    const D = I.stompDouble;
    expect(D.doubles === 1 && D.stomps === 1 && D.before === 0 && D.after === 1, `double jump spent then stomp: ${JSON.stringify(D)}; want the air jump 0 before the stomp and 1 after`);
    // Pal.
    expect(r.pals === 1, `${r.pals} pals in round 3, want 1`);
    const P = r.pal;
    expect(P.loaded === 3 && P.stolen >= 1, `Pal test setup: carried ${P.loaded}, steals ${P.stolen}`);
    expect(P.saves >= 1 && P.palSaves >= 1 && P.gone === 0 && P.drops >= 1 && P.grabberLoot === null, `Pal: ${JSON.stringify(P)}; want a save, the grabber's block dropped, none carried out`);

    return `armour: hit scattered ${I.lost} (${B.lost} without); sticky: shakes ${I.shake.gap.toFixed(2)} s apart (${B.shake.gap.toFixed(2)}); overtime: ${r.roundStart.time} s; ` +
      `second hole banked ${r.secondHole.n} for ${r.secondHole.points}; decoys: not pickable, a grabber popped both (dizzy ${S.decoy.dizzy} s); ` +
      `springy stomp peak ${I.stomp.peak.toFixed(2)} (${B.stomp.peak.toFixed(2)} without), double jump ${D.before} -> ${D.after}; Pal made a grabber drop (${P.saves} save)`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, items);

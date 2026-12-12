// WO6 creature art: with looks.creatureArt on, the game boots with no shader errors and every skin patch
// applied; for the player and each defender type, each sim state shows the expression the map in
// src/tuning/creatures.js names; a stolen block is drawn inside its grabber; the stack starts on the crown.
// Expressions are read after a drawn frame (settle), since they are drawing, not sim.
import { expect, openGame, runIfMain, settle } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

// In-page helpers, shipped as source: run until a condition, find a defender, stomp one from above.
const HELP = `(() => {
  const psy = globalThis.__psy;
  const until = (cond, max = 600) => {
    for (let i = 0; i < max; i++) {
      const s = psy.advance(1);
      if (cond(s, psy.events())) return s;
    }
    return null;
  };
  const def = (s, id) => s.defenders.find((d) => d.id === id);
  const add = (kind, dx, dy) => {
    const p = psy.state().player;
    psy.command({ type: 'addDefender', kind, at: [p.x + dx, p.y + dy] });
    psy.advance(1);
    const s = psy.state();
    return s.defenders[s.defenders.length - 1].id;
  };
  // Drop the player onto a defender's head, aiming where it will be after the fall; true once stomped.
  const stomp = (id) => {
    const T = psy.tuning();
    for (let tries = 0; tries < 5; tries++) {
      psy.clearEvents();
      // The snapshot has no velocity or radius: take them from two states in a row and from tuning.
      const a = def(psy.state(), id);
      const d = def(psy.advance(1), id);
      const hz = psy.stepsPerSecond;
      const r = T.rules[d.type].radius;
      const drop = 1.2;
      const fall = Math.sqrt((2 * drop) / T.feel.gravity);
      psy.command({ type: 'teleport', x: d.x + (d.x - a.x) * hz * fall, y: d.y + (d.y - a.y) * hz * fall, z: d.z + r + drop });
      if (until((s, ev) => ev.some((e) => e.type === 'stomp' && e.id === id), 90)) return true;
    }
    return false;
  };
  return { psy, until, def, add, stomp };
})()`;

export default async function creatures(game) {
  const shown = []; // { who, state, want, got }
  const allErrors = [];
  const notes = [];
  const total = { gummy: 0, fur: 0, applied: 0, missing: [], per: null };

  // Open a page, then run steps: each runs sim code in the page, then a frame is drawn and the expressions read.
  async function withPage(fn) {
    // (WO17) #classic: the player's states include slamming while carrying, which Rift rules deny.
    // (WO27) #gummy: this check tests the gummy and fur skins (clay.mjs tests the clay look). (WO29) Gummy is the
    // default again; the word is kept (it still means gummy) so the check says what it tests.
    const { page, errors, consoleErrors } = await openGame(game, { hash: 'classic+gummy' });
    try {
      const art = await page.evaluate(() => !!globalThis.__psy.creatures);
      expect(art, 'the check hook has no creature report: is looks.creatureArt off?');
      const states = await page.evaluate(() => globalThis.__psy.creatures.states);
      const step = async (code, arg) => {
        const r = await page.evaluate(([HELP, DRIVE, code, arg]) => {
          const h = eval(HELP);
          const drive = eval(DRIVE);
          return eval(`(${code})`)(h, drive, arg);
        }, [HELP, DRIVE, code.toString(), arg ?? null]);
        await settle(page);
        const ex = await page.evaluate(() => globalThis.__psy.creatures.expressions());
        return { r, ex };
      };
      const see = (who, state, want, got) => shown.push({ who, state, want, got });
      await fn({ page, step, states, see });
      await settle(page);
      const patches = await page.evaluate(() => ({ p: globalThis.__psy.creatures.patches(), per: globalThis.__psy.creatures.patchesPerCompile }));
      allErrors.push(...errors.map((e) => 'page: ' + e), ...consoleErrors.map((e) => 'console: ' + e));
      // Add up the skin patches over every page.
      total.per = patches.per;
      total.gummy += patches.p.compiles.gummy;
      total.fur += patches.p.compiles.fur;
      total.applied += patches.p.applied;
      total.missing.push(...patches.p.missing);
    } finally {
      await page.close();
    }
  }

  // --- The player ---
  let stackAt = null;
  const fogs = [];
  await withPage(async ({ page, step, states, see }) => {
    const P = states.player;
    let o = await step(({ psy }) => psy.advance(1));
    see('player', 'standing', P.rest, o.ex.player);

    o = await step((h, drive) => drive.pickUpRow(3).chain.length);
    expect(o.r === 3, `picked up ${o.r} blocks, want 3`);
    see('player', 'carrying', P.carry, o.ex.player);
    // (WO16) Carried spheres are inside the player (rules.carryShow 'inside'): after the absorb, every one is
    // hidden. The crown is still measured (the shelved stack would start there).
    await page.waitForTimeout(900);
    stackAt = await page.evaluate(() => {
      const psy = globalThis.__psy;
      const s = psy.state();
      return { crown: psy.creatures.crown(), carried: s.chain.map((id) => psy.creatures.blockAt(id)), p: s.player, show: psy.tuning().rules.carryShow };
    });

    o = await step(({ psy, until }) => {
      // (WO13) A wind-up comes first; the stick stays right so the tackle aims right when it ends.
      psy.feed({ stick: [1, 0], tackle: true }, 1);
      psy.advance(1);
      psy.feed({ stick: [1, 0] });
      const s = until((q) => q.player.phase === 'tackle', 30);
      psy.feed({});
      return s?.player.phase;
    });
    see('player', 'tackle', P.tackle, o.ex.player);
    o = await step(({ until }) => until((s) => s.player.phase === 'slide', 40)?.player.phase);
    see('player', 'slide', P.slide, o.ex.player);

    o = await step(({ psy, until }) => {
      until((s) => s.player.phase === 'none' && s.player.tackleCooldown <= 0 && s.player.grounded, 200);
      // (WO23) A full jump (held through the tap window), then the slam: jump pressed again in the air.
      psy.feed({ jump: true }, Math.ceil(psy.tuning().feel.chargeJump.tapTime * psy.stepsPerSecond) + 2);
      until((s) => !s.player.grounded, 30);
      until((s) => s.player.vz <= 1, 60);
      psy.feed({ jump: true }, 1);
      psy.clearEvents();
      return until((s) => s.player.slamming, 3)?.player.slamming;
    });
    expect(o.r, 'the slam never started');
    see('player', 'slam falling', P.slamFall, o.ex.player);
    o = await step(({ until }) => !!until((s, ev) => ev.some((e) => e.type === 'slamLand'), 90));
    see('player', 'slam landing', P.slamLand, o.ex.player);

    // Bank the stack: a short burst of the bank face.
    await page.waitForTimeout(1000); // let the slam reaction run out first
    o = await step(({ psy, until }, drive) => {
      psy.clearEvents();
      const b = psy.tuning().rules.bankRadius;
      drive.walkTo(0, 0, b * 0.5, 600, (s) => s.chain.length === 0);
      return until((s, ev) => ev.some((e) => e.type === 'bank' || e.type === 'dunk'), 30) ? true : psy.events().some((e) => e.type === 'bank');
    });
    expect(o.r, 'the stack never banked');
    see('player', 'bank', P.banked, o.ex.player);

    // WO7: fog never touches the court. From the drawn camera, every point of the court (and its rim) is
    // nearer than the fog's near distance. Checked with the player in the middle and out by the rim.
    for (const at of [[0, -3], [9, 4]]) {
      // (Steps frozen by the bank's hit-stop take no commands, so run a second of steps after the teleport.)
      await page.evaluate((at) => { const psy = globalThis.__psy; psy.advance(psy.stepsPerSecond); psy.command({ type: 'teleport', x: at[0], y: at[1] }); psy.advance(psy.stepsPerSecond); }, at);
      await page.waitForTimeout(1200); // the camera eases after the player in real time
      fogs.push(await page.evaluate(() => ({ fog: globalThis.__psy.creatures.fog(), t: globalThis.__psy.tuning() })));
    }
  });

  // --- Bumper: stalk, wind-up, charge, its hit on the player, dizzy, stomped ---
  await withPage(async ({ page, step, states, see }) => {
    const B = states.bumper;
    let o = await step(({ add }) => add('bumper', 6, 0));
    const id = o.r;
    see('bumper', 'stalk', B.stalk, o.ex[id]);
    o = await step(({ until, def }, d, id) => until((s) => def(s, id).st === 'wind', 900)?.defenders.length, id);
    see('bumper', 'wind-up', B.wind, o.ex[id]);
    o = await step(({ until, def }, d, id) => until((s) => def(s, id).st === 'charge', 120)?.defenders.length, id);
    see('bumper', 'charge', B.charge, o.ex[id]);
    o = await step(({ psy, until }) => { psy.clearEvents(); return !!until((s, ev) => ev.some((e) => e.type === 'hit'), 900); });
    expect(o.r, 'the bumper never hit the player');
    see('player', 'hit by a charge', states.player.hit, o.ex.player);

    o = await step(({ until, def }, d, id) => until((s) => s.player.safe <= 0 && s.player.tackleCooldown <= 0 && def(s, id).dizzy <= 0, 400), id);
    // Reactions (a stomp while it was knocked about) run in real time: let them run out before tackling.
    await page.waitForTimeout(1100);
    o = await step(({ psy, until, def }, d, id) => {
      psy.clearEvents();
      const s = psy.state();
      const b = def(s, id);
      psy.command({ type: 'teleport', x: b.x - 2.4, y: b.y });
      psy.advance(1);
      // (WO13) Hold the stick through the wind-up so the tackle aims at the bumper.
      psy.feed({ stick: [1, 0], tackle: true }, 1);
      psy.advance(1);
      psy.feed({ stick: [1, 0] }, Math.ceil(psy.tuning().feel.dashWindup.time * psy.stepsPerSecond) + 1);
      const hit = until((s2) => def(s2, id).dizzy > 0, 60);
      return hit && !psy.events().some((e) => e.type === 'stomp');
    }, id);
    expect(o.r, 'the tackle never left the bumper dizzy (without a stomp)');
    see('bumper', 'dizzy', B.dizzy, o.ex[id]);
    o = await step(({ until, def, stomp }, d, id) => { until((s) => def(s, id).dizzy <= 0, 400); return stomp(id); }, id);
    expect(o.r, 'the player never stomped the bumper');
    see('bumper', 'stomped', B.stomped, o.ex[id]);
  });

  // --- Grabber: rest, holding a stolen block (drawn in its gut), tagged and dizzy, stomped ---
  let gut = null;
  await withPage(async ({ page, step, states, see }) => {
    const G = states.grabber;
    let o = await step((h, drive) => drive.pickUpRow(2).chain.length);
    o = await step(({ add }) => add('grabber', 6, 0));
    const id = o.r;
    see('grabber', 'chasing', G.rest, o.ex[id]);
    o = await step(({ psy, until }) => { psy.clearEvents(); until((s, ev) => ev.some((e) => e.type === 'steal'), 900); return psy.events().find((e) => e.type === 'steal')?.block ?? null; });
    expect(o.r !== null, 'the grabber never stole a block');
    const block = o.r;
    see('grabber', 'holding a block', G.holding, o.ex[id]);
    gut = await page.evaluate(([id, block]) => {
      const psy = globalThis.__psy;
      const d = psy.state().defenders.find((q) => q.id === id);
      return { d, r: psy.tuning().rules.grabber.radius, at: psy.creatures.blockAt(block), gut: psy.creatures.gut(id) };
    }, [id, block]);

    o = await step(({ psy, until, def }, d, id) => {
      psy.advance(Math.ceil(psy.tuning().rules.grabber.stealGrace * psy.stepsPerSecond) + 2);
      const g = def(psy.state(), id);
      const g2 = def(psy.advance(1), id);
      const dx = g2.x - g.x;
      const dy = g2.y - g.y;
      const m = Math.hypot(dx, dy) || 1;
      const ahead = psy.tuning().rules.grabber.radius + psy.state().player.radius + 0.05;
      psy.command({ type: 'teleport', x: g2.x + (dx / m) * ahead, y: g2.y + (dy / m) * ahead });
      return until((s) => def(s, id).dizzy > 0, 20)?.defenders.length;
    }, id);
    expect(o.r, 'touching the grabber never left it dizzy');
    see('grabber', 'tagged, dizzy', G.dizzy, o.ex[id]);
    o = await step(({ until, def, stomp }, d, id) => { until((s) => def(s, id).dizzy <= 0, 400); return stomp(id); }, id);
    expect(o.r, 'the player never stomped the grabber');
    see('grabber', 'stomped', G.stomped, o.ex[id]);
  });

  // --- Hugger: rest, latched (and the player's scared face), dizzy, stomped ---
  await withPage(async ({ page, step, states, see }) => {
    const H = states.hugger;
    let o = await step(({ add }) => add('hugger', 5, 0));
    const id = o.r;
    see('hugger', 'walking', H.rest, o.ex[id]);
    o = await step(({ until, def }, d, id) => until((s) => def(s, id).latched, 600)?.defenders.length, id);
    expect(o.r, 'the hugger never latched on');
    see('hugger', 'latched', H.latched, o.ex[id]);
    see('player', 'hugged', states.player.hugged, o.ex.player);

    o = await step(({ psy, until, def }, d, id) => {
      until((s) => !def(s, id).latched, 600);
      until((s) => def(s, id).dizzy <= 0 && s.player.tackleCooldown <= 0, 400);
      const s = psy.state();
      const g = def(s, id);
      psy.command({ type: 'teleport', x: g.x - 2.4, y: g.y });
      psy.advance(1);
      // (WO13) Hold the stick through the wind-up so the tackle aims at the hugger.
      psy.feed({ stick: [1, 0], tackle: true }, 1);
      psy.advance(1);
      psy.feed({ stick: [1, 0] }, Math.ceil(psy.tuning().feel.dashWindup.time * psy.stepsPerSecond) + 1);
      return until((s2) => def(s2, id).dizzy > 0, 60)?.defenders.length;
    }, id);
    expect(o.r, 'the tackle never left the hugger dizzy');
    see('hugger', 'dizzy', H.dizzy, o.ex[id]);
    o = await step(({ until, def, stomp }, d, id) => { until((s) => def(s, id).dizzy <= 0, 400); return stomp(id); }, id);
    expect(o.r, 'the player never stomped the hugger');
    see('hugger', 'stomped', H.stomped, o.ex[id]);
    void page;
  });

  expect(allErrors.length === 0, `errors while drawing creatures: ${allErrors.slice(0, 3).join(' | ')}`);
  expect(total.missing.length === 0, `skin patches not applied: ${total.missing.join('; ')}`);
  expect(total.gummy > 0 && total.fur > 0, `skins compiled: gummy ${total.gummy}, fur ${total.fur}`);
  const wantApplied = total.gummy * total.per.gummy + total.fur * total.per.fur;
  expect(total.applied === wantApplied, `${total.applied} skin patches applied, want ${wantApplied}`);
  const wrong = shown.filter((s) => s.got !== s.want);
  expect(wrong.length === 0, wrong.map((s) => `${s.who} ${s.state} shows ${s.got}, want ${s.want}`).join('; '));

  // The stolen block sits in the grabber's gut: inside its collision ball, and drawn smaller than loose loot.
  const gd = Math.hypot(gut.at.x - gut.d.x, gut.at.y - gut.d.y, gut.at.z - gut.d.z);
  expect(gut.gut && Math.hypot(gut.at.x - gut.gut.x, gut.at.y - gut.gut.y, gut.at.z - gut.gut.z) < 1e-3, 'the stolen block is not drawn at the gut');
  expect(gd < gut.r, `the stolen block is drawn ${gd.toFixed(2)} from the grabber's centre, outside its body (radius ${gut.r})`);

  // (WO16) Carried spheres are drawn inside the player: absorbed, so hidden. (The WO6 test, that the stack
  // starts on the crown, applies only with the shelved carryShow 'stack'.)
  const s = stackAt;
  expect(s.show === 'inside', `rules.carryShow is ${s.show}, want 'inside'`);
  expect(s.carried.length === 3 && s.carried.every((b) => b && !b.visible),
    `carried spheres drawn: ${JSON.stringify(s.carried.map((b) => b && b.visible))}, want all 3 hidden inside the player`);
  // The fog's near distance is beyond every point of the court and its rim (sampled round the rim's outer edge,
  // at the floor and at the rim's top; the farthest point of a disc from any camera is on its edge).
  for (const { fog, t } of fogs) {
    const R = t.rules.courtRadius + t.looks.rimWidth;
    const c = fog.camera;
    let far = 0;
    for (let i = 0; i < 720; i++) {
      const a = (i / 720) * Math.PI * 2;
      for (const y of [0, t.looks.rimHeight]) far = Math.max(far, Math.hypot(R * Math.cos(a) - c.x, y - c.y, R * Math.sin(a) - c.z));
    }
    expect(fog.near > far, `fog starts ${fog.near.toFixed(2)} from the camera, inside the court (its farthest point is ${far.toFixed(2)})`);
    notes.push(`camera at (${c.x.toFixed(1)}, ${c.z.toFixed(1)}): fog starts ${fog.near.toFixed(1)} away, ${(fog.near - far).toFixed(1)} past the court's farthest point`);
  }
  notes.push(`${shown.length} states showed their expressions`, `${total.applied} skin patches applied (${total.gummy} gummy and ${total.fur} fur compiles)`,
    `stolen block ${gd.toFixed(2)} from the grabber's centre`, `crown ${(s.crown.z - s.p.z).toFixed(2)} above the feet`);
  return notes.join('; ');
}

runIfMain(import.meta.url, creatures);

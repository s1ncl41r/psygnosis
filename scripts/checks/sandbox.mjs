// The sandbox buttons, clicked with the mouse: each adds or removes what it says, and the caps hold
// (rules.maxDefenders, rules.maxBlocks, rules.maxPropBodies). (WO9) The bar hides in the run.
import { expect, openGame, runIfMain, settle, text } from '../lib/harness.mjs';

const COUNTS = () => {
  const s = globalThis.__psy.advance(1);
  const kinds = (list, key) => list.reduce((o, q) => ({ ...o, [q[key]]: (o[q[key]] ?? 0) + 1 }), {});
  return { defenders: s.defenders.length, dKinds: kinds(s.defenders, 'type'), blocks: s.blocks.length, props: s.props.length, pKinds: kinds(s.props, 'kind'), mode: s.mode };
};

export default async function sandbox(game) {
  const { page, errors } = await openGame(game);
  try {
    const click = async (id, times = 1) => {
      for (let i = 0; i < times; i++) await page.click(`#sandbox button:text-is("${text(id)}")`);
      return page.evaluate(COUNTS);
    };
    const caps = await page.evaluate(() => {
      const r = globalThis.__psy.tuning().rules;
      return { defenders: r.maxDefenders, blocks: r.maxBlocks, props: r.maxPropBodies };
    });
    const log = {};
    // Sandbox mode, empty court.
    log.bumper = await click('sandbox.bumper');
    log.grabber = await click('sandbox.grabber');
    log.hugger = await click('sandbox.hugger');
    log.leaper = await click('sandbox.leaper'); // (WO12)
    // (WO24) The arena's creatures; a swarm brings rules.swarm.count mites.
    log.spitter = await click('sandbox.spitter');
    log.splitter = await click('sandbox.splitter');
    log.shielder = await click('sandbox.shielder');
    log.swarm = await click('sandbox.swarm');
    const mites = await page.evaluate(() => globalThis.__psy.tuning().rules.swarm.count);
    log.clearDefenders = await click('sandbox.clearDefenders');
    log.blocks = await click('sandbox.blocks');
    log.ball = await click('sandbox.ball');
    log.crates = await click('sandbox.crates');
    log.ramp = await click('sandbox.ramp');
    log.clearProps = await click('sandbox.clearProps');
    // (WO16) Drop a pickup, twice: the first two kinds in rules.pickups.order.
    await click('sandbox.pickup', 2);
    log.pickups = await page.evaluate(() => ({ kinds: globalThis.__psy.state().pickups.map((q) => q.kind), order: globalThis.__psy.tuning().rules.pickups.order }));
    // Caps.
    log.capDefenders = await click('sandbox.bumper', caps.defenders + 3);
    log.capBlocks = await click('sandbox.blocks', Math.ceil(caps.blocks / 10) + 2);
    log.capProps = await click('sandbox.crates', Math.ceil(caps.props / 9) + 2);

    // The run (WO9): the bar is hidden, since it hands out free loot in a timed economy. (WO19) The button then
    // goes to the pitch (no bar there either), and from there back to the sandbox, where it shows again.
    const shown = () => page.evaluate(() => globalThis.__psy.sandboxBarShown());
    const inSandbox = await shown();
    await page.click('#modeBtn');
    const runMode = await page.evaluate(() => globalThis.__psy.advance(1).mode);
    const inRun = await shown();
    await page.click('#modeBtn');
    const pitchMode = await page.evaluate(() => globalThis.__psy.advance(1).mode);
    const inPitch = await shown();
    // (WO24) Then the arena (no bar: it's a run). (WO23) Downward is shelved and skipped: back to the sandbox.
    await page.click('#modeBtn');
    const arenaMode = await page.evaluate(() => globalThis.__psy.advance(1).mode);
    const inArena = await shown();
    await page.click('#modeBtn');
    const backMode = await page.evaluate(() => globalThis.__psy.advance(1).mode);
    const backAgain = await shown();
    await settle(page);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    const one = (c, kind) => c.dKinds[kind] === 1;
    expect(log.bumper.defenders === 1 && one(log.bumper, 'bumper'), 'Add bumper did not add one bumper');
    expect(log.grabber.defenders === 2 && one(log.grabber, 'grabber'), 'Add grabber did not add one grabber');
    expect(log.hugger.defenders === 3 && one(log.hugger, 'hugger'), 'Add hugger did not add one hugger');
    expect(log.leaper.defenders === 4 && one(log.leaper, 'leaper'), 'Add leaper did not add one leaper');
    expect(log.spitter.defenders === 5 && one(log.spitter, 'spitter'), 'Add spitter did not add one spitter');
    expect(log.splitter.defenders === 6 && one(log.splitter, 'splitter'), 'Add splitter did not add one splitter');
    expect(log.shielder.defenders === 7 && one(log.shielder, 'shielder'), 'Add shielder did not add one shielder');
    expect(log.swarm.defenders === 7 + mites && log.swarm.dKinds.mite === mites, `Add swarm added ${log.swarm.dKinds.mite ?? 0} mites, want ${mites}`);
    expect(log.clearDefenders.defenders === 0, `Remove defenders left ${log.clearDefenders.defenders}`);
    expect(log.blocks.blocks === 10, `Add 10 blocks made ${log.blocks.blocks}`);
    expect(log.ball.props === 1 && log.ball.pKinds.ball === 1, 'Add big ball did not add one ball');
    expect(log.crates.props === 10 && log.crates.pKinds.crate === 9, 'Add crate stack did not add 9 crates');
    expect(log.ramp.props === 11 && log.ramp.pKinds.ramp === 1, 'Add ramp did not add one ramp');
    expect(log.clearProps.props === 0, `Remove props left ${log.clearProps.props}`);
    expect(log.pickups.kinds.join() === log.pickups.order.slice(0, 2).join(), `Drop a pickup twice dropped ${log.pickups.kinds.join(', ')}, want ${log.pickups.order.slice(0, 2).join(', ')}`);
    expect(log.capDefenders.defenders === caps.defenders, `defenders reached ${log.capDefenders.defenders}, cap ${caps.defenders}`);
    expect(log.capBlocks.blocks === caps.blocks, `blocks reached ${log.capBlocks.blocks}, cap ${caps.blocks}`);
    expect(log.capProps.props <= caps.props && log.capProps.props > caps.props - 9, `prop bodies reached ${log.capProps.props}, cap ${caps.props}`);
    expect(runMode === 'run', 'the mode button did not switch to the run');
    expect(pitchMode === 'pitch' && arenaMode === 'arena' && backMode === 'sandbox', `the mode button went run -> ${pitchMode} -> ${arenaMode} -> ${backMode}, want pitch, arena, then sandbox (Downward shelved)`);
    expect(inSandbox && !inRun && !inPitch && !inArena && backAgain, `sandbox bar shown: sandbox ${inSandbox}, run ${inRun}, pitch ${inPitch}, arena ${inArena}, sandbox again ${backAgain}; want shown, hidden, hidden, hidden, shown`);
    return `all 15 buttons do what they say in the sandbox; caps: ${log.capDefenders.defenders} defenders, ${log.capBlocks.blocks} blocks, ${log.capProps.props} prop bodies; the bar hides in the run`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, sandbox);

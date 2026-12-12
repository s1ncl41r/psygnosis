// The run ends (WO8): health reaching zero mid-round ends the run at once; the run-over screen shows the new
// loop stats (and "Copy run stats" copies them); the pad's south button starts a new run.
import { catchClipboard, expect, openGame, runIfMain, settle, text } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

const LOOP_ROWS = ['stats.rounds', 'stats.lootEarned', 'stats.styleEarned', 'stats.lostAtBuzzer', 'stats.bought'];

export default async function runEnd(game) {
  // (WO16) The timed loop's run-over (its stats rows) runs on #timed; target.mjs covers death in the target loop.
  const { page, errors } = await openGame(game, { mode: 'run', hash: 'timed' });
  try {
    const copied = await catchClipboard(page);
    const r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { pickUpRow, walkTo, evs } = eval(DRIVE);
      const rules = psy.tuning().rules;
      // Bank a little first, so the stats have something in them.
      pickUpRow(2);
      walkTo(0, 0, 0.5);
      psy.advance(30);
      // One health left, and a bumper next to the player.
      psy.command({ type: 'set', hp: 1 });
      const p = psy.state().player;
      psy.command({ type: 'addDefender', kind: 'bumper', at: [p.x + 4, p.y] });
      psy.clearEvents();
      // (WO18) Under Rift rules a bumper on a post winds up only when the player comes within rift.laneGuard of
      // its post: stand 2 from it, on its inner side.
      let s = psy.advance(60);
      const post = s.defenders[0].post;
      if (post) {
        const m = Math.hypot(post.x, post.y) || 1;
        psy.command({ type: 'teleport', x: post.x - (post.x / m) * 2, y: post.y - (post.y / m) * 2 });
      }
      for (let i = 0; i < 40 * psy.stepsPerSecond && !s.over; i++) s = psy.advance(1);
      return {
        over: s.over, hp: s.hp, timeLeft: s.run.timeLeft, phase: s.run.phase, roundTime: rules.round.time,
        hits: evs('hit').length, runOver: evs('runOver').length, endedBy: s.stats.endedBy, lootEarned: s.stats.lootEarned,
      };
    }, DRIVE);
    await settle(page);
    const screen = await page.evaluate(() => {
      const box = document.getElementById('over');
      return { shown: !box.hidden, rows: [...box.querySelectorAll('tr')].map((tr) => tr.firstChild.textContent) };
    });
    await page.click(`#over button:text-is("${text('over.copy')}")`);
    const clips = await copied();
    // The pad's south button: a new run.
    const again = await page.evaluate(() => {
      const psy = globalThis.__psy;
      psy.feed({ jump: true }, 1);
      psy.advance(1);
      return psy.state();
    });
    await settle(page);
    const overAfter = await page.evaluate(() => !document.getElementById('over').hidden);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    expect(r.lootEarned > 0, 'banked nothing before the end');
    expect(r.hits === 1 && r.over && r.hp <= 0 && r.runOver === 1, `one hit at 1 health: hits ${r.hits}, over ${r.over}, health ${r.hp}`);
    expect(r.phase === 'play' && r.timeLeft > 0 && r.timeLeft < r.roundTime, `the run should end mid-round: phase ${r.phase}, ${r.timeLeft.toFixed(1)} s left`);
    expect(r.endedBy?.why === 'charged', `ended by ${JSON.stringify(r.endedBy)}`);
    expect(screen.shown, 'the run-over screen did not show');
    for (const id of LOOP_ROWS) expect(screen.rows.includes(text(id)), `the run-over screen has no "${text(id)}" row`);
    const moveRows = screen.rows.filter((k) => k.startsWith(text('stats.styleBanks').split('{')[0]));
    // (WO25) Seven style moves: the shot and the long shot join the five.
    expect(moveRows.length === 7, `${moveRows.length} style-bank rows, want 7`);
    expect(clips.length === 1 && LOOP_ROWS.every((id) => clips[0].includes(text(id))), 'Copy run stats did not copy the loop stats');
    expect(!again.over && again.hp === again.maxHp && again.run.round === 1 && again.run.wallet.loot === 0 && !overAfter,
      `the south button did not start a new run: over ${again.over}, health ${again.hp}, round ${again.run.round}, screen ${overAfter}`);
    return `ended mid-round with ${r.timeLeft.toFixed(1)} s left; run-over showed ${screen.rows.length} rows incl. the loop's; copied; south restarted`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, runEnd);

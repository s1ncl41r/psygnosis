// Push the faked stick right for one second: the player moves right by 6 to 9 units and stays on the court.
// "On the court" asks the game's court helper, so this holds for any court shape.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';

export default async function move(game) {
  const { page, errors } = await openGame(game);
  try {
    const { before, after, inside } = await page.evaluate(() => {
      const psy = globalThis.__psy;
      const before = psy.state();
      psy.feed({ stick: [1, 0] });
      const after = psy.advance(psy.stepsPerSecond);
      psy.clearFeed();
      return { before, after, inside: psy.insideBy(after.player.x, after.player.y) };
    });

    const dx = after.player.x - before.player.x;
    const dy = after.player.y - before.player.y;
    const r = after.player.radius;
    const fmt = (n) => n.toFixed(3);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    expect(dx >= 6 && dx <= 9, `moved right ${fmt(dx)} units in one second, want 6 to 9`);
    expect(Math.abs(dy) < 1e-6, `drifted ${fmt(dy)} units along the court while pushing straight right`);
    expect(
      inside >= r - 1e-3,
      `left the court: at (${fmt(after.player.x)}, ${fmt(after.player.y)}), ${fmt(inside)} inside the ${after.court.shape} edge`,
    );
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, move);

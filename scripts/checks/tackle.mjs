// A tackle from rest moves the player 4.5 to 7 units in its direction, lunge plus slide plus stop; a second press inside the cooldown
// does not start a tackle; a press after the cooldown does.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';

export default async function tackle(game) {
  const { page, errors } = await openGame(game);
  try {
    const r = await page.evaluate(() => {
      const psy = globalThis.__psy;
      const tackles = () => psy.events().filter((e) => e.type === 'tackle').length;
      const start = psy.state().player;

      // Tackle right from rest: stick right on the press only, then let go.
      psy.feed({ stick: [1, 0], tackle: true }, 1);
      let s = psy.advance(1);
      const phaseAfterPress = s.player.phase;
      let steps = 1;
      while (s.player.phase === 'tackle' && steps < 600) {
        s = psy.advance(1);
        steps++;
      }
      const atLungeEnd = s.player.x - start.x;
      while (s.player.phase !== 'none' && steps < 600) {
        s = psy.advance(1);
        steps++;
      }
      const phaseSteps = steps;
      const atPhaseEnd = s.player.x - start.x;
      // Let it come to rest.
      s = psy.advance(psy.stepsPerSecond);
      const atRest = s.player.x - start.x;
      const drift = s.player.y - start.y;
      const cooldownAtEnd = psy.state().player.tackleCooldown;

      // Second tackle, from a fresh rest, then a press inside its cooldown.
      psy.clearEvents();
      psy.feed({ tackle: true }, 1);
      s = psy.advance(1);
      while (s.player.phase !== 'none') s = psy.advance(1);
      psy.advance(2);
      psy.feed({ tackle: true }, 1);
      s = psy.advance(1);
      const duringCooldown = { tackles: tackles(), phase: s.player.phase, cooldown: s.player.tackleCooldown };
      const denied = psy.events().filter((e) => e.type === 'denied').length;

      // Wait out the cooldown, then press again.
      while (psy.state().player.tackleCooldown > 0) psy.advance(1);
      psy.feed({ tackle: true }, 1);
      s = psy.advance(1);
      const afterCooldown = { tackles: tackles(), phase: s.player.phase };

      return { phaseAfterPress, phaseSteps, atLungeEnd, atPhaseEnd, atRest, drift, cooldownAtEnd, duringCooldown, denied, afterCooldown, hz: psy.stepsPerSecond };
    });

    const f = (n) => n.toFixed(3);
    expect(errors.length === 0, `page error: ${errors[0]}`);
    expect(r.phaseAfterPress === 'tackle', `phase after press was ${r.phaseAfterPress}, want tackle`);
    // 4.5 to 7 counts the whole move: lunge, slide, and the stop after it (WO4's shorter tackle, ~5.7).
    expect(r.atRest >= 4.5 && r.atRest <= 7, `tackle moved ${f(r.atRest)} units right (${f(r.atPhaseEnd)} by the end of the slide), want 4.5 to 7`);
    expect(Math.abs(r.drift) < 1e-6, `tackle drifted ${f(r.drift)} sideways`);
    expect(r.duringCooldown.tackles === 1, `a press inside the cooldown (${f(r.duringCooldown.cooldown)}s left) started a tackle`);
    expect(r.duringCooldown.phase === 'none', `a press inside the cooldown changed phase to ${r.duringCooldown.phase}`);
    expect(r.denied >= 1, 'a press inside the cooldown recorded no denied event');
    expect(r.afterCooldown.tackles === 2 && r.afterCooldown.phase === 'tackle', 'a press after the cooldown did not start a tackle');
    const lunge = r.atLungeEnd;
    const slide = r.atPhaseEnd - r.atLungeEnd;
    const stop = r.atRest - r.atPhaseEnd;
    return `distance ${f(r.atRest)} = lunge ${f(lunge)} + slide ${f(slide)} + stop ${f(stop)} (${f(r.phaseSteps / r.hz)}s of lunge+slide)`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, tackle);

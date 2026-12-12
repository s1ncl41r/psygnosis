// Style scoring (WO8): drive each of the five bank moves and check its class and the style earned
// (value x blocks), that the run's style wallet adds up, and that the score is unchanged by style.
import { expect, openGame, runIfMain } from '../lib/harness.mjs';
import { DRIVE } from '../lib/drive.mjs';

export default async function style(game) {
  // (WO17) #classic: style's score is checked against WO16's plain points (and slam-dunks are pressed while
  // carrying the next load).
  const { page, errors } = await openGame(game, { mode: 'run', hash: 'classic' });
  try {
    const r = await page.evaluate((DRIVE) => {
      const psy = globalThis.__psy;
      const { walkTo, pickUpRow, evs, jumper, jumpHold } = eval(DRIVE);
      const rules = psy.tuning().rules;
      const out = {};
      // Pick up n blocks away from the bank, then go to (x, y) standing still.
      const load = (n, x, y) => {
        psy.command({ type: 'teleport', x: -6, y: 6 });
        psy.advance(10);
        const got = pickUpRow(n).chain.length;
        psy.command({ type: 'teleport', x, y });
        psy.advance(20);
        psy.clearEvents();
        return got;
      };
      // Step until a bank or dunk happens (feeding stepFeed(i, s) each step), then a while longer so a dunk's
      // slam window can close. Returns the style event, and the bank's points.
      const until = (stepFeed, after = 40) => {
        let s = psy.state();
        let hit = -1;
        for (let i = 0; i < 400; i++) {
          if (hit < 0) psy.feed(stepFeed(i, s));
          s = psy.advance(1);
          if (hit < 0 && (evs('bank').length || evs('dunk').length)) {
            hit = i;
            psy.feed({});
          }
          if (hit >= 0 && i - hit >= after) break;
        }
        psy.feed({});
        const bank = evs('bank')[0] ?? evs('dunk')[0] ?? null;
        return { style: evs('style'), kind: bank?.type ?? null, points: bank?.points ?? null, n: bank?.n ?? 0 };
      };
      // A run at the bank from (0, 8), a full jump a few units out: a dunk. (WO23: the jump button's press is held
      // through the tap window, so it starts that much further out.) Make a fresh one per run.
      const lead = (jumpHold() / psy.stepsPerSecond) * psy.tuning().feel.playerSpeed;
      const runAndJumpOf = () => {
        const jump = jumper();
        return (i, s) => ({ stick: [0, -1], jump: jump(Math.hypot(s.player.x, s.player.y) < rules.bankRadius + 2.6 + lead) });
      };

      const wallet0 = psy.state().run.wallet.style;
      // walk-in
      out.walkIn = { n: load(3, 0, 5), ...until(() => ({ stick: [0, -1] })) };
      // dash-in: a tackle from outside the circle that reaches it during the lunge or slide.
      out.dashIn = { n: load(2, 0, 4.4), ...until((i) => ({ stick: [0, -1], tackle: i === 0 })) };
      // dunk
      out.dunk = { n: load(3, 0, 8), ...until(runAndJumpOf()) };
      // slam-dunk: a dunk, then a slam press (WO12: the slam button; WO23: jump, pressed in the air) right after it.
      {
        const n = load(2, 0, 8);
        let s = psy.state();
        let pressed = false;
        const runAndJump = runAndJumpOf();
        for (let i = 0; i < 400 && !pressed; i++) {
          psy.feed(runAndJump(i, s));
          s = psy.advance(1);
          if (evs('dunk').length) {
            psy.feed({}, 1);
            psy.advance(1);
            psy.feed({ jump: true }, 1);
            pressed = true;
          }
        }
        psy.advance(60);
        psy.feed({});
        out.slamDunk = { n, style: evs('style'), kind: evs('dunk').length ? 'dunk' : null, points: evs('dunk')[0]?.points ?? null };
      }
      // stomp-dunk: fall onto a bumper just outside the circle, bounce (jump held) and steer into the hoop.
      psy.feed({});
      {
        const n = load(2, 0, 7);
        psy.command({ type: 'addDefender', kind: 'bumper', at: [0, 3.1] });
        psy.advance(3);
        const d = psy.state().defenders[0];
        // (WO23) Jump is already held on the ground before the drop, so holding it in the air isn't a press (which
        // would slam): the bounce sees it held.
        psy.feed({ jump: true });
        psy.advance(1);
        psy.command({ type: 'teleport', x: d.x, y: d.y, z: 1.7 });
        psy.advance(1);
        psy.clearEvents();
        let stomped = -1;
        const res = until((i, s) => {
          if (stomped < 0 && psy.events().some((e) => e.type === 'stomp')) stomped = i;
          return stomped < 0 ? { jump: true } : { jump: true, stick: [-s.player.x, -s.player.y].map((v) => v / (Math.hypot(s.player.x, s.player.y) || 1)) };
        });
        out.stompDunk = { n, ...res, stomps: evs('stomp').length };
      }
      const end = psy.state();
      out.wallet = end.run.wallet.style - wallet0;
      out.statsStyle = end.stats.styleEarned;
      out.banksByMove = end.stats.styleBanks;
      out.values = rules.style.value;
      out.per = rules.pointsPerBlock;
      out.dunkMult = rules.dunkMultiplier;
      return out;
    }, DRIVE);

    expect(errors.length === 0, `page error: ${errors[0]}`);
    let sum = 0;
    const lines = [];
    for (const move of ['walkIn', 'dashIn', 'dunk', 'slamDunk', 'stompDunk']) {
      const m = r[move];
      expect(m.n > 0, `${move}: picked up nothing`);
      expect(m.style.length === 1, `${move}: ${m.style.length} style events (${m.style.map((e) => e.move).join(', ')}), want 1`);
      const e = m.style[0];
      const want = r.values[move] * m.n;
      expect(e.move === move, `${move}: classed as ${e.move} (bank was a ${m.kind})`);
      expect(e.n === m.n && e.value === r.values[move] && e.earned === want, `${move}: earned ${e.earned} for ${e.n} blocks, want ${r.values[move]} x ${m.n} = ${want}`);
      // The score is the same as before style existed: blocks x points x streak, doubled for a dunk.
      if (m.points !== null) {
        const dunk = move !== 'walkIn' && move !== 'dashIn';
        expect(m.points % (m.n * r.per * (dunk ? r.dunkMult : 1)) === 0, `${move}: scored ${m.points}, not a multiple of the plain score`);
      }
      sum += e.earned;
      lines.push(`${move} ${m.n}x${r.values[move]}=${e.earned}`);
    }
    expect(r.wallet === sum && r.statsStyle === sum, `style wallet grew ${r.wallet} (stats ${r.statsStyle}), want ${sum}`);
    // (WO25) The shot and long shot aren't driven here (shoot.mjs covers them): none counted.
    for (const move of Object.keys(r.values)) {
      const want = move === 'shot' || move === 'longShot' ? 0 : 1;
      expect(r.banksByMove[move] === want, `stats count ${r.banksByMove[move]} ${move} banks, want ${want}`);
    }
    return lines.join(', ') + `; wallet +${sum}`;
  } finally {
    await page.close();
  }
}

runIfMain(import.meta.url, style);

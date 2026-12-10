// HUD: score, streak bar, carry, defenders, banked, health pips (run rules only), and whether tackle and
// slam are ready (pillar 4: a denied press always has something on screen explaining it).
import { t } from '../i18n/index.js';

const CSS = `
.hud { position: absolute; padding: 10px 14px; pointer-events: none; font-weight: 600; font-size: 12px; color: var(--dim);
  font-variant-numeric: tabular-nums; text-shadow: 0 1px 2px #000; }
.hud b { color: var(--ink); }
#hudTL { top: 0; left: 0; display: flex; gap: 24px; align-items: flex-start; }
#hudScore { font-size: 24px; color: var(--ink); line-height: 1; }
#hudBar { width: 110px; height: 6px; background: var(--line); margin-top: 6px; }
#hudBarFill { height: 100%; width: 0; background: var(--loot); }
#hudTR { top: 0; right: 0; text-align: right; }
#hudPips { display: flex; gap: 6px; justify-content: flex-end; margin-bottom: 4px; }
#hudPips i { width: 14px; height: 14px; background: var(--line); }
#hudPips i.on { background: var(--ink); }
#hudBL { bottom: 0; left: 0; }
#hudBR { bottom: 0; right: 0; text-align: right; }
#hudTop { top: 0; left: 50%; transform: translateX(-50%); text-align: center; }
#hudTimer { font-size: 44px; line-height: 1; color: var(--ink); display: inline-block; }
#hudTimer.warn { color: var(--danger); }
#hudTimer.tick { animation: hudTick .3s ease-out; }
@keyframes hudTick { from { transform: scale(1.35); } to { transform: scale(1); } }
#hudTwists { margin-top: 4px; display: flex; gap: 6px; justify-content: center; flex-wrap: wrap; }
#hudTwists span { border: 1px solid var(--danger); color: var(--danger); border-radius: 3px; padding: 1px 6px; font-size: 11px; }
#hudWallet { margin-top: 4px; }
#hudWallet b { color: var(--loot); }
`;

export function createHud(stage) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const el = (id, html) => {
    const d = document.createElement('div');
    d.className = 'hud';
    d.id = id;
    d.innerHTML = html;
    stage.appendChild(d);
    return d;
  };
  el('hudTL', `<div><div id="hudScore">0</div><span id="hudScoreLbl"></span></div><div><span id="hudStreak"></span><div id="hudBar"><div id="hudBarFill"></div></div></div>`);
  el('hudTR', `<div id="hudPips"></div><span id="hudHealthLbl"></span><div id="hudWallet"></div>`);
  el('hudTop', `<span id="hudRound"></span><br><span id="hudTimer"></span><div id="hudTwists"></div>`);
  el('hudBL', `<span id="hudCounts"></span>`);
  el('hudBR', `<div id="hudJump"></div><div id="hudTackle"></div><div id="hudSlam"></div>`);
  const $ = (id) => document.getElementById(id);
  $('hudScoreLbl').textContent = t('hud.score');
  $('hudJump').innerHTML = `<b>${t('hud.jump')}</b> ${t('hud.jumpKeys')}`;
  let pips = -1;
  let last = '';

  const cooldown = (node, name, keys, left) => {
    node.innerHTML = `<b>${name}</b> ${keys} &nbsp; ${left > 0 ? t('hud.seconds', { s: left.toFixed(1) }) : t('hud.ready')}`;
    node.style.opacity = left > 0 ? '0.45' : '1';
  };

  const timer = $('hudTimer');
  // The timer pops on each warning tick (sim event 'tick').
  function onEvents(events) {
    if (!events.some((e) => e.type === 'tick')) return;
    timer.classList.remove('tick');
    void timer.offsetWidth; // restart the animation
    timer.classList.add('tick');
  }

  return {
    onEvents,
    update(W) {
      const p = W.player;
      const run = W.run;
      const key = [W.score, W.mult, W.chain.length, W.defenders.length, W.banked, W.hp, W.maxHp, W.mode,
        p.tackleCooldown.toFixed(1), p.slamCooldown.toFixed(1), (W.streakLeft * 20) | 0,
        run ? [run.round, Math.ceil(run.timeLeft), run.phase, run.wallet.loot, run.wallet.style, run.twists.join('+')].join(',') : ''].join('|');
      if (key === last) return;
      last = key;
      // The loop (WO8): round and timer at the top, red in the warning seconds; both currencies under health.
      $('hudTop').hidden = !run;
      $('hudWallet').hidden = !run;
      if (run) {
        $('hudRound').textContent = t('hud.round', { n: run.round });
        const left = Math.ceil(run.timeLeft);
        timer.textContent = run.phase === 'play' ? t('hud.timer', { s: left }) : t('hud.between');
        timer.classList.toggle('warn', run.phase !== 'play' || left <= W.rules.round.warnAt);
        $('hudWallet').innerHTML = `${t('hud.loot')} <b>${run.wallet.loot}</b> &nbsp; ${t('hud.style')} <b>${run.wallet.style}</b>`;
        // (WO9) The twists in force, as small labels under the timer.
        const tw = $('hudTwists');
        tw.innerHTML = '';
        for (const id of run.twists) {
          const s = document.createElement('span');
          s.textContent = t(`twist.${id}.name`);
          tw.appendChild(s);
        }
      }
      $('hudScore').textContent = String(W.score);
      const streak = $('hudStreak');
      streak.textContent = t('hud.streak', { n: W.mult });
      streak.style.color = W.mult > 1 ? 'var(--loot)' : '';
      $('hudBarFill').style.width = (100 * W.streakLeft) / W.rules.streakWindow + '%';
      $('hudCounts').innerHTML =
        `${t('hud.carry')} <b>${W.chain.length}</b> &nbsp; ${t('hud.defenders')} <b>${W.defenders.length}</b> &nbsp; ` +
        `${t('hud.banked')} <b>${W.banked}</b>`;
      const health = W.mode !== 'sandbox';
      const pipBox = $('hudPips');
      pipBox.style.visibility = health ? 'visible' : 'hidden';
      if (pips !== W.maxHp) {
        pips = W.maxHp;
        pipBox.innerHTML = '<i></i>'.repeat(pips);
      }
      [...pipBox.children].forEach((pip, i) => pip.classList.toggle('on', i < W.hp));
      $('hudHealthLbl').textContent = health ? t('hud.health') : t('hud.sandbox');
      cooldown($('hudTackle'), t('hud.tackle'), t('hud.tackleKeys'), p.tackleCooldown);
      cooldown($('hudSlam'), t('hud.slam'), t('hud.slamKeys'), p.slamCooldown);
    },
  };
}

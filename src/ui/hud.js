// HUD: score, streak bar, carry, defenders, banked, health pips (run rules only), and whether tackle and
// slam are ready (pillar 4: a denied press always has something on screen explaining it).
import { t } from '../i18n/index.js';
import { riftOn } from '../sim/owned.js';
import { MEDALS, medalScores } from '../sim/match.js';
import { slamPower } from '../sim/down.js';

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
#hudTarget { font-size: 40px; line-height: 1; color: var(--ink); display: inline-block; }
#hudTargetBar { width: 160px; height: 5px; background: var(--line); margin: 5px auto 0; }
#hudTargetFill { height: 100%; width: 0; background: var(--loot); }
#hudCarry { bottom: 0; left: 50%; transform: translateX(-50%); text-align: center; }
#hudCarryN { line-height: 1; color: var(--ink); display: inline-block; }
#hudCarryN.dim { opacity: 0.35; }
#hudCarryN.pop { animation: hudPop var(--pop) ease-out; }
#hudCarryN.lose { animation: hudLose var(--shake) ease-out; color: var(--danger); }
@keyframes hudPop { from { transform: scale(1.4); } to { transform: scale(1); } }
@keyframes hudLose { 0% { transform: translateX(-6px); } 25% { transform: translateX(6px); } 50% { transform: translateX(-4px); } 75% { transform: translateX(3px); } 100% { transform: translateX(0); } }
#hudEffects { margin-top: 4px; }
#hudPitch { top: 0; left: 50%; transform: translateX(-50%); text-align: center; }
#hudTeam { color: var(--ink); }
#hudPitchScore { font-size: 40px; line-height: 1; color: var(--ink); display: inline-block; margin-top: 2px; }
#hudMedalBar { position: relative; width: 220px; height: 5px; background: var(--line); margin: 6px auto 0; }
#hudMedalFill { height: 100%; width: 0; background: var(--loot); }
#hudMedalBar i { position: absolute; top: -3px; width: 3px; height: 11px; margin-left: -1px; }
#hudClockRow { margin-top: 4px; }
#hudClock { font-size: 26px; line-height: 1; color: var(--ink); display: inline-block; }
#hudClock.warn { color: var(--danger); }
#hudClock.tick { animation: hudTick .3s ease-out; }
#hudTrip { margin-left: 8px; }
#hudLoads { margin-top: 4px; }
#hudCarryMedal { display: inline-block; width: 12px; height: 12px; border-radius: 50%; margin-left: 8px; vertical-align: super; }
#hudDown { top: 0; left: 50%; transform: translateX(-50%); text-align: center; }
#hudFloor { font-size: 40px; line-height: 1; color: var(--ink); display: inline-block; }
#hudDownLine { margin-top: 4px; }
#hudPowerBar { position: relative; width: 220px; height: 6px; background: var(--line); margin: 6px auto 0; }
#hudPowerFill { height: 100%; width: 0; background: var(--dim); }
#hudPowerFill.ready { background: var(--loot); }
#hudPowerBar i { position: absolute; top: -3px; width: 3px; height: 12px; margin-left: -1px; background: var(--ink); }
#hudPower { margin-top: 4px; }
#hudPower.ready { color: var(--loot); }
#hudArena { top: 0; left: 50%; transform: translateX(-50%); text-align: center; }
#hudArenaScore { font-size: 40px; line-height: 1; color: var(--ink); display: inline-block; }
#hudArenaLine { margin-top: 4px; }
#hudNewcomer { margin-top: 4px; color: var(--loot); font-size: 14px; }
`;

// looks: src/tuning/looks.js (WO16: the carried count's size and its pop and shake times).
export function createHud(stage, looks) {
  const H = looks.hud;
  const style = document.createElement('style');
  style.textContent = CSS;
  stage.style.setProperty('--pop', H.popMs + 'ms');
  stage.style.setProperty('--shake', H.shakeMs + 'ms');
  // (WO19) The medal colours, for the HUD's medal marks and the pitch's screens.
  const hex = (n) => '#' + n.toString(16).padStart(6, '0');
  for (const [m, c] of Object.entries(looks.colors.medal)) stage.style.setProperty('--' + m, hex(c));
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
  el('hudTR', `<div id="hudPips"></div><span id="hudHealthLbl"></span><div id="hudEffects"></div><div id="hudWallet"></div>`);
  el('hudTop', `<span id="hudRound"></span><br><span id="hudTimer"></span><span id="hudTarget"></span>` +
    `<div id="hudTargetBar"><div id="hudTargetFill"></div></div><div id="hudTwists"></div>`);
  // (WO19) The pitch: the team, the score against the target on a bar with the medal marks, the clock and the trip.
  el('hudPitch', `<span id="hudTeam"></span><br><span id="hudPitchScore"></span>` +
    `<div id="hudMedalBar"><div id="hudMedalFill"></div></div>` +
    `<div id="hudClockRow"><span id="hudClock"></span><span id="hudTrip"></span></div><div id="hudLoads"></div>`);
  // (WO21) Downward: the floor, the score and knockouts, and a bar of the power you'd slam with now against the
  // floor's strength (its mark), amber once a slam in the eye would break through.
  el('hudDown', `<span id="hudFloor"></span><div id="hudDownLine"></div>` +
    `<div id="hudPowerBar"><div id="hudPowerFill"></div><i></i></div><div id="hudPower"></div>`);
  // (WO24) The arena: the score big, the time survived and the streak under it, the newest creature named briefly.
  el('hudArena', `<span id="hudArenaScore"></span><div id="hudArenaLine"></div><div id="hudNewcomer"></div>`);
  el('hudBL', `<span id="hudCounts"></span>`);
  el('hudBR', `<div id="hudJump"></div><div id="hudTackle"></div><div id="hudSlam"></div><div id="hudShoot"></div>`);
  // (WO16) What you carry: a big number at the bottom centre. (WO20) A medal pip beside it once the load is worth
  // silver or gold as a dunk.
  el('hudCarry', `<span id="hudCarryN"></span><i id="hudCarryMedal" hidden></i><br><span id="hudCarryLbl"></span>`);
  const $ = (id) => document.getElementById(id);
  $('hudScoreLbl').textContent = t('hud.scoreLabel');
  $('hudCarryLbl').textContent = t('hud.carrying');
  const carryN = $('hudCarryN');
  carryN.style.fontSize = H.carrySize + 'px';
  let carried = 0;
  let bankedSince = false;
  // (WO19) The medal marks on the pitch's bar: rebuilt when the target changes. The bar runs to the gold score.
  let marksFor = -1;
  const medalMarks = (W) => {
    if (marksFor === W.team.target) return;
    marksFor = W.team.target;
    const s = medalScores(W.rules, W.team.target);
    $('hudMedalBar').querySelectorAll('i').forEach((i) => i.remove());
    for (const m of MEDALS) {
      const i = document.createElement('i');
      i.style.left = (100 * s[m]) / s.gold + '%';
      i.style.background = `var(--${m})`;
      $('hudMedalBar').appendChild(i);
    }
  };
  const flash = (cls) => {
    carryN.classList.remove('pop', 'lose');
    void carryN.offsetWidth; // restart the animation
    carryN.classList.add(cls);
  };
  // (WO23) The key hints follow the button layout: 'x' (everything on jump) or 'split' (WO12-22, shelved).
  let layout = '';
  let newcomer = null; // (WO24) { kind, until: arena seconds it shows until }
  let pips = -1;
  let last = '';

  // carrying: (WO17) disarmed by Rift rules, the line says "carrying" in place of "ready" (the dash only dodges,
  // the slam is denied).
  const cooldown = (node, name, keys, left, carrying = false) => {
    const state = left > 0 ? t('hud.seconds', { s: left.toFixed(1) }) : carrying ? t('hud.carrying') : t('hud.ready');
    node.innerHTML = `<b>${name}</b> ${keys} &nbsp; ${state}`;
    node.style.opacity = left > 0 || carrying ? '0.45' : '1';
  };

  const timer = $('hudTimer');
  // The timer pops on each warning tick (sim event 'tick').
  function onEvents(events) {
    // (WO16) A bank empties what's carried without it counting as a loss.
    if (events.some((e) => e.type === 'bank' || e.type === 'dunk' || e.type === 'targetReached' || e.type === 'roundStart')) bankedSince = true;
    // (WO25) Shoot pressed with nothing carried: the carried count shakes and flashes red.
    if (events.some((e) => e.type === 'denied' && e.action === 'shoot' && e.why === 'empty')) flash('lose');
    // (WO24) A newcomer to the arena is named under the score for looks.hud.newcomerSecs (counted in sim time).
    const nc = events.findLast((e) => e.type === 'newCreature');
    if (nc) newcomer = { kind: nc.kind, until: null };
    if (!events.some((e) => e.type === 'tick')) return;
    for (const node of [timer, $('hudClock')]) {
      node.classList.remove('tick');
      void node.offsetWidth; // restart the animation
      node.classList.add('tick');
    }
  }

  return {
    onEvents,
    update(W) {
      const p = W.player;
      const run = W.run;
      const effects = Object.keys(W.effects).filter((k) => W.effects[k] > 0);
      const M = W.match;
      // (WO21) Downward: the power now (the peak so far in the air), against the floor's strength.
      const F = W.down?.floors[0];
      const power = F ? slamPower(W.rules, W.chain.length, Math.max(p.peak, p.z)) : 0;
      const A = W.mode === 'arena' ? W.arena : null;
      if (newcomer && A) {
        newcomer.until ??= A.t + H.newcomerSecs;
        if (A.t > newcomer.until) newcomer = null;
      }
      const key = [W.score, W.mult, A ? [Math.floor(A.t), newcomer?.kind ?? ''].join(',') : '', F ? [W.down.floor, F.strength, power.toFixed(1), W.stats.knockouts].join(',') : '', W.chain.length, riftOn(W), W.defenders.length, W.banked, W.hp, W.maxHp, W.mode,
        M ? [M.team, M.score, Math.ceil(M.timeLeft), M.trip, M.phase, W.team.target, M.attempt, M.time.toFixed(1), W.team.silver, W.team.gold].join(',') : '',
        p.tackleCooldown.toFixed(1), p.slamCooldown.toFixed(1), (W.streakLeft * 20) | 0,
        effects.map((k) => k + W.effects[k].toFixed(1)).join(','),
        run ? [run.round, Math.ceil(run.timeLeft ?? 0), run.phase, run.banked, run.target, run.wallet.loot, run.wallet.style, run.twists.join('+')].join(',') : ''].join('|');
      if (key === last) return;
      last = key;
      // (WO16) The carried count: pops on a pickup, shakes red on a loss (not on a bank), dim at 0.
      const n = W.chain.length;
      if (n > carried) flash('pop');
      else if (n < carried && !bankedSince) flash('lose');
      carried = n;
      bankedSince = false;
      carryN.textContent = String(n);
      carryN.classList.toggle('dim', n === 0);
      // (WO16) Effects running, one line each under the health.
      $('hudEffects').innerHTML = effects
        .map((k) => `<div style="color:${hex(looks.colors.pickup[k])}">${t('hud.effect', { name: t(`pickup.${k}.name`), s: W.effects[k].toFixed(1) })}</div>`)
        .join('');
      // The loop: round and target (WO16) or round and timer (the timed loop, WO8) at the top; both currencies
      // under health in the timed loop only.
      const target = run?.loop === 'target';
      $('hudTop').hidden = !run;
      // (WO19) The pitch's top: team, score / target on the medal bar, clock (red under warnAt) and trip.
      $('hudPitch').hidden = !M;
      // On the pitch the match's score is the score: the old score and streak (top left) would only confuse it.
      // (WO21) Likewise Downward's score, shown at the top.
      $('hudTL').hidden = !!M || !!F || !!A;
      $('hudDown').hidden = !F;
      // (WO24) The arena's top: score, time survived, streak, and the newest creature for a moment.
      $('hudArena').hidden = !A;
      if (A) {
        $('hudArenaScore').textContent = String(W.score);
        $('hudArenaLine').textContent = `${t('hud.survived', { s: Math.floor(A.t) })} · ${t('hud.streak', { n: W.mult })}`;
        $('hudNewcomer').textContent = newcomer ? t('hud.newcomer', { name: t('creature.' + newcomer.kind) }) : '';
      }
      if (F) {
        $('hudFloor').textContent = t('hud.floor', { n: W.down.floor });
        $('hudDownLine').textContent = `${t('hud.downScore', { n: W.score })} · ${t('hud.knockouts', { n: W.stats.knockouts })}`;
        // The bar runs to powerBarSpan x the strength; the mark is the strength.
        const ready = power >= F.strength;
        const fill = $('hudPowerFill');
        fill.style.width = Math.min(100, (100 * power) / (F.strength * H.powerBarSpan)) + '%';
        fill.classList.toggle('ready', ready);
        $('hudPowerBar').querySelector('i').style.left = 100 / H.powerBarSpan + '%';
        const label = $('hudPower');
        label.textContent = t('hud.power', { power: power.toFixed(1), strength: F.strength });
        label.classList.toggle('ready', ready);
      }
      // (WO20) Three touches and one score: the team, the attempt's timer (counting up), the attempt, the medal
      // loads; the carried count's medal pip.
      $('hudMedalBar').hidden = !!M?.sudden;
      $('hudLoads').hidden = !M?.sudden;
      const medalNow = M?.sudden ? (n >= W.team.gold ? 'gold' : n >= W.team.silver ? 'silver' : null) : null;
      const pip = $('hudCarryMedal');
      pip.hidden = !medalNow;
      if (medalNow) pip.style.background = `var(--${medalNow})`;
      if (M?.sudden) {
        $('hudTeam').textContent = t(`team.${M.team}.name`);
        $('hudPitchScore').textContent = t('hud.time', { s: M.time.toFixed(1) });
        const clock = $('hudClock');
        clock.textContent = '';
        clock.classList.remove('warn');
        $('hudTrip').textContent = t('hud.attempt', { n: M.attempt });
        $('hudLoads').textContent = t('hud.medalLoads', { s: W.team.silver, g: W.team.gold });
      } else if (M) {
        medalMarks(W);
        const gold = medalScores(W.rules, W.team.target).gold;
        $('hudTeam').textContent = t(`team.${M.team}.name`);
        $('hudPitchScore').textContent = t('hud.score', { score: M.score.toFixed(1), target: W.team.target });
        $('hudMedalFill').style.width = Math.min(100, (100 * M.score) / gold) + '%';
        const left = Math.ceil(M.timeLeft);
        const clock = $('hudClock');
        clock.textContent = t('hud.timer', { s: left });
        clock.classList.toggle('warn', left <= W.rules.pitch.warnAt);
        $('hudTrip').textContent = t('hud.trip', { n: M.trip });
      }
      $('hudWallet').hidden = !run || target;
      timer.hidden = target;
      $('hudTarget').hidden = !target;
      $('hudTargetBar').hidden = !target;
      if (run && target) {
        $('hudRound').textContent = t('hud.round', { n: run.round });
        const banked = Math.min(run.banked, run.target);
        // (WO17) Under Rift rules the target is in bank value: one decimal.
        const shown = riftOn(W) ? banked.toFixed(1) : banked;
        $('hudTarget').textContent = t('hud.target', { banked: shown, target: run.target });
        $('hudTargetFill').style.width = (100 * banked) / run.target + '%';
      } else if (run) {
        $('hudRound').textContent = t('hud.round', { n: run.round });
        const left = Math.ceil(run.timeLeft);
        timer.textContent = run.phase === 'play' ? t('hud.timer', { s: left }) : t('hud.between');
        timer.classList.toggle('warn', run.phase !== 'play' || left <= W.rules.round.warnAt);
        $('hudWallet').innerHTML = `${t('hud.loot')} <b>${run.wallet.loot}</b> &nbsp; ${t('hud.style')} <b>${run.wallet.style}</b>`;
      }
      if (run) {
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
      // (WO16) What you carry moved to the bottom centre.
      $('hudCounts').innerHTML = `${t('hud.defenders')} <b>${W.defenders.length}</b> &nbsp; ${t('hud.banked')} <b>${W.banked}</b>`;
      const health = W.mode !== 'sandbox';
      const pipBox = $('hudPips');
      pipBox.style.visibility = health ? 'visible' : 'hidden';
      if (pips !== W.maxHp) {
        pips = W.maxHp;
        pipBox.innerHTML = '<i></i>'.repeat(pips);
      }
      [...pipBox.children].forEach((pip, i) => pip.classList.toggle('on', i < W.hp));
      $('hudHealthLbl').textContent = health ? t('hud.health') : t('hud.sandbox');
      const disarmedNow = riftOn(W) && W.chain.length > 0;
      cooldown($('hudTackle'), t('hud.tackle'), t('hud.tackleKeys'), p.tackleCooldown, disarmedNow);
      // (WO21) Downward: the slam spends what you carry, so carrying never disarms it.
      const split = W.feel.controls === 'split';
      // (WO25) With the charged jump shelved, the jump line drops "hold: charge".
      const lay = W.feel.controls + (W.feel.chargeJump.on ? '+charge' : '');
      if (layout !== lay) {
        layout = lay;
        const jumpKeys = split ? 'hud.jumpKeysSplit' : W.feel.chargeJump.on ? 'hud.jumpKeys' : 'hud.jumpKeysNoCharge';
        $('hudJump').innerHTML = `<b>${t('hud.jump')}</b> ${t(jumpKeys)}`;
      }
      cooldown($('hudSlam'), t('hud.slam'), t(split ? 'hud.slamKeys' : 'hud.slamKeysX'), p.slamCooldown, disarmedNow && W.mode !== 'down');
      // (WO25) Shoot (the 'x' layout's B): ready with spheres, "needs spheres" (dim) without.
      const shoot = $('hudShoot');
      shoot.hidden = split;
      if (!split) {
        const has = W.chain.length > 0;
        shoot.innerHTML = `<b>${t('hud.shoot')}</b> ${t('hud.shootKeys')} &nbsp; ${has ? t('hud.ready') : t('hud.shootNeeds')}`;
        shoot.style.opacity = has ? '1' : '0.45';
      }
    },
  };
}

// The pitch's screens (WO19), one panel over the court with three views. (WO20) On three touches and one score
// the card shows the rules and the medal loads, the ladder the sphere total and each team's best medal and time,
// and the result the winning load, time, attempts and touches, with "Try again" (also the restart button).
//   - card: the team's name, its playbook, "Beat {target}", the three medal scores, and your best on it so far.
//     Confirm: play. Back: the ladder.
//   - ladder: the teams in order, each locked, beaten (with its medal) or next. The next unbeaten team and every
//     beaten one can be picked (its card opens). Back: the current team's card, if its match hasn't started.
//   - over: "Beaten!" with the medal, or "Not this time"; the score against the target; the stats.
//     Confirm: the next team if beaten, else retry. Back: the ladder.
// Controller first (src/input.js actions): up and down choose, confirm, back. Mouse works too. The panel only
// shows what the sim says and calls back; starting a match is a sim command, sent by main.js.
import { t } from '../i18n/index.js';
import { MEDALS, medalScores } from '../sim/match.js';
import { copyWithFeedback, statRows } from './stats.js';

const CSS = `
#pitch { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 2;
  background: rgba(7,6,11,.45); }
#pitch .card { background: rgba(27,29,32,.96); border: 1px solid var(--line); border-radius: 6px; padding: 20px 24px;
  width: 520px; max-width: 100%; max-height: 100%; overflow: auto; box-sizing: border-box; }
#pitch h1 { font-size: 22px; margin: 0 0 6px; }
#pitch h2 { font-size: 12px; margin: 14px 0 6px; color: var(--loot); font-weight: 600; text-transform: uppercase; letter-spacing: .06em; }
#pitch .play { color: var(--dim); margin: 0 0 12px; }
#pitch .beat { font-size: 28px; line-height: 1.1; margin: 6px 0; color: var(--ink); }
#pitch .medals { display: flex; gap: 16px; font-variant-numeric: tabular-nums; }
#pitch .medals span b { margin-right: 4px; }
#pitch .m-bronze { color: var(--bronze); } #pitch .m-silver { color: var(--silver); } #pitch .m-gold { color: var(--gold); }
#pitch .best { color: var(--dim); margin-top: 8px; }
#pitch ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
#pitch li button { width: 100%; text-align: left; display: grid; grid-template-columns: 1fr auto; gap: 0 12px; padding: 8px 10px; }
#pitch li button .d { color: var(--dim); grid-column: 1; font-size: 12px; }
#pitch li button .s { grid-row: 1; grid-column: 2; text-align: right; }
#pitch li button.locked { opacity: .45; }
#pitch li button.sel, #pitch .row button.sel { border-color: var(--loot); outline: 2px solid var(--loot); outline-offset: 1px; }
#pitch table { border-collapse: collapse; margin: 8px 0 14px; width: 100%; }
#pitch td { padding: 2px 0; font-variant-numeric: tabular-nums; }
#pitch td:first-child { color: var(--dim); padding-right: 16px; }
#pitch td:last-child { text-align: right; }
#pitch .row { display: flex; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
#pitch .keys { color: var(--dim); font-size: 12px; margin-top: 10px; }
`;

// teams: src/tuning/teams.js. rules: src/tuning/rules.js. ladder: src/ui/ladder.js.
// onPlay(teamId): open that team's match (its card). onStart(): the card's confirm (start the match).
export function createPitchScreens(stage, { teams, rules, ladder, onPlay, onStart }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const box = document.createElement('div');
  box.id = 'pitch';
  box.hidden = true;
  box.innerHTML = '<div class="card" role="dialog" aria-modal="true"></div>';
  stage.appendChild(box);
  const card = box.querySelector('.card');

  let view = null; // 'card' | 'ladder' | 'over'
  let W = null;
  let sel = 0;
  // Selectable rows in the view now: { key, act, button }.
  let rows = [];
  let statsText = '';

  const teamIndex = (id) => teams.findIndex((q) => q.id === id);
  const medalName = (m) => (m ? t('medal.' + m) : '');
  const fmt = (v) => (Math.round(v * 10) / 10).toFixed(1);

  function addButton(parent, key, label, act, cls = '') {
    const b = document.createElement('button');
    b.type = 'button';
    b.tabIndex = -1;
    b.className = cls;
    b.dataset.row = key;
    if (typeof label === 'string') b.textContent = label;
    else b.append(...label);
    b.addEventListener('click', () => {
      b.blur();
      sel = rows.findIndex((r) => r.key === key);
      act();
    });
    parent.appendChild(b);
    rows.push({ key, act, button: b });
    return b;
  }

  function highlight() {
    rows.forEach((r, i) => r.button.classList.toggle('sel', i === sel));
  }

  function medalRow(target) {
    const s = medalScores(rules, target);
    const div = document.createElement('div');
    div.className = 'medals';
    div.innerHTML = MEDALS.map((m) => `<span class="m-${m}"><b>${medalName(m)}</b>${fmt(s[m])}</span>`).join('');
    return div;
  }

  // (WO20) The medal loads: bronze for any score, silver and gold for a dunk of the team's loads.
  function loadRow(team) {
    const div = document.createElement('div');
    div.className = 'medals';
    const need = { bronze: t('card.anyScore'), silver: t('card.loads', { n: team.silver }), gold: t('card.loads', { n: team.gold }) };
    div.innerHTML = MEDALS.map((m) => `<span class="m-${m}"><b>${medalName(m)}</b>${need[m]}</span>`).join('');
    return div;
  }

  // (WO20) Your best on a team: the medal, the biggest load, the fastest time.
  function bestLines(best) {
    if (!best?.beaten) return [t('card.noBest')];
    return [
      t('card.bestMedal', { medal: medalName(best.medal) }),
      t('card.bestLoad', { n: best.bestLoad ?? 0 }),
      t('card.bestTime', { s: fmt(best.bestTime ?? 0) }),
    ];
  }

  function renderCard() {
    const team = W.team;
    const best = ladder.best(team.id);
    const sudden = !!W.match?.sudden;
    card.innerHTML = '';
    rows = [];
    const h = document.createElement('h1');
    h.textContent = t(`team.${team.id}.name`);
    const play = document.createElement('p');
    play.className = 'play';
    play.textContent = t(`team.${team.id}.playbook`);
    const beat = document.createElement('div');
    beat.className = 'beat';
    beat.textContent = sudden ? t('card.rules', { hits: rules.sudden.hits }) : t('card.beat', { target: team.target });
    const bestLine = document.createElement('div');
    bestLine.className = 'best';
    if (sudden) bestLine.textContent = bestLines(best).join(' · ');
    else bestLine.textContent = best ? t('card.best', { score: fmt(best.best), medal: best.medal ? medalName(best.medal) : t('ladder.noMedal') }) : t('card.noBest');
    card.append(h, play, beat, sudden ? loadRow(team) : medalRow(team.target), bestLine);
    const row = document.createElement('div');
    row.className = 'row';
    card.appendChild(row);
    addButton(row, 'play', t('card.play'), () => onStart(), 'solid');
    addButton(row, 'ladder', t('over.ladder'), () => showLadder());
    const keys = document.createElement('div');
    keys.className = 'keys';
    keys.textContent = t('card.keys');
    card.appendChild(keys);
    sel = 0;
  }

  function renderLadder() {
    card.innerHTML = '';
    rows = [];
    const h = document.createElement('h1');
    h.textContent = t('ladder.title');
    // (WO20) Every sphere brought in by a winning score.
    const spheres = document.createElement('p');
    spheres.className = 'play';
    spheres.dataset.spheres = String(ladder.spheres());
    spheres.textContent = t('ladder.spheres', { n: ladder.spheres() });
    const list = document.createElement('ul');
    card.append(h, spheres, list);
    teams.forEach((team, i) => {
      const status = ladder.status(i);
      const best = ladder.best(team.id);
      const li = document.createElement('li');
      list.appendChild(li);
      const n = document.createElement('span');
      n.textContent = `${i + 1}. ${t(`team.${team.id}.name`)}`;
      const s = document.createElement('span');
      s.className = 's';
      // (WO20) A beaten team shows its best medal and time (a WO19 trips win, with no time, its best score).
      const won = best?.bestTime !== null && best?.bestTime !== undefined;
      s.textContent = status !== 'beaten' ? (status === 'next' ? t('ladder.next') : t('ladder.locked'))
        : won ? t('ladder.won', { medal: medalName(best.medal), s: fmt(best.bestTime) })
          : t('ladder.beaten', { medal: medalName(best?.medal) || t('ladder.noMedal'), score: fmt(best?.best ?? 0) });
      if (best?.medal) s.classList.add('m-' + best.medal);
      const d = document.createElement('span');
      d.className = 'd';
      d.textContent = t(`team.${team.id}.playbook`);
      const b = addButton(li, team.id, [n, s, d], () => {
        if (ladder.playable(i)) onPlay(team.id);
      }, status);
      b.dataset.state = status;
    });
    const keys = document.createElement('div');
    keys.className = 'keys';
    keys.textContent = t('ladder.keys');
    card.appendChild(keys);
    sel = Math.max(0, rows.findIndex((r) => r.key === (W?.team.id ?? teams[ladder.nextIndex()].id)));
  }

  function renderOver() {
    const M = W.match;
    const team = W.team;
    const medal = W.stats.medal;
    const beaten = medal !== null;
    card.innerHTML = '';
    rows = [];
    const sudden = !!M.sudden;
    const h = document.createElement('h1');
    h.textContent = beaten ? `${t('over.beaten')} ${medalName(medal)}` : t('over.lost');
    if (beaten) h.classList.add('m-' + medal);
    const beat = document.createElement('div');
    beat.className = 'beat';
    // (WO20) The winning load, then the time, the attempts and the touches taken.
    const s = W.stats;
    beat.textContent = sudden
      ? t(s.winDunk ? 'over.dunked' : 'over.walked', { n: s.winLoad })
      : t('hud.score', { score: fmt(M.score), target: team.target });
    const line = document.createElement('div');
    line.className = 'best';
    line.textContent = sudden
      ? [
        t('over.time', { s: fmt(s.winTime) }), t('over.attempts', { n: s.attempts }), t('over.touches', { n: s.winTouches }),
        t('ladder.spheres', { n: ladder.spheres() }),
      ].join(' · ')
      : '';
    const table = document.createElement('table');
    for (const [k, v] of statRows(W)) {
      const tr = document.createElement('tr');
      const a = document.createElement('td');
      const b = document.createElement('td');
      a.textContent = k;
      b.textContent = String(v);
      tr.append(a, b);
      table.appendChild(tr);
    }
    card.append(h, beat, sudden ? line : medalRow(team.target), table);
    const row = document.createElement('div');
    row.className = 'row';
    card.appendChild(row);
    const i = teamIndex(team.id);
    const next = beaten && i < teams.length - 1 ? teams[i + 1].id : team.id;
    addButton(row, 'again', beaten && next !== team.id ? t('over.next') : t('over.retry'), () => onPlay(next), 'solid');
    // (WO20) Try this team again, for a better medal or time (the restart button does the same).
    if (sudden) addButton(row, 'restart', t('over.again'), () => onPlay(team.id));
    addButton(row, 'ladder', t('over.ladder'), () => showLadder());
    const copy = addButton(row, 'copy', t('over.copy'), () => copyWithFeedback(copy, statsText, t('over.copy')));
    const keys = document.createElement('div');
    keys.className = 'keys';
    keys.textContent = t(sudden ? 'over.suddenKeys' : 'over.pitchKeys');
    card.appendChild(keys);
    sel = 0;
  }

  function show(v) {
    view = v;
    box.hidden = false;
    if (v === 'card') renderCard();
    else if (v === 'ladder') renderLadder();
    else renderOver();
    highlight();
  }

  function showLadder() {
    show('ladder');
  }

  return {
    get open() {
      return !box.hidden;
    },
    get view() {
      return box.hidden ? null : view;
    },
    // The row chosen (a team id, or 'play', 'ladder', 'again', 'copy'), and every row in order (for checks).
    get selected() {
      return rows[sel]?.key ?? null;
    },
    get rows() {
      return rows.map((r) => ({ key: r.key, state: r.button.dataset.state ?? null }));
    },
    showCard(world) {
      W = world;
      show('card');
    },
    showLadder,
    showOver(world, text) {
      W = world;
      statsText = text;
      show('over');
    },
    hide() {
      box.hidden = true;
      view = null;
    },
    // This step's input actions (src/input.js), while open.
    onActions(a) {
      if (box.hidden) return;
      const n = rows.length;
      if (n && a.upPressed) sel = (sel + n - 1) % n;
      if (n && a.downPressed) sel = (sel + 1) % n;
      if (a.upPressed || a.downPressed) highlight();
      // (WO20) Restart on the result: this team again.
      if (a.restartPressed && view === 'over' && W?.match?.sudden) {
        onPlay(W.team.id);
        return;
      }
      if (a.backPressed) {
        // Back: from the card or the result to the ladder; from the ladder to the card, if the match hasn't started.
        if (view === 'ladder') {
          if (W?.match?.phase === 'intro') show('card');
        } else showLadder();
        return;
      }
      if (a.confirmPressed && rows[sel]) rows[sel].act();
    },
  };
}

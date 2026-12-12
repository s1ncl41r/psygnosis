// (WO21) The front end: a menu of every mode and its variants, and the options every mode takes. Choosing writes
// the matching hash words (rules.frontEnd) and reloads, so main.js's hash handling boots it, and a link to any mode
// and variant can be shared. Controller first (src/input.js actions): up and down move between rows, left and right
// change a row's variant or option, confirm starts the mode on the selected row. Mouse and keyboard work too.
//
// Also the pause menu: Resume, and Front end (clears the hash and reloads, which opens the front end).
import { t } from '../i18n/index.js';

const CSS = `
#frontEnd { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 3;
  background: rgba(7,6,11,.6); }
#frontEnd .card { background: rgba(27,29,32,.97); border: 1px solid var(--line); border-radius: 6px; padding: 16px 24px;
  width: 560px; max-width: 100%; max-height: 100%; overflow: auto; box-sizing: border-box; }
#frontEnd h1 { font-size: 24px; margin: 0 0 4px; }
#frontEnd .sub { color: var(--dim); margin: 0 0 14px; }
#frontEnd h2 { font-size: 12px; margin: 16px 0 6px; color: var(--loot); font-weight: 600; text-transform: uppercase; letter-spacing: .06em; }
#frontEnd ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
#frontEnd .row { width: 100%; text-align: left; display: grid; grid-template-columns: 1fr auto; gap: 2px 12px; padding: 8px 10px; }
#frontEnd .row .d { color: var(--dim); font-size: 12px; grid-column: 1; }
#frontEnd .row .v { grid-row: 1; grid-column: 2; text-align: right; color: var(--loot); }
#frontEnd .row.sel { border-color: var(--loot); outline: 2px solid var(--loot); outline-offset: 1px; }
#frontEnd .keys { color: var(--dim); font-size: 12px; margin-top: 12px; }
#pauseMenu { position: absolute; top: calc(40% + 48px); left: 0; right: 0; display: none; justify-content: center; gap: 8px; z-index: 2; }
#pauseMenu button.sel { border-color: var(--loot); outline: 2px solid var(--loot); outline-offset: 1px; }
`;

function addStyle() {
  if (document.getElementById('frontEndCss')) return;
  const style = document.createElement('style');
  style.id = 'frontEndCss';
  style.textContent = CSS;
  document.head.appendChild(style);
}

// The hash words for a mode, its variant and the options (null words are defaults and write nothing).
export function frontEndWords(config, modeId, variantIndex, optionIndexes) {
  const m = config.modes.find((q) => q.id === modeId);
  const words = [m.word];
  const v = m.variants[variantIndex];
  if (v?.word) words.push(v.word);
  config.options.forEach((o, i) => {
    const w = o.values[optionIndexes[i] ?? 0]?.word;
    if (w) words.push(w);
  });
  return words;
}

// stage: where the panel goes. config: rules.frontEnd. go(words): write the hash and reload.
export function createFrontEnd(stage, config, go) {
  addStyle();
  const box = document.createElement('div');
  box.id = 'frontEnd';
  box.hidden = true;
  box.innerHTML = '<div class="card" role="dialog" aria-modal="true"></div>';
  stage.appendChild(box);
  const card = box.querySelector('.card');
  const variant = config.modes.map(() => 0);
  const option = config.options.map(() => 0);
  let sel = 0;
  // Selectable rows: modes first, then options. { kind: 'mode' | 'option', i, button }.
  let rows = [];

  function choose(i) {
    const m = config.modes[i];
    go(frontEndWords(config, m.id, variant[i], option));
  }

  function change(r, by) {
    if (r.kind === 'mode') {
      const n = config.modes[r.i].variants.length;
      if (n > 1) variant[r.i] = (variant[r.i] + by + n) % n;
    } else {
      const n = config.options[r.i].values.length;
      option[r.i] = (option[r.i] + by + n) % n;
    }
    render();
  }

  function render() {
    card.replaceChildren();
    const h1 = document.createElement('h1');
    h1.textContent = t('front.title');
    const sub = document.createElement('p');
    sub.className = 'sub';
    sub.textContent = t('front.sub');
    card.append(h1, sub);
    rows = [];
    const list = (heading) => {
      const h2 = document.createElement('h2');
      h2.textContent = heading;
      const ul = document.createElement('ul');
      card.append(h2, ul);
      return ul;
    };
    const addRow = (ul, r, name, desc, value) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.tabIndex = -1;
      b.className = 'row';
      b.dataset.row = `${r.kind}:${r.i}`;
      const n = document.createElement('span');
      n.textContent = name;
      const v = document.createElement('span');
      v.className = 'v';
      v.textContent = value ? `‹ ${value} ›` : '';
      const d = document.createElement('span');
      d.className = 'd';
      d.textContent = desc;
      b.append(n, v, d);
      const index = rows.length;
      b.addEventListener('click', (e) => {
        b.blur();
        sel = index;
        // A click on the value changes it; anywhere else starts the mode (or changes the option).
        if (r.kind === 'option' || e.target === v) change(r, 1);
        else choose(r.i);
      });
      li.appendChild(b);
      ul.appendChild(li);
      rows.push({ ...r, button: b });
    };
    const modes = list(t('front.modes'));
    config.modes.forEach((m, i) => {
      if (m.shelved) return; // (WO23) shelved modes aren't offered; their hash word still works
      const v = m.variants[variant[i]];
      addRow(modes, { kind: 'mode', i }, t(`front.${m.id}.name`), t(`front.${m.id}.desc`), v ? t(`front.${m.id}.${v.id}`) : '');
    });
    const options = list(t('front.options'));
    config.options.forEach((o, i) => {
      addRow(options, { kind: 'option', i }, t(`front.${o.id}.name`), t(`front.${o.id}.desc`), t(`front.${o.id}.${o.values[option[i]].id}`));
    });
    const keys = document.createElement('div');
    keys.className = 'keys';
    keys.textContent = t('front.keys');
    card.appendChild(keys);
    sel = Math.max(0, Math.min(rows.length - 1, sel));
    rows.forEach((r, i) => r.button.classList.toggle('sel', i === sel));
  }

  return {
    get open() {
      return !box.hidden;
    },
    show() {
      sel = 0;
      render();
      box.hidden = false;
    },
    hide() {
      box.hidden = true;
    },
    // Menu presses from src/input.js.
    onActions(a) {
      if (box.hidden || !rows.length) return;
      if (a.upPressed) sel = (sel - 1 + rows.length) % rows.length;
      if (a.downPressed) sel = (sel + 1) % rows.length;
      // Every press in the step counts, in order: move, change, then confirm.
      const r = rows[sel];
      if (a.leftPressed) change(r, -1);
      if (a.rightPressed) change(r, 1);
      rows.forEach((q, i) => q.button.classList.toggle('sel', i === sel));
      // On a short window the lower rows are below the fold: keep the selected one in view.
      if (a.upPressed || a.downPressed) rows[sel].button.scrollIntoView({ block: 'nearest' });
      if (a.confirmPressed) {
        if (r.kind === 'mode') choose(r.i);
        else change(r, 1);
      }
    },
  };
}

// The pause menu under the "Paused" title: Resume, Front end. resume(): unpause. frontEnd(): back to the menu.
export function createPauseMenu(stage, resume, frontEnd) {
  addStyle();
  const box = document.createElement('div');
  box.id = 'pauseMenu';
  stage.appendChild(box);
  const items = [
    ['pause.resume', resume],
    ['pause.frontEnd', frontEnd],
  ].map(([key, act]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.tabIndex = -1;
    b.dataset.item = key;
    b.textContent = t(key);
    b.addEventListener('click', () => {
      b.blur();
      act();
    });
    box.appendChild(b);
    return { b, act };
  });
  let sel = 0;
  const mark = () => items.forEach((q, i) => q.b.classList.toggle('sel', i === sel));
  return {
    show(on) {
      box.style.display = on ? 'flex' : 'none';
      if (on) sel = 0;
      mark();
    },
    onActions(a) {
      if (a.upPressed || a.leftPressed) sel = (sel - 1 + items.length) % items.length;
      if (a.downPressed || a.rightPressed) sel = (sel + 1) % items.length;
      mark();
      if (a.confirmPressed) items[sel].act();
    },
  };
}

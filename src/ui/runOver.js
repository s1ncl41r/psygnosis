// The run-over screen (run and endless): run stats, "Start new run" and "Copy run stats".
// The input layer starts a new run on confirm (south button, Space, Enter), so the button isn't focused: a
// focused button would also take Space or Enter and start twice.
import { t } from '../i18n/index.js';
import { copyWithFeedback, statRows } from './stats.js';

const CSS = `
#over { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 4; }
#over .card { background: rgba(27,29,32,.94); border: 1px solid var(--line); border-radius: 6px; padding: 20px 24px;
  max-width: 540px; max-height: 100%; overflow: auto; box-sizing: border-box; }
#over h1 { font-size: 20px; margin: 0 0 8px; }
#over table { border-collapse: collapse; margin: 0 0 16px; width: 100%; }
#over td { padding: 2px 0; font-variant-numeric: tabular-nums; }
#over td:first-child { color: var(--dim); padding-right: 16px; }
#over td:last-child { text-align: right; }
#over .row { display: flex; gap: 8px; }
#over .keys { color: var(--dim); font-size: 12px; margin-top: 10px; }
`;

export function createRunOver(stage, onAgain) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const box = document.createElement('div');
  box.id = 'over';
  box.hidden = true;
  box.innerHTML = `<div class="card"><h1></h1><table></table><div class="row"><button class="solid" type="button" data-a="again"></button><button type="button" data-a="copy"></button></div><div class="keys"></div></div>`;
  stage.appendChild(box);
  box.querySelector('h1').textContent = t('over.title');
  // A pad's south button (or Space or Enter) also starts a new run: main.js hands it over (WO8).
  box.querySelector('.keys').textContent = t('over.keys');
  const again = box.querySelector('[data-a=again]');
  const copy = box.querySelector('[data-a=copy]');
  again.textContent = t('over.again');
  copy.textContent = t('over.copy');
  let text = '';
  again.addEventListener('click', () => {
    again.blur();
    onAgain();
  });
  copy.addEventListener('click', () => copyWithFeedback(copy, text, t('over.copy')));

  return {
    show(W, statsText) {
      text = statsText;
      const table = box.querySelector('table');
      table.innerHTML = '';
      for (const [k, v] of statRows(W)) {
        const tr = document.createElement('tr');
        const a = document.createElement('td');
        const b = document.createElement('td');
        a.textContent = k;
        b.textContent = String(v);
        tr.append(a, b);
        table.appendChild(tr);
      }
      box.hidden = false;
    },
    hide() {
      box.hidden = true;
    },
    get open() {
      return !box.hidden;
    },
  };
}

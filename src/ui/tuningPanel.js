// Live tuning panel: sliders change the tuning tables while the game runs. "Copy settings" copies every
// tuning value as JSON; in sandbox mode it can also copy the run stats.
import { t } from '../i18n/index.js';
import { copyWithFeedback } from './stats.js';

// [group, [label id, table, key, min, max, step]...] — ranges from the greybox.
const GROUPS = [
  ['tune.feel', [
    ['tune.groundGrip', 'feel', 'groundGrip', 2, 25, 1],
    ['tune.airControl', 'feel', 'airControl', 0, 12, 0.5],
    ['tune.jumpPower', 'feel', 'jumpPower', 6, 20, 0.5],
    ['tune.gravity', 'feel', 'gravity', 10, 50, 1],
    ['tune.tackleSpeed', 'feel', 'tackleSpeed', 10, 36, 1],
    ['tune.tackleTime', 'feel', 'tackleTime', 0.1, 0.5, 0.02],
    ['tune.slideTime', 'feel', 'slideTime', 0, 1, 0.02],
    ['tune.slideGrip', 'feel', 'slideGrip', 0, 12, 0.5],
  ]],
  ['tune.tension', [
    ['tune.tackleCooldown', 'feel', 'tackleCooldown', 0, 10, 0.25],
    ['tune.slamCooldown', 'feel', 'slamCooldown', 0, 10, 0.25],
    ['tune.toolCost', 'rules', 'toolCost', 0, 4, 1],
  ]],
  ['tune.chaos', [
    ['tune.chaosAmount', 'feel', 'chaos', 0, 3, 0.1],
    ['tune.bounce', 'feel', 'bounce', 0, 1, 0.05],
  ]],
  ['tune.rules', [
    ['tune.playerSpeed', 'feel', 'playerSpeed', 5, 14, 0.5],
    // Step 0.1 (WO5): at 0.5 the slider could not sit on the starting 5.7, and touching it lost that value.
    ['tune.defenderSpeed', 'rules', 'defenderSpeed', 2, 11, 0.1],
    ['tune.heatPerBlock', 'rules', 'heatPerBlock', 0, 0.15, 0.01],
    ['tune.blocksPerDefender', 'rules', 'blocksPerDefender', 1, 8, 1],
    ['tune.baseDefenders', 'rules', 'baseDefenders', 0, 8, 1],
    ['tune.streakWindow', 'rules', 'streakWindow', 3, 20, 1],
    ['tune.weightPerBlock', 'rules', 'weightPerBlock', 0, 0.06, 0.005],
  ]],
  ['tune.view', [['tune.camDistance', 'looks', 'camDistance', 8, 36, 1]]],
  ['tune.sound', [['tune.volume', 'sound', 'volume', 0, 1, 0.05]]],
];

const CSS = `
#tune { position: absolute; top: 8px; right: 14px; bottom: 8px; overflow: auto; box-sizing: border-box; width: 280px;
  background: rgba(27,29,32,.96); border: 1px solid var(--line); border-radius: 6px; padding: 12px 14px;
  display: grid; gap: 8px; align-content: start; z-index: 3; }
#tune label { display: grid; gap: 2px; color: var(--dim); font-size: 12px; }
#tune label span { color: var(--ink); }
#tune input { width: 100%; accent-color: var(--loot); }
#tune h2 { font-size: 12px; margin: 6px 0 0; color: var(--loot); font-weight: 600; text-transform: uppercase; letter-spacing: .06em; }
`;

// tables: { feel, rules, looks, sound }. getStatsText(): the run stats as text, or null outside sandbox.
export function createTuningPanel(stage, toggle, tables, getStatsText) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const panel = document.createElement('div');
  panel.id = 'tune';
  panel.hidden = true;
  stage.appendChild(panel);

  for (const [group, sliders] of GROUPS) {
    const h = document.createElement('h2');
    h.textContent = t(group);
    panel.appendChild(h);
    for (const [label, table, key, min, max, step] of sliders) {
      const l = document.createElement('label');
      const out = document.createElement('span');
      const input = document.createElement('input');
      Object.assign(input, { type: 'range', min, max, step, value: tables[table][key] });
      // Which tuning value this slider sets (read by checks).
      input.dataset.table = table;
      input.dataset.key = key;
      out.textContent = String(tables[table][key]);
      input.addEventListener('input', () => {
        tables[table][key] = parseFloat(input.value);
        out.textContent = input.value;
      });
      l.append(t(label) + ' ', out, input);
      panel.appendChild(l);
    }
  }

  const copy = document.createElement('button');
  copy.type = 'button';
  copy.textContent = t('tune.copy');
  copy.addEventListener('click', () => copyWithFeedback(copy, JSON.stringify(tables, null, 2), t('tune.copy')));
  panel.appendChild(copy);

  const copyStats = document.createElement('button');
  copyStats.type = 'button';
  copyStats.textContent = t('over.copy');
  copyStats.addEventListener('click', () => {
    const text = getStatsText();
    if (text) copyWithFeedback(copyStats, text, t('over.copy'));
  });
  panel.appendChild(copyStats);

  function show(open) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? t('tune.close') : t('tune.open');
  }
  toggle.addEventListener('click', () => {
    show(panel.hidden);
    toggle.blur();
  });
  show(false);

  return {
    show,
    // The stats copy button only shows in sandbox mode (run rules show stats on the run-over screen).
    setMode(mode) {
      copyStats.hidden = mode !== 'sandbox';
    },
  };
}

// Run stats as labelled rows (all text from src/i18n/en.json), and as plain text to copy.
import { t } from '../i18n/index.js';
import { looks } from '../tuning/looks.js';

export function statRows(W) {
  const s = W.stats;
  const secs = (v) => t('stats.seconds', { s: v.toFixed(1) });
  const ended = s.endedBy ? t('stats.endedCharged', { n: s.endedBy.carried }) : t('stats.notEnded');
  const rows = [
    [t('stats.mode'), s.mode === 'run' ? t('stats.modeRun') : t('stats.modeSandbox')],
    [t('stats.score'), W.score],
    [t('stats.time'), secs(s.time)],
    [t('stats.banks'), s.banks],
    [t('stats.blocksBanked'), s.blocksBanked],
    [t('stats.perBank'), s.banks ? (s.blocksBanked / s.banks).toFixed(1) : '0'],
    [t('stats.dunks'), s.dunks],
    [t('stats.jumps'), s.jumps],
    [t('stats.tackles'), s.tacklesLanded],
    [t('stats.stomps'), s.stomps],
    [t('stats.bestStreak'), 'x' + s.bestStreak],
    [t('stats.tallest'), s.tallestStack],
    [t('stats.stolen'), s.stolen],
    [t('stats.expired'), s.expired],
    [t('stats.hits'), s.hits],
    [t('stats.endedBy'), ended],
  ];
  for (const [k, v] of Object.entries(s.stateTime)) {
    rows.push([t('stats.stateTime', { state: t('stats.state.' + k) }), secs(v)]);
  }
  return rows;
}

export function statsText(W, tuning) {
  return (
    t('title') + '\n' +
    statRows(W).map(([k, v]) => k + ': ' + v).join('\n') +
    '\n\n' + JSON.stringify(tuning, null, 2)
  );
}

// Copy text, then show the result on the button for a moment.
export function copyWithFeedback(button, text, label) {
  const done = (ok) => {
    button.textContent = t(ok ? 'copy.done' : 'copy.failed');
    setTimeout(() => { button.textContent = label; }, looks.copiedLabelMs);
  };
  try {
    globalThis.navigator.clipboard.writeText(text).then(() => done(true), () => done(false));
  } catch {
    done(false);
  }
}

// Run stats as labelled rows (all text from src/i18n/en.json), and as plain text to copy.
import { t } from '../i18n/index.js';
import { looks } from '../tuning/looks.js';
import { riftOn } from '../sim/owned.js';

export function statRows(W) {
  const s = W.stats;
  const secs = (v) => t('stats.seconds', { s: v.toFixed(1) });
  // (WO14) The giant's fist can end a run too.
  // (WO21) Downward: the last health can go off the edge.
  // (WO24) A spitter's direct hit can end it in the arena.
  // (WO25) The arena's touches and swats name the creature.
  const endedId = { giant: 'stats.endedGiant', fell: 'stats.endedFell', spat: 'stats.endedSpat', touched: 'stats.endedTouched', swatted: 'stats.endedSwatted' }[s.endedBy?.why] ?? 'stats.endedCharged';
  const kind = s.endedBy?.kind ? t('stats.kind.' + s.endedBy.kind) : '';
  const ended = s.endedBy ? t(endedId, { n: s.endedBy.carried, kind }) : t('stats.notEnded');
  const modeName = { run: 'stats.modeRun', endless: 'stats.modeEndless', sandbox: 'stats.modeSandbox', pitch: 'stats.modePitch', down: 'stats.modeDown', arena: 'stats.modeArena' }[s.mode];
  const rows = [[t('stats.mode'), t(modeName)]];
  // (WO24) The arena: time survived, score, spheres banked, the best bank, dunks by kind, the creatures met in
  // order, and the saved bests; then the shared rows below (how it ended among them).
  if (s.mode === 'arena' && W.arena) {
    rows.push(
      [t('stats.survived'), secs(W.arena.t)],
      [t('stats.score'), W.score],
      [t('stats.blocksBanked'), s.blocksBanked],
      [t('stats.bestBank'), s.bestBank],
    );
    for (const [move, n] of Object.entries(s.styleBanks)) rows.push([t('stats.styleBanks', { move: t('style.' + move) }), n]);
    rows.push(
      [t('stats.creaturesMet'), W.arena.met.length ? W.arena.met.map((k) => t('creature.' + k)).join(', ') : t('stats.boughtNone')],
    );
    if (s.arenaBest) rows.push([t('stats.arenaBest'), t('stats.arenaBestValue', { score: s.arenaBest.score, s: s.arenaBest.time.toFixed(1) })]);
    rows.push(
      [t('stats.knocked'), s.knocked], [t('stats.spitHits'), s.spitHits], [t('stats.splits'), s.splits],
      [t('stats.blocked'), s.blocked], [t('stats.popped'), s.popped],
    );
  }
  // (WO21) Downward: the floor reached, the score, knockouts, the best floor (saved), bombs, breakthroughs, the best
  // power, the seed (the same seed gives the same floors); then the shared rows below.
  if (s.mode === 'down') {
    rows.push(
      [t('stats.floor'), s.floor],
      [t('stats.score'), W.score],
      [t('stats.knockouts'), s.knockouts],
      [t('stats.bestFloor'), Math.max(s.floor, s.bestFloor ?? 0)],
      [t('stats.breakthroughs'), s.breakthroughs],
      [t('stats.bombs'), s.bombs],
      [t('stats.bestPower'), s.bestPower.toFixed(1)],
      [t('stats.fellOff'), s.fellOff],
      [t('stats.seed'), W.seed],
    );
  }
  // (WO19) The pitch's match: team, score against target, medal, trips, the best trip, and how it ended; then the
  // shared rows below (dunks, spheres banked, stolen, hits, time).
  // (WO20) Three touches and one score: team, medal, the winning load, its time and touches, attempts, and touches
  // taken by defender type across every attempt.
  if (s.mode === 'pitch' && W.match?.sudden) {
    const won = s.matchEnd === 'score';
    rows.push(
      [t('stats.team'), t(`team.${W.match.team}.name`)],
      [t('stats.medal'), s.medal ? t('medal.' + s.medal) : t('ladder.noMedal')],
      [t('stats.load'), won ? t(s.winDunk ? 'over.dunked' : 'over.walked', { n: s.winLoad }) : t('stats.notEnded')],
      [t('stats.matchTime'), secs(won ? s.winTime : W.match.time)],
      [t('stats.touches'), won ? s.winTouches : W.match.touches],
      [t('stats.attempts'), s.attempts],
    );
    for (const [kind, n] of Object.entries(s.touchedBy)) rows.push([t('stats.touchedBy', { kind: t('stats.kind.' + kind) }), n]);
    const taken = Object.entries(s.pickups).filter(([, n]) => n > 0).map(([k, n]) => `${t(`pickup.${k}.name`)} ${n}`);
    rows.push(
      [t('stats.pickups'), taken.length ? taken.join(', ') : t('stats.boughtNone')],
      [t('stats.dunks'), s.dunks], [t('stats.jumps'), s.jumps], [t('stats.tackles'), s.tacklesLanded], [t('stats.stomps'), s.stomps],
      [t('stats.bounces'), s.bounces], [t('stats.stolen'), s.stolen], [t('stats.time'), secs(s.time)],
    );
    rows.push([t('stats.moveModel', { model: t('stats.' + W.feel.moveModel) }), '']);
    return rows;
  }
  if (s.mode === 'pitch' && W.match) {
    const one = (v) => (Math.round(v * 10) / 10).toFixed(1);
    const endedPitch = s.matchEnd === 'clock' ? t('stats.endedClock') : s.matchEnd === 'health' ? t('stats.endedHealth') : t('stats.notEnded');
    rows.push(
      [t('stats.team'), t(`team.${W.match.team}.name`)],
      [t('stats.score'), t('hud.score', { score: one(W.match.score), target: W.team.target })],
      [t('stats.medal'), s.medal ? t('medal.' + s.medal) : t('ladder.noMedal')],
      [t('stats.trips'), W.match.trips.length],
      [t('stats.bestTrip'), one(W.match.best)],
      [t('stats.dunks'), s.dunks],
      [t('stats.blocksBanked'), s.blocksBanked],
      [t('stats.stolen'), s.stolen],
      [t('stats.hits'), s.hits],
      [t('stats.time'), secs(s.time)],
      [t('stats.endedBy'), endedPitch],
    );
    const taken = Object.entries(s.pickups).filter(([, n]) => n > 0).map(([k, n]) => `${t(`pickup.${k}.name`)} ${n}`);
    rows.push([t('stats.pickups'), taken.length ? taken.join(', ') : t('stats.boughtNone')]);
    rows.push([t('stats.dunkValue'), s.dunkValue.toFixed(1)], [t('stats.walkValue'), s.walkValue.toFixed(1)], [t('stats.bounces'), s.bounces]);
    rows.push([t('stats.moveModel', { model: t('stats.' + W.feel.moveModel) }), '']);
    return rows;
  }
  // The loop (WO8): rounds, both currencies, style banks by move, the buzzer's losses, what was bought.
  const names = (ids) => (ids.length ? ids.map((id) => (id === 'heal' ? t('pick.heal.name') : t(`shop.${id}.name`))).join(', ') : t('stats.boughtNone'));
  const twists = () => (W.run?.twists.length ? W.run.twists.map((id) => t(`twist.${id}.name`)).join(', ') : t('stats.boughtNone'));
  // (WO16) The target loop: the round reached and its target, the picks, heals and twists.
  if (s.mode === 'run' && W.run?.loop === 'target') {
    rows.push(
      [t('stats.rounds'), s.rounds],
      [t('stats.target'), s.target],
      [t('stats.picks'), names(s.picks)],
      [t('stats.heals'), s.heals],
      [t('stats.pickSkipped'), names(s.skipped)],
      [t('stats.twists'), twists()],
      [t('stats.palSaves'), s.palSaves],
      [t('stats.styleEarned'), s.styleEarned],
    );
    for (const [move, n] of Object.entries(s.styleBanks)) rows.push([t('stats.styleBanks', { move: t('style.' + move) }), n]);
  } else if (s.mode === 'run') {
    rows.push(
      [t('stats.rounds'), s.rounds],
      [t('stats.lootEarned'), s.lootEarned],
      [t('stats.styleEarned'), s.styleEarned],
    );
    for (const [move, n] of Object.entries(s.styleBanks)) rows.push([t('stats.styleBanks', { move: t('style.' + move) }), n]);
    rows.push(
      [t('stats.lostAtBuzzer'), s.lostAtBuzzer],
      [t('stats.bought'), names(s.bought)],
      // (WO9) The draft: rerolls, and every pick offered but not bought; the twists met; Pal's rescues.
      [t('stats.rerolls'), s.rerolls],
      [t('stats.skipped'), names(s.skipped)],
      [t('stats.twists'), twists()],
      [t('stats.palSaves'), s.palSaves],
    );
  }
  // (WO16) Pickups taken, by kind (the run and the sandbox), and defenders bowled over.
  if (s.mode !== 'endless') {
    const taken = Object.entries(s.pickups).filter(([, n]) => n > 0).map(([k, n]) => `${t(`pickup.${k}.name`)} ${n}`);
    rows.push([t('stats.pickups'), taken.length ? taken.join(', ') : t('stats.boughtNone')], [t('stats.bowled'), s.bowled]);
  }
  // (WO17) Rift rules: target value from dunks and from walk-ins, and bounces off heads while carrying.
  if (riftOn(W)) {
    rows.push([t('stats.dunkValue'), s.dunkValue.toFixed(1)], [t('stats.walkValue'), s.walkValue.toFixed(1)], [t('stats.bounces'), s.bounces]);
  }
  rows.push(
    [t('stats.score'), W.score],
    [t('stats.time'), secs(s.time)],
    [t('stats.banks'), s.banks],
    [t('stats.blocksBanked'), s.blocksBanked],
    [t('stats.perBank'), s.banks ? (s.blocksBanked / s.banks).toFixed(1) : '0'],
    [t('stats.dunks'), s.dunks],
    [t('stats.jumps'), s.jumps],
    // (WO21)
    [t('stats.chargeJumps'), s.chargeJumps],
    // (WO12)
    [t('stats.airDashes'), s.airDashes],
    [t('stats.winded'), s.winded],
    // (WO25) Shoot.
    [t('stats.shots'), s.shots],
    [t('stats.longShots'), s.longShots],
    [t('stats.misses'), s.misses],
    [t('stats.emptyPresses'), s.emptyPresses],
    [t('stats.tackles'), s.tacklesLanded],
    [t('stats.stomps'), s.stomps],
    [t('stats.swatted'), s.swatted],
    [t('stats.swatBlocks'), s.swatBlocks],
    [t('stats.bestStreak'), 'x' + s.bestStreak],
    [t('stats.tallest'), s.tallestStack],
    [t('stats.stolen'), s.stolen],
    [t('stats.expired'), s.expired],
    [t('stats.hits'), s.hits],
  );
  // (WO14) The giant; (WO15) not shown while he is shelved.
  if (!W.rules.giant.shelved) {
    rows.push(
      [t('stats.giantGifts'), s.giantGifts],
      [t('stats.giantMeddles'), s.giantMeddles],
      [t('stats.giantSlams'), s.giantSlams],
      [t('stats.giantSlammed'), s.giantSlammed],
    );
  }
  rows.push([t('stats.endedBy'), ended]);
  // (WO10) The movement model at the end of the run, next to the seconds in each state.
  rows.push([t('stats.moveModel', { model: t('stats.' + W.feel.moveModel) }), '']);
  for (const [k, v] of Object.entries(s.stateTime)) {
    const label = k === 'planting' ? t('stats.planting') : t('stats.stateTime', { state: t('stats.state.' + k) });
    rows.push([label, secs(v)]);
  }
  return rows;
}

export function statsText(W, tuning) {
  return (
    t('title') + '\n' +
    statRows(W).map(([k, v]) => (v === '' ? k : k + ': ' + v)).join('\n') +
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

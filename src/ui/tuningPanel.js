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
    ['tune.dashWindup', 'feel', 'dashWindup.time', 0, 0.4, 0.02],
    ['tune.dashWindupKeep', 'feel', 'dashWindup.keep', 0, 1, 0.05],
    ['tune.slideTime', 'feel', 'slideTime', 0, 1, 0.02],
    ['tune.slideGrip', 'feel', 'slideGrip', 0, 12, 0.5],
    // (WO21) The charged jump (the work order's "Movement group" is this one, Feel).
    ['tune.chargeJumpOn', 'feel', 'chargeJump.on', { off: false, on: true }],
    ['tune.chargeFill', 'feel', 'chargeJump.fill', 0.2, 2, 0.05],
    ['tune.chargeUp', 'feel', 'chargeJump.up', 0, 1.5, 0.05],
    ['tune.chargeForward', 'feel', 'chargeJump.forward', 0, 12, 0.5],
    ['tune.chargeLoadSlow', 'feel', 'chargeJump.loadSlow', 0, 0.2, 0.01],
    ['tune.staminaChargeJump', 'feel', 'stamina.chargeJump', 0, 100, 5],
    // (WO23) Everything on the jump button: the tap window, the slam's mash guard, and the old split layout.
    ['tune.controls', 'feel', 'controls', { off: 'x', on: 'split' }],
    ['tune.tapTime', 'feel', 'chargeJump.tapTime', 0, 0.2, 0.01],
    ['tune.slamAfter', 'feel', 'slamAfter', 0, 0.4, 0.02],
    // (WO25) Shoot (B / K).
    ['tune.shootMin', 'feel', 'shoot.min', 1, 6, 0.25],
    ['tune.shootMax', 'feel', 'shoot.max', 6, 20, 0.5],
    ['tune.shootFill', 'feel', 'shoot.fill', 0.3, 2, 0.05],
    ['tune.shootLoadSlow', 'feel', 'shoot.loadSlow', 0, 0.1, 0.005],
    // (WO26) The throw's angle, its gravity, its launch kick. (WO25's apex slider is gone with the shelved lob.)
    ['tune.shootAngle', 'feel', 'shoot.angle', 25, 60, 1],
    ['tune.shootGravity', 'feel', 'shoot.gravityScale', 0.8, 2, 0.05],
    ['tune.shootKick', 'feel', 'shoot.kick', 0, 0.2, 0.01],
    ['tune.shootCatch', 'feel', 'shoot.catch', 0.5, 3, 0.1],
    ['tune.shootStop', 'feel', 'shoot.stopTime', 0, 0.5, 0.02],
  ]],
  // (WO12) Stamina: jumping and dashing use it.
  ['tune.stamina', [
    ['tune.staminaMax', 'feel', 'stamina.max', 20, 300, 10],
    ['tune.staminaJump', 'feel', 'stamina.jump', 0, 100, 5],
    ['tune.staminaDoubleJump', 'feel', 'stamina.doubleJump', 0, 100, 5],
    ['tune.staminaDash', 'feel', 'stamina.dash', 0, 100, 5],
    ['tune.staminaAirDash', 'feel', 'stamina.airDash', 0, 100, 5],
    ['tune.staminaRegen', 'feel', 'stamina.regen', 5, 150, 5],
    ['tune.staminaRegenDelay', 'feel', 'stamina.regenDelay', 0, 2, 0.05],
    ['tune.staminaShoot', 'feel', 'stamina.shoot', 0, 100, 5],
  ]],
  // (WO10) The momentum movement test. A row whose min is { off, on } is a checkbox setting one of two values.
  ['tune.momentum', [
    ['tune.moveModel', 'feel', 'moveModel', { off: 'grip', on: 'momentum' }],
    ['tune.momAccel', 'feel', 'momentum.accel', 6, 60, 1],
    ['tune.momBrake', 'feel', 'momentum.brake', 6, 60, 1],
    ['tune.momTurnSlow', 'feel', 'momentum.turnSlow', 180, 1440, 20],
    ['tune.momTurnFast', 'feel', 'momentum.turnFast', 60, 720, 10],
    ['tune.momTurnLoss', 'feel', 'momentum.turnSpeedLoss', 0, 1, 0.05],
    ['tune.momLineUp', 'feel', 'momentum.lineUpAngle', 5, 90, 5],
    ['tune.momPlantAngle', 'feel', 'momentum.plantAngle', 90, 180, 5],
    ['tune.momPlantMinSpeed', 'feel', 'momentum.plantMinSpeed', 0, 9, 0.5],
    ['tune.momPlantBrake', 'feel', 'momentum.plantBrake', 10, 80, 1],
    ['tune.momPlantExit', 'feel', 'momentum.plantExit', 0, 4, 0.25],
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
  // (WO17) The Rift rules test.
  ['tune.rift', [
    ['tune.riftOn', 'rules', 'rift.on', { off: false, on: true }],
    ['tune.riftWalkValue', 'rules', 'rift.walkValue', 0, 1, 0.05],
    ['tune.riftLoadBonus', 'rules', 'rift.loadBonus', 0, 0.5, 0.01],
    ['tune.riftRimPost', 'rules', 'rift.rimPost', 1, 5, 0.1],
    ['tune.riftLaneAt', 'rules', 'rift.laneAt', 0.2, 0.9, 0.05],
    ['tune.riftLaneSpread', 'rules', 'rift.laneSpread', 1, 5, 0.1],
    ['tune.riftLaneGuard', 'rules', 'rift.laneGuard', 1, 7, 0.1],
    ['tune.riftTrapBack', 'rules', 'rift.trapBack', 1, 6, 0.1],
    ['tune.riftZoneRing', 'rules', 'rift.zoneRing', 3, 9, 0.1],
    ['tune.riftReact', 'rules', 'rift.react', 0, 1, 0.05],
    ['tune.riftWaveBase', 'rules', 'rift.waveBase', 2, 10, 0.1],
    ['tune.riftWavePer', 'rules', 'rift.wavePer', 0, 3, 0.1],
    ['tune.riftTargetFirst', 'rules', 'rift.target.first', 4, 40, 1],
    ['tune.riftTargetPerRound', 'rules', 'rift.target.perRound', 0, 15, 1],
  ]],
  // (WO16) Loot spheres' size; the target loop's targets and pick; pickups.
  ['tune.loot', [
    ['tune.lootRadius', 'rules', 'lootRadius', 0.15, 0.4, 0.01],
  ]],
  ['tune.target', [
    ['tune.targetFirst', 'rules', 'target.first', 5, 60, 1],
    ['tune.targetPerRound', 'rules', 'target.perRound', 0, 20, 1],
  ]],
  ['tune.pick', [
    ['tune.pickMutations', 'rules', 'pick.mutations', 1, 4, 1],
    ['tune.pickHeal', 'rules', 'pick.heal', 1, 5, 1],
  ]],
  ['tune.pickups', [
    ['tune.pickupsEveryMin', 'rules', 'pickups.every.0', 3, 40, 1],
    ['tune.pickupsEveryMax', 'rules', 'pickups.every.1', 3, 40, 1],
    ['tune.pickupsMax', 'rules', 'pickups.max', 0, 5, 1],
    ['tune.pickupsLife', 'rules', 'pickups.life', 3, 30, 1],
  ]],
  ['tune.view', [
    ['tune.camDistance', 'looks', 'camDistance', 8, 36, 1],
    ['tune.camTilt', 'looks', 'camTiltDeg', 20, 70, 1], // (WO14)
    ['tune.pitchCamLead', 'looks', 'pitchCam.lead', 0, 15, 0.5], // (WO19) the pitch only
    ['tune.skinAll', 'creatures', 'skinAll', { off: null, on: 'translucent' }], // (WO33)
    ['tune.playerModel', 'looks', 'playerModel.on', { off: false, on: true }], // (WO30)
    ['tune.modelLeanKeep', 'looks', 'playerModel.body.leanKeep', 0, 1, 0.05], // (WO31)
    ['tune.modelSquashKeep', 'looks', 'playerModel.body.squashKeep', 0, 1, 0.05],
  ]],
  // (WO14) The giant: his mood and his acts.
  ['tune.giant', [
    ['tune.giantEnabled', 'rules', 'giant.enabled', { off: false, on: true }],
    ['tune.giantDrift', 'rules', 'giant.drift', 0, 0.2, 0.01],
    ['tune.giantCooldown', 'rules', 'giant.actCooldown', 3, 40, 1],
    ['tune.giantDelightAt', 'rules', 'giant.delightAt', -1, 0, 0.05],
    ['tune.giantFuryAt', 'rules', 'giant.furyAt', 0, 1, 0.05],
    ['tune.giantDullAfter', 'rules', 'giant.dullAfter', 3, 30, 1],
    ['tune.giantSlamRadius', 'rules', 'giant.slamRadius', 2, 8, 0.5],
    ['tune.giantSlamDamage', 'rules', 'giant.slamDamage', 0, 2, 1],
    ['tune.giantGiftBlocks', 'rules', 'giant.giftBlocks', 1, 12, 1],
  ]],
  ['tune.sound', [['tune.volume', 'sound', 'volume', 0, 1, 0.05]]],
];

// WO8: round time, defenders per round, every style value and every shop price, from the rules table itself.
// A key may be a path into a nested table ('round.time'). Label: an id, or [id, vars].
// (WO16) In the target loop (rules.loop 'target') the round time and every price are hidden: no clock, no shop.
const loopGroup = (rules) => {
  const timed = rules.loop === 'timed';
  return ['tune.loop', [
    ...(timed ? [['tune.roundTime', 'rules', 'round.time', 15, 180, 5]] : []),
    ['tune.defendersPerRound', 'rules', 'round.defendersPerRound', 0, 4, 1],
    ...Object.keys(rules.style.value).map((m) =>
      [['tune.styleValue', { move: ['style.' + m] }], 'rules', 'style.value.' + m, 0, 10, 1]),
    ...(timed ? [
      ...rules.shop.items.map((id) =>
        [['tune.price', { item: [`shop.${id}.name`] }], 'rules', `shop.${id}.price`, 0, 40, 1]),
      // (WO9) Patch up's rising price, the draft and its reroll.
      ['tune.patchUpStep', 'rules', 'shop.patchUp.priceStep', 0, 12, 1],
      ['tune.draftSize', 'rules', 'shop.draft.offer', 1, 6, 1],
      ['tune.rerollPrice', 'rules', 'shop.draft.rerollPrice', 0, 20, 1],
      ['tune.rerollStep', 'rules', 'shop.draft.rerollStep', 0, 10, 1],
    ] : []),
    // (WO9) When twists arrive.
    ['tune.twistFirst', 'rules', 'twists.firstRound', 2, 12, 1],
    ['tune.twistEvery', 'rules', 'twists.every', 1, 6, 1],
  ]];
};

// (WO19) The pitch: the match clock, spheres per trip, when a line counts as beaten, a grabber's press range, the
// pause between trips; and the current team's target and speed (tables.teams, by index). The camera's lead
// toward the goal is in the View group. (WO20) First: three touches and one score (on/off, from the next match),
// touches per attempt, the out pause, whether grabbers hurt, spheres per attempt, and the team's silver and gold
// loads.
const pitchGroup = (i) => [
  ['tune.sudden', 'rules', 'sudden.on', { off: false, on: true }],
  ['tune.suddenHits', 'rules', 'sudden.hits', 1, 6, 1],
  ['tune.suddenOutPause', 'rules', 'sudden.outPause', 0, 1.5, 0.05],
  ['tune.suddenGrabberHurts', 'rules', 'sudden.grabberHurts', { off: false, on: true }],
  ['tune.suddenLoot', 'rules', 'sudden.loot.count', 5, 40, 1],
  ['tune.teamSilver', 'teams', `${i}.silver`, 1, 20, 1],
  ['tune.teamGold', 'teams', `${i}.gold`, 1, 20, 1],
  ['tune.pitchTime', 'rules', 'pitch.time', 30, 300, 5],
  ['tune.pitchLoot', 'rules', 'pitch.loot.count', 5, 60, 1],
  ['tune.pitchPassBy', 'rules', 'pitch.passBy', 0, 8, 0.5],
  ['tune.pitchPress', 'rules', 'pitch.pressRange', 2, 12, 0.5],
  ['tune.pitchTripPause', 'rules', 'pitch.tripPause', 0, 3, 0.1],
  ['tune.teamTarget', 'teams', `${i}.target`, 5, 120, 1],
  ['tune.teamSpeed', 'teams', `${i}.speed`, 0.6, 1.5, 0.05],
];

// (WO21) Downward: shown in that mode only. Floor size, gap and eye apply to floors built after a change.
const downGroup = [
  ['tune.downRadius', 'rules', 'down.radius', 8, 20, 0.5],
  ['tune.downGap', 'rules', 'down.gap', 6, 20, 0.5],
  ['tune.downStrength', 'rules', 'down.strength.first', 1, 20, 0.5],
  ['tune.downStrengthPer', 'rules', 'down.strength.per', 0, 6, 0.5],
  ['tune.downHeightPer', 'rules', 'down.heightPer', 0, 0.4, 0.01],
  ['tune.downBreakBase', 'rules', 'down.breakBase', 1, 6, 0.25],
  ['tune.downBreakPer', 'rules', 'down.breakPer', 0, 1, 0.05],
  ['tune.downEye', 'rules', 'down.eye.r', 0.8, 3, 0.1],
  ['tune.downLoot', 'rules', 'down.loot.first', 4, 30, 1],
  ['tune.downCreatures', 'rules', 'down.creatures.first', 0, 10, 1],
  ['tune.downCreaturesPer', 'rules', 'down.creatures.per', 0, 3, 1],
];

// (WO24) The arena: shown in that mode only. Its size, how the base count grows, style's weight in a bank's points,
// and per roster entry a checkbox (keep the creature in or out) and when it joins (seconds). The court's radius
// applies from the next run.
const arenaGroup = (rules) => [
  ['tune.arenaRadius', 'rules', 'arena.courtRadius', 14, 28, 0.5],
  ['tune.arenaBaseStart', 'rules', 'arena.base.start', 0, 8, 1],
  ['tune.arenaBaseEvery', 'rules', 'arena.base.every', 5, 60, 1],
  ['tune.arenaBaseMax', 'rules', 'arena.base.max', 2, 18, 1],
  ['tune.arenaStylePer', 'rules', 'arena.stylePer', 0, 1, 0.05],
  // (WO25) Touch hurts, grabbers as scavengers, bumpers hunting: all three off is the WO24 arena.
  ['tune.arenaTouchHurts', 'rules', 'arena.touchHurts', { off: false, on: true }],
  ['tune.arenaGrabberSteals', 'rules', 'arena.grabberSteals', { off: false, on: true }],
  ['tune.arenaBumpersHunt', 'rules', 'arena.bumpersHunt', { off: false, on: true }],
  ...rules.arena.roster.flatMap((r, i) => [
    [['tune.rosterOn', { name: ['creature.' + r.type] }], 'rules', `arena.roster.${i}.on`, { off: false, on: true }],
    [['tune.rosterAt', { name: ['creature.' + r.type] }], 'rules', `arena.roster.${i}.at`, 0, 300, 5],
  ]),
];

// (WO24) The arena's creatures, everywhere (the sandbox has them too): each one's key numbers.
const creaturesGroup = [
  ['tune.spitterRange', 'rules', 'spitter.range', 4, 24, 0.5],
  ['tune.spitterWindup', 'rules', 'spitter.windup', 0.2, 2, 0.05],
  ['tune.spitterFlight', 'rules', 'spitter.flight', 0.4, 2.5, 0.05],
  ['tune.spitterPuddle', 'rules', 'spitter.puddle.time', 0, 10, 0.5],
  ['tune.splitCount', 'rules', 'splitter.split.count', 1, 5, 1],
  ['tune.splitLife', 'rules', 'splitter.split.life', 2, 30, 1],
  ['tune.shieldArc', 'rules', 'shielder.shieldArc', 30, 240, 5],
  ['tune.shieldTurn', 'rules', 'shielder.turnRate', 0.3, 6, 0.1],
  ['tune.swarmCount', 'rules', 'swarm.count', 1, 15, 1],
  ['tune.swarmNibble', 'rules', 'swarm.nibbleCd', 0.2, 5, 0.1],
];

// (WO27) The clay look: shown in that look only. Timing and between are choice rows (min is { choices }), each choice
// labelled tune.clayChoice.<value>.
const clayGroup = [
  ['tune.clayTiming', 'looks', 'clay.timing', { choices: ['smooth', 'twos', 'mixed'] }],
  ['tune.clayBetween', 'looks', 'clay.between', { choices: ['glide', 'hold'] }],
  ['tune.clayPlayerRate', 'looks', 'clay.playerRate', 1, 4, 1],
  ['tune.clayBoil', 'looks', 'clay.boil', 0, 3, 0.1],
  ['tune.clayPrints', 'looks', 'clay.prints', 0, 3, 0.1],
  ['tune.clayDents', 'looks', 'clay.dentsLast', 0.5, 10, 0.5],
  ['tune.clayFlicker', 'looks', 'clay.flicker', { off: false, on: true }],
  // (WO28) The set, the studio light, the gummy springs, how much clay squashes and how fast it comes back, the smear.
  ['tune.claySet', 'looks', 'clay.set', { choices: ['old', 'clay'] }],
  ['tune.clayStudio', 'looks', 'clay.studioLight', { off: false, on: true }],
  ['tune.claySprings', 'looks', 'clay.springs', { off: false, on: true }],
  ['tune.claySquash', 'looks', 'clay.squash.amount', 0, 1, 0.05],
  ['tune.claySquashBack', 'looks', 'clay.squash.back', 2, 20, 1],
  ['tune.claySmear', 'looks', 'clay.smear.on', { off: false, on: true }],
];

// A tuning value by path ('round.time'), and setting it.
const getPath = (table, path) => path.split('.').reduce((o, k) => o[k], table);
function setPath(table, path, v) {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((o, k) => o[k], table)[last] = v;
}
// A label: an i18n id, or [id, vars] where a var given as [id] is itself translated.
function label(l) {
  if (typeof l === 'string') return t(l);
  const [id, vars] = l;
  return t(id, Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, Array.isArray(v) ? t(v[0]) : v])));
}

const CSS = `
#tune { position: absolute; top: 8px; right: 14px; bottom: 8px; overflow: auto; box-sizing: border-box; width: 280px;
  background: rgba(27,29,32,.96); border: 1px solid var(--line); border-radius: 6px; padding: 12px 14px;
  display: grid; gap: 8px; align-content: start; z-index: 3; }
#tune label { display: grid; gap: 2px; color: var(--dim); font-size: 12px; }
#tune label span { color: var(--ink); }
#tune input { width: 100%; accent-color: var(--loot); }
#tune select { width: 100%; background: var(--bg, #1b1d20); color: var(--ink); border: 1px solid var(--line); border-radius: 4px; font: inherit; padding: 2px 4px; }
#tune label.check { display: flex; align-items: center; gap: 8px; color: var(--ink); }
#tune label.check input { width: auto; margin: 0; }
#tune h2 { font-size: 12px; margin: 6px 0 0; color: var(--loot); font-weight: 600; text-transform: uppercase; letter-spacing: .06em; }
`;

// A checkbox row (WO10): checked sets the value to values.on, unchecked to values.off. Starts from the value
// at boot, so the #momentum hash shows as checked.
function checkRow(tables, name, table, key, values) {
  const l = document.createElement('label');
  l.className = 'check';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.dataset.table = table;
  input.dataset.key = key;
  input.dataset.on = values.on;
  input.dataset.off = values.off;
  input.checked = getPath(tables[table], key) === values.on;
  input.addEventListener('change', () => {
    setPath(tables[table], key, input.checked ? values.on : values.off);
    input.blur();
  });
  l.append(input, label(name));
  return l;
}

// (WO27) A choice row: a select over values.choices, each labelled tune.clayChoice.<value>.
function choiceRow(tables, name, table, key, values) {
  const l = document.createElement('label');
  const input = document.createElement('select');
  input.dataset.table = table;
  input.dataset.key = key;
  for (const v of values.choices) {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = t('tune.clayChoice.' + v);
    input.appendChild(o);
  }
  input.value = getPath(tables[table], key);
  input.addEventListener('change', () => {
    setPath(tables[table], key, input.value);
    input.blur();
  });
  l.append(label(name), input);
  return l;
}

// tables: { feel, rules, looks, sound, teams }. getStatsText(): the run stats as text, or null outside sandbox.
export function createTuningPanel(stage, toggle, tables, getStatsText) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const panel = document.createElement('div');
  panel.id = 'tune';
  panel.hidden = true;
  stage.appendChild(panel);

  // One group: a heading, then its rows (sliders, or checkboxes where min is { off, on }).
  function addGroup(parent, group, sliders) {
    const h = document.createElement('h2');
    h.textContent = t(group);
    parent.appendChild(h);
    for (const [name, table, key, min, max, step] of sliders) {
      if (min?.choices) {
        parent.appendChild(choiceRow(tables, name, table, key, min));
        continue;
      }
      if (typeof min === 'object') {
        parent.appendChild(checkRow(tables, name, table, key, min));
        continue;
      }
      const l = document.createElement('label');
      const out = document.createElement('span');
      const input = document.createElement('input');
      Object.assign(input, { type: 'range', min, max, step, value: getPath(tables[table], key) });
      // Which tuning value this slider sets (read by checks; key may be a dotted path).
      input.dataset.table = table;
      input.dataset.key = key;
      out.textContent = String(getPath(tables[table], key));
      input.addEventListener('input', () => {
        setPath(tables[table], key, parseFloat(input.value));
        out.textContent = input.value;
      });
      l.append(label(name) + ' ', out, input);
      parent.appendChild(l);
    }
  }

  // (WO15) The Giant group isn't shown while he is shelved.
  const groups = GROUPS.filter(([group]) => !(group === 'tune.giant' && tables.rules.giant.shelved));
  // (WO27) The Clay group: in the clay look only (with creature art).
  const clay = tables.looks.creatureArt && tables.looks.style === 'clay' ? [['tune.clay', clayGroup]] : [];
  for (const [group, sliders] of [...groups, loopGroup(tables.rules), ['tune.creatures', creaturesGroup], ...clay]) addGroup(panel, group, sliders);
  // (WO19) The Pitch group: shown in the pitch only, rebuilt for the team being played (its target and speed).
  const pitchBox = document.createElement('div');
  pitchBox.style.display = 'contents';
  panel.appendChild(pitchBox);
  function buildPitch(teamIndex) {
    pitchBox.innerHTML = '';
    if (teamIndex < 0) return;
    addGroup(pitchBox, 'tune.pitch', pitchGroup(teamIndex));
  }
  // (WO21) The Downward group: shown in Downward only.
  const downBox = document.createElement('div');
  downBox.style.display = 'contents';
  panel.appendChild(downBox);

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
    // The stats copy button only shows in sandbox mode (the run and endless show stats on the run-over screen).
    // (WO19) teamIndex: the team being played on the pitch (its index in tables.teams), or -1.
    setMode(mode, teamIndex = -1) {
      copyStats.hidden = mode !== 'sandbox';
      buildPitch(mode === 'pitch' ? teamIndex : -1);
      downBox.innerHTML = '';
      if (mode === 'down') addGroup(downBox, 'tune.down', downGroup);
      // (WO24) The arena's group, in the arena only (it shares the mode box with Downward's).
      if (mode === 'arena') addGroup(downBox, 'tune.arena', arenaGroup(tables.rules));
    },
  };
}

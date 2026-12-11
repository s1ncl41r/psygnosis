// The whole game state as plain data, stepped on a fixed timestep. Never imports from src/render/.
//
// One step: commands -> player intent -> defender intent -> physics step -> read bodies back ->
// landings and contact rules -> loot, bank, streak, heat -> stats.
// Hit-stop freezes whole steps: while W.hitStopSteps > 0 the frame loop calls freezeStep instead, and no
// input is taken, so a press made during a freeze reaches the first step after it.

import { makeRng } from '../rng.js';
import { createPhysics } from './physics.js';
import { exitSpots, makeCourt } from './court.js';
import { createPlayer, playerIntent, playerSettle, playerState } from './player.js';
import { settleBlocks, spawnBlock, updateLoot } from './loot.js';
import { updateBank, updateStreak } from './bank.js';
import { updateContacts, throwOffClinging } from './contacts.js';
import { DEFENDER_TYPES, removeDefender, settleDefenders, spawnDefender, updateDefenders, updateHeat } from './defenders/index.js';
import { addProp, clearProps, settleProps } from './props.js';
import { buy, heatBase, newRun, nextRound, reroll, startDefenders, updateBuzzer, updateRound } from './round.js';
import { STYLE_MOVES, updateStyle } from './style.js';
import { makeHoles, updateHoles } from './holes.js';
import { palContacts, settlePals, updatePals } from './pal.js';
import { forceAct, newGiant, updateGiant } from './giant.js';
import { PICKUP_KINDS, dropPickup, resetPickupClock, spawnPickup, updatePickups } from './pickups.js';
import { disarmed, riftOn } from './owned.js';

// 'run' is the loop (WO8); 'endless' is the old run rules, shelved (rules.modes).
export const MODES = ['sandbox', 'run', 'endless'];
// Modes with health, where a run can end.
export const hasHealth = (W) => W.mode !== 'sandbox';

export function newStats(mode) {
  return {
    mode,
    // The loop (WO8): rounds reached, currencies earned, style banks by move, blocks lost at the buzzer,
    // items bought (shop ids, in order).
    rounds: 1,
    lootEarned: 0,
    styleEarned: 0,
    styleBanks: Object.fromEntries(STYLE_MOVES.map((m) => [m, 0])),
    lostAtBuzzer: 0,
    bought: [],
    // (WO9) Rerolls bought at home, picks offered but not bought (shop ids, in order), and Pal's rescues.
    rerolls: 0,
    skipped: [],
    palSaves: 0,
    time: 0,
    banks: 0,
    blocksBanked: 0,
    dunks: 0,
    jumps: 0,
    tacklesLanded: 0,
    stomps: 0,
    bestStreak: 1,
    tallestStack: 0,
    stolen: 0,
    expired: 0,
    hits: 0,
    // (WO12) Air dashes, moves denied for lack of stamina, Leaper swats and the blocks they knocked loose.
    airDashes: 0,
    winded: 0,
    swatted: 0,
    swatBlocks: 0,
    // (WO14) The giant's acts, and his slams that hit the player.
    giantGifts: 0,
    giantMeddles: 0,
    giantSlams: 0,
    giantSlammed: 0,
    // (WO16) The target loop: the last round's target, the picks taken (item ids, 'heal' for the heal), heals
    // taken; pickups taken by kind; defenders bowled over.
    target: 0,
    picks: [],
    heals: 0,
    pickups: Object.fromEntries(PICKUP_KINDS.map((k) => [k, 0])),
    bowled: 0,
    // (WO17) Rift rules: target value from dunks and from walk-ins; bounces off heads while carrying.
    dunkValue: 0,
    walkValue: 0,
    bounces: 0,
    endedBy: null,
    // (WO10) planting: the momentum test's skid stop.
    // (WO15) windup: the WO13 dash wind-up, which had no counter (the stats showed NaN).
    stateTime: { still: 0, run: 0, air: 0, windup: 0, tackle: 0, slide: 0, slam: 0, hugged: 0, planting: 0 },
  };
}

// tuning: { feel, rules, looks }. options: { mode: 'sandbox' | 'run' | 'endless', scene: 'default' | 'empty' }.
// Call after initPhysics() has resolved.
export function createWorld({ feel, rules, looks }, seed, options = {}) {
  const mode = options.mode ?? 'sandbox';
  const scene = options.scene ?? 'default';
  const court = makeCourt(rules, looks);
  const rng = makeRng(seed);
  const W = {
    feel,
    rules,
    seed,
    dt: 1 / feel.simHz,
    tick: 0,
    paused: false,
    over: false,
    mode,
    // pickups (WO16): whether pickups appear on their own (not on a check's empty court, unless a check asks).
    options: { scene, respawn: scene !== 'empty', pickups: scene !== 'empty' },
    court,
    exits: exitSpots(court, rules),
    physics: createPhysics(feel, court),
    rngLoot: rng.fork('loot'),
    rngScatter: rng.fork('scatter'),
    rngDefenders: rng.fork('defenders'),
    rngProps: rng.fork('props'),
    // (WO9) The home's draft and the twists.
    rngShop: rng.fork('shop'),
    rngTwists: rng.fork('twists'),
    // (WO14) The giant's spots and gifts.
    rngGiant: rng.fork('giant'),
    // (WO16) Pickups: where and which.
    rngPickups: rng.fork('pickups'),
    // (WO14) The giant's mood and acts (src/sim/giant.js). On a check's empty court he doesn't act on his own.
    giant: { ...newGiant(), auto: scene !== 'empty' },
    nextId: 1,
    player: null,
    blocks: [],
    chain: [],
    defenders: [],
    // (WO9) Pal (bought at home): friendly, kept apart from the defenders (src/sim/pal.js).
    pals: [],
    // (WO9) The holes the player banks in (src/sim/holes.js); made below.
    holes: [],
    props: [],
    // (WO16) Pickups on the court, the seconds to the next, the sandbox button's place in the order, and the
    // effects running (kind -> seconds left). See src/sim/pickups.js.
    pickups: [],
    pickupT: 0,
    pickupSeq: 0,
    effects: {},
    respawn: [],
    score: 0,
    mult: 1,
    streakLeft: 0,
    banked: 0,
    hp: rules.health,
    maxHp: rules.health,
    // The loop's state (mode 'run' only; see src/sim/round.js), else null.
    run: mode === 'run' ? newRun(rules) : null,
    heatTimer: 0,
    spawnSeq: 0,
    // The bumper-herd twist's own count of new defenders (WO9).
    herdSeq: 0,
    hitStopSteps: 0,
    events: [],
    commands: [],
    stats: newStats(mode),
    // (WO17) Whether the player carried anything at the end of the last step (for the armed/disarmed events), and
    // the defence's stance and posts (src/sim/defenders/defence.js).
    wasCarrying: false,
    defence: { stance: 'zone', pending: null, t: 0, posts: new Map() },
  };
  W.emit = (e) => W.events.push({ ...e, tick: W.tick });
  W.endRun = (why, carried) => {
    W.over = true;
    W.stats.endedBy = { why, carried };
    W.emit({ type: 'runOver', why, carried });
  };
  W.onJump = () => {
    W.stats.jumps++;
    for (const q of W.defenders) if (q.latched) q.tm -= rules.hugger.jumpShortens;
  };
  // (WO17) Disarmed by Rift rules (carrying), a tackle is only a dodge: nothing clinging is thrown off.
  W.onTackleStart = () => {
    if (!disarmed(W)) throwOffClinging(W);
  };
  // (WO16) The pick and the next round put the player back at the start (src/sim/round.js).
  W.resetPlayer = resetPlayer;
  W.holes = makeHoles(W);
  resetPickupClock(W);
  if (W.run?.target) W.stats.target = W.run.target;

  W.player = createPlayer(W, looks.playerRadius, rules.playerStart[0], rules.playerStart[1]);
  if (scene !== 'empty') {
    for (let i = 0; i < rules.lootCount; i++) spawnBlock(W);
    if (mode === 'sandbox') {
      for (const t of DEFENDER_TYPES) spawnDefender(W, t);
      for (const [kind, x, y] of rules.sandboxProps[court.shape]) addProp(W, kind, [x, y]);
    } else {
      const n = mode === 'run' ? startDefenders(rules, 1) : rules.baseDefenders;
      for (let i = 0; i < n; i++) spawnDefender(W);
    }
  }
  return W;
}

// Back to the start, standing still, every move ready (a new round).
function resetPlayer(W) {
  const p = W.player;
  const [x, y] = W.rules.playerStart;
  W.physics.setPos(p.body, x, y, p.radius);
  W.physics.setVel(p.body, 0, 0, 0);
  Object.assign(p, {
    x, y, z: 0, prevX: x, prevY: y, prevZ: 0, vx: 0, vy: 0, vz: 0, facing: -Math.PI / 2,
    phase: 'none', phaseLeft: 0, slamming: false, jumping: false, jumpBuffered: 0, sinceGrounded: 0,
    tackleCooldown: 0, slamCooldown: 0, safe: 0, hitThisTackle: [], airJumps: 0, sinceStomp: Infinity,
    planting: false,
    // (WO12) Stamina is full at the start of each round.
    stamina: W.feel.stamina.max, staminaWait: 0, airDashes: W.feel.airDash.perJump, airDashLeft: 0,
    swatted: false, leaperSafe: 0,
  });
}

// Every body stays where it is this step (hit-stop, the buzzer, the home): no in-between drawing.
function holdStill(W) {
  const p = W.player;
  p.prevX = p.x; p.prevY = p.y; p.prevZ = p.z;
  for (const list of [W.blocks, W.defenders, W.pals, W.props]) {
    for (const t of list) { t.prevX = t.x; t.prevY = t.y; t.prevZ = t.z; }
  }
}

export function freeWorld(W) {
  W.physics.free();
}

// Commands from the sandbox controls (and checks), applied at the start of the next step, in order.
function runCommands(W) {
  for (const c of W.commands) {
    if (c.type === 'addDefender') spawnDefender(W, c.kind, c.at);
    else if (c.type === 'clearDefenders') for (const d of W.defenders.slice()) removeDefender(W, d);
    else if (c.type === 'addBlocks') for (let i = 0; i < (c.n ?? 1); i++) spawnBlock(W, c.at);
    else if (c.type === 'addProp') {
      if (!addProp(W, c.kind, c.at)) W.emit({ type: 'denied', action: 'prop' });
    } else if (c.type === 'clearProps') clearProps(W);
    else if (c.type === 'throwBlock') {
      // Checks only: set a block on the court moving at v = [x, y, z].
      const b = W.blocks.find((q) => q.id === c.id);
      if (b && b.body !== null) W.physics.setVel(b.body, c.v[0], c.v[1], c.v[2]);
    }
    // (WO16) The sandbox's "Drop a pickup" (the next kind in order); checks: a pickup of a kind, at a spot.
    else if (c.type === 'dropPickup') dropPickup(W);
    else if (c.type === 'addPickup') spawnPickup(W, c.kind, c.at);
    else if (c.type === 'buy') buy(W, c.item);
    else if (c.type === 'reroll') reroll(W);
    else if (c.type === 'nextRound') nextRound(W, resetPlayer);
    else if (c.type === 'set') {
      // Checks only: set health, max health, the run's wallet or its time left; (WO9) this visit's offer, the
      // round number, the twists in force or the one coming next.
      if (c.hp !== undefined) W.hp = c.hp;
      if (c.maxHp !== undefined) W.maxHp = c.maxHp;
      // (WO16) Whether pickups appear on their own, and the seconds to the next.
      if (c.pickups !== undefined) W.options.pickups = c.pickups;
      if (c.pickupT !== undefined) W.pickupT = c.pickupT;
      if (W.run) {
        // (WO16) The target loop: this round's target, and what's banked toward it.
        if (c.target !== undefined) W.run.target = c.target;
        if (c.banked !== undefined) W.run.banked = c.banked;
        if (c.loot !== undefined) W.run.wallet.loot = c.loot;
        if (c.style !== undefined) W.run.wallet.style = c.style;
        if (c.timeLeft !== undefined) W.run.timeLeft = c.timeLeft;
        if (c.offer !== undefined) {
          W.run.offer = c.offer.slice();
          W.run.taken = [];
        }
        if (c.round !== undefined) W.run.round = W.stats.rounds = c.round;
        if (c.twists !== undefined) W.run.twists = c.twists.slice();
        if (c.nextTwist !== undefined) W.run.nextTwist = c.nextTwist;
      }
    } else if (c.type === 'giantAct') {
      // (WO14) The sandbox's giant buttons: force an act now (still with its scheme and tell).
      forceAct(W, c.kind);
    } else if (c.type === 'giantToggle') {
      // (WO14) Giant on/off: rules.giant.enabled, as the tuning panel's checkbox.
      W.rules.giant.enabled = !W.rules.giant.enabled;
      W.emit({ type: 'giantToggle', on: W.rules.giant.enabled });
    } else if (c.type === 'setGiant') {
      // Checks only: set his temper, boredom clock or cooldown, and whether he acts on his own.
      const g = W.giant;
      if (c.temper !== undefined) g.temper = c.temper;
      if (c.dull !== undefined) {
        g.dull = c.dull;
        g.bored = g.dull >= W.rules.giant.dullAfter;
      }
      if (c.cooldown !== undefined) g.cooldown = c.cooldown;
      if (c.auto !== undefined) g.auto = c.auto;
    } else if (c.type === 'teleport') {
      const p = W.player;
      W.physics.setPos(p.body, c.x, c.y, (c.z ?? 0) + p.radius);
      W.physics.setVel(p.body, 0, 0, 0);
      p.x = p.prevX = c.x;
      p.y = p.prevY = c.y;
      p.vx = p.vy = p.vz = 0;
    }
  }
  W.commands.length = 0;
}

export function isFrozen(W) {
  return W.hitStopSteps > 0 && !W.paused && !W.over;
}

// One frozen step of hit-stop: time stands still, nothing moves, no input is used.
export function freezeStep(W) {
  W.hitStopSteps--;
  holdStill(W);
  W.tick++;
}

// actions: what src/input.js handed this step.
export function stepWorld(W, actions) {
  if (W.paused || W.over) return;
  // (WO14) The giant hears every event of the step, from here on.
  const mark = W.events.length;
  runCommands(W);
  // The timed loop between rounds: the buzzer pops the stack, then the home is open. Nothing on the court moves.
  // (WO16) The target loop's clear and pick step the court as normal (the player moves; the court is empty).
  if (W.run && (W.run.phase === 'buzzer' || W.run.phase === 'home')) {
    holdStill(W);
    if (W.run.phase === 'buzzer') updateBuzzer(W);
    updateGiant(W, W.events.slice(mark), false);
    W.tick++;
    return;
  }
  const { rules } = W;
  const carry = W.chain.length;
  const clinging = W.defenders.reduce((n, d) => n + (d.latched ? 1 : 0), 0);
  const speedFactor = Math.max(rules.minSpeedFactor, 1 - carry * rules.weightPerBlock) * rules.hugger.slowEach ** clinging;
  const jumpFactor = Math.max(rules.minJumpFactor, 1 - carry * rules.jumpLossPerBlock);

  if (W.run) updateHoles(W);
  playerIntent(W, actions, speedFactor, jumpFactor);
  updateDefenders(W);
  updatePals(W);
  W.physics.step();
  settleBlocks(W);
  settleDefenders(W);
  settlePals(W);
  settleProps(W);
  playerSettle(W);
  putBackPlayer(W);
  updateContacts(W, actions);
  if (W.over) {
    updateGiant(W, W.events.slice(mark), false);
    return;
  }
  palContacts(W);
  updateLoot(W);
  updateBank(W);
  updateStreak(W);
  // Only while a round is being played: not in the target loop's clear or pick (WO16).
  const playing = !W.run || W.run.phase === 'play';
  // (WO16) Pickups: new ones appear in the run's play and the sandbox (not endless, not the empty court).
  updatePickups(W, playing && W.mode !== 'endless' && W.options.pickups);
  // Heat brings defenders in, except on a check's empty court (which gets only what it asks for).
  if (hasHealth(W) && W.options.respawn && playing) updateHeat(W, heatBase(W));

  const s = W.stats;
  s.time += W.dt;
  s.stateTime[playerState(W.player, clinging)] += W.dt;
  if (W.run) {
    updateStyle(W);
    updateRound(W);
  }
  // (WO17) Rift rules: the first sphere picked up disarms the player; a bank, or losing the last one, arms them.
  const carrying = W.chain.length > 0;
  if (riftOn(W) && carrying !== W.wasCarrying) W.emit({ type: carrying ? 'disarmed' : 'armed', x: W.player.x, y: W.player.y });
  W.wasCarrying = carrying;
  // (WO14) Last: the giant, with everything that happened this step.
  updateGiant(W, W.events.slice(mark), true);
  W.tick++;
}

function putBackPlayer(W) {
  const p = W.player;
  if (p.z > W.rules.outOfBoundsDepth) return;
  const [x, y] = W.rules.playerStart;
  W.physics.setPos(p.body, x, y, W.rules.resetHeight);
  W.physics.setVel(p.body, 0, 0, 0);
  p.x = x; p.y = y; p.z = W.rules.resetHeight - p.radius;
}

// Take every event added since the last drain.
export function drainEvents(W) {
  const out = W.events;
  W.events = [];
  return out;
}

// A plain copy of the state for checks and debug tools; changing it changes nothing.
export function snapshot(W) {
  const p = W.player;
  const pos = (t) => ({ id: t.id, x: t.x, y: t.y, z: t.z });
  return {
    tick: W.tick,
    paused: W.paused,
    over: W.over,
    mode: W.mode,
    frozen: W.hitStopSteps,
    court: { ...W.court },
    score: W.score,
    mult: W.mult,
    streakLeft: W.streakLeft,
    banked: W.banked,
    hp: W.hp,
    maxHp: W.maxHp,
    run: W.run ? JSON.parse(JSON.stringify(W.run)) : null,
    chain: W.chain.slice(),
    player: {
      x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz,
      prevZ: p.prevZ, facing: p.facing, radius: p.radius, grounded: p.grounded,
      phase: p.phase, slamming: p.slamming, tackleCooldown: p.tackleCooldown, slamCooldown: p.slamCooldown,
      safe: p.safe, airJumps: p.airJumps, planting: p.planting,
      // (WO12)
      stamina: p.stamina, airDashes: p.airDashes, airDashLeft: p.airDashLeft, swatted: p.swatted, leaperSafe: p.leaperSafe,
    },
    defenders: W.defenders.map((d) => ({
      ...pos(d), type: d.type, st: d.st, dizzy: d.dizzy, latched: d.latched, loot: d.loot, loot2: d.loot2, leaving: d.leaving,
      q: d.q.slice(), windup: d.windup,
    })),
    pals: W.pals.map((q) => ({ ...pos(q), st: q.st, target: q.target, dizzy: q.dizzy, cd: q.cd })),
    holes: W.holes.map((h) => ({ ...h })),
    // (WO17) Rift rules: whether the player is disarmed (carrying), and the defence's stance and posts.
    disarmed: disarmed(W),
    defence: { stance: W.defence.stance, posts: [...W.defence.posts].map(([id, q]) => ({ id, x: q.x, y: q.y })) },
    // (WO16) Pickups on the court and the effects running.
    pickups: W.pickups.map((q) => ({ ...q })),
    effects: { ...W.effects },
    blocks: W.blocks.map((b) => ({ ...pos(b), state: b.state, holder: b.holder, decoy: b.decoy, q: b.q.slice() })),
    props: W.props.map((q) => ({ ...pos(q), kind: q.kind, build: !!q.build, q: q.q.slice() })),
    // (WO14) The giant's mood and the act in progress.
    giant: JSON.parse(JSON.stringify(W.giant)),
    stats: JSON.parse(JSON.stringify(W.stats)),
  };
}

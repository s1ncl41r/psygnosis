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
import {
  endMatch, matchFrozenStep, matchOnTouch, matchOut, matchRestart, newMatch, placeTeam, scatterLoot, startMatch, updateMatch,
} from './match.js';
import { hurt, scatter } from './actions.js';
import { downSnapshot, initDown, updateDown } from './down.js';
import { newArena, updateArena } from './arena.js';
import { updateBlobs } from './defenders/spitter.js';
import { aimEnd, shotApex, shotHole } from './shoot.js';

// (WO25) The aim's hole and landing point, for the renderer's arc.
function aimSnapshot(W, p) {
  const h = W.holes[p.aim.hole] ?? shotHole(W, p);
  const e = aimEnd(W, p, h, p.aim.dist);
  // (WO26) The apex of the real throw at this distance.
  return { hx: h.x, hy: h.y, ex: e.ex, ey: e.ey, apex: shotApex(W.feel.shoot, p.aim.dist) };
}

// 'run' is the loop (WO8); 'endless' is the old run rules, shelved (rules.modes); (WO19) 'pitch' is a match on
// the pitch against a team of the ladder; (WO21) 'down' is Downward, the floors you dunk through; (WO24) 'arena' is
// the arena (endless), where more creatures, and stranger ones, join the longer you last.
export const MODES = ['sandbox', 'run', 'pitch', 'arena', 'down', 'endless'];

// (WO19) The player's start: the pitch's start (facing +x, toward the goal), else rules.playerStart (facing away
// from the camera).
function startOf(W) {
  if (W.mode === 'pitch') return { x: W.rules.pitch.start[0], y: W.rules.pitch.start[1], facing: 0 };
  return { x: W.rules.playerStart[0], y: W.rules.playerStart[1], facing: -Math.PI / 2 };
}

// (WO19) Nothing pressed: what the player gets between trips on the pitch.
const STILL = Object.freeze({ move: [0, 0], jump: false, jumpPressed: false, tacklePressed: false, slamPressed: false, slam: false });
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
    // (WO19) The pitch: the team, trips made, the best trip's value, the match's score and target, the medal won
    // (or null), and how the match ended ('clock' or 'health').
    team: null,
    trips: 0,
    bestTrip: 0,
    matchScore: 0,
    matchTarget: 0,
    medal: null,
    matchEnd: null,
    endedBy: null,
    // (WO20) Three touches: attempts made, outs, touches taken by defender type; the winning score's load, whether
    // it was a dunk, its attempt's time and touches.
    attempts: 1,
    outs: 0,
    touchedBy: {},
    winLoad: 0,
    winDunk: false,
    winTime: 0,
    winTouches: 0,
    // (WO21) The charged jump: launches. Downward: the floor reached, creatures knocked off the edge, bombs and
    // breakthroughs, the biggest slam power, and falls off the edge.
    chargeJumps: 0,
    floor: 0,
    knockouts: 0,
    bombs: 0,
    breakthroughs: 0,
    bestPower: 0,
    fellOff: 0,
    // (WO21) The best floor ever reached (the saved best, set by main.js when the run ends; the sim never reads storage).
    bestFloor: 0,
    // (WO24) The arena: the best single bank's points; spheres knocked loose (bumps, nibbles, shoves); mites and
    // splitlings popped; shield blocks; splitters split; spitter direct hits.
    bestBank: 0,
    knocked: 0,
    popped: 0,
    blocked: 0,
    splits: 0,
    spitHits: 0,
    // (WO25) Shoot: shots in, long shots among them, misses, B presses with nothing carried.
    shots: 0,
    longShots: 0,
    misses: 0,
    emptyPresses: 0,
    // (WO10) planting: the momentum test's skid stop.
    // (WO15) windup: the WO13 dash wind-up, which had no counter (the stats showed NaN).
    // (WO21) charging: holding a charged jump. (WO25) aiming and shooting (the shot's flight).
    stateTime: { still: 0, run: 0, air: 0, windup: 0, tackle: 0, slide: 0, slam: 0, hugged: 0, planting: 0, charging: 0, aiming: 0, shooting: 0 },
  };
}

// tuning: { feel, rules, looks }. options: { mode: 'sandbox' | 'run' | 'pitch' | 'endless', scene: 'default' |
// 'empty', team: (WO19, the pitch) a team from src/tuning/teams.js }.
// Call after initPhysics() has resolved.
export function createWorld({ feel, rules, looks }, seed, options = {}) {
  const mode = options.mode ?? 'sandbox';
  const scene = options.scene ?? 'default';
  const court = makeCourt(rules, looks, mode);
  const team = mode === 'pitch' ? options.team : null;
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
    // (WO21) Downward: where each floor's eye is.
    rngDown: rng.fork('down'),
    // (WO21) Downward's floors (src/sim/down.js), else null.
    down: null,
    // (WO21) Downward decides what a slam carrying spheres does; null elsewhere.
    onSlamLand: null,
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
    // (WO19) The pitch: the team (its tuning, live) and the match (src/sim/match.js), else null.
    team,
    match: team ? newMatch(rules, team) : null,
    // (WO24) The arena's clock and the creatures met (src/sim/arena.js), else null.
    arena: mode === 'arena' ? newArena() : null,
    // (WO24) A spitter's blobs in the air and the puddles they leave (src/sim/defenders/spitter.js); the next swarm id.
    blobs: [],
    puddles: [],
    nextSwarm: 1,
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
  // (WO20) Three touches: health is the touches an attempt can take.
  if (W.match?.sudden) W.hp = W.maxHp = rules.sudden.hits;
  // by: (WO20) what did it (a defender), if anything.
  W.endRun = (why, carried, by) => {
    // (WO25) kind: the creature that did it, for the arena's touches.
    W.stats.endedBy = { why, carried, kind: by?.type ?? null };
    // (WO20) On the pitch's three touches the last touch is out: a retry, not the end.
    if (W.match?.sudden) {
      matchOut(W, by, carried);
      return;
    }
    // (WO19) On the pitch, health running out ends the match.
    if (W.match) {
      endMatch(W, 'health');
      return;
    }
    W.over = true;
    W.emit({ type: 'runOver', why, carried });
  };
  // (WO20) A touch taken (counted on the pitch's three touches).
  W.onTouch = (d) => matchOnTouch(W, d);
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

  const start = startOf(W);
  W.player = createPlayer(W, looks.playerRadius, start.x, start.y);
  W.player.facing = start.facing;
  if (team) W.stats.team = team.id;
  if (mode === 'down') {
    // (WO21) Downward: floor 1 (its spheres and creatures, unless on a check's empty court) and floor 2 below.
    initDown(W, scene !== 'empty');
  } else if (scene !== 'empty' && team) {
    // (WO19) The pitch: the team takes its formation, and the first trip's spheres.
    placeTeam(W);
    scatterLoot(W);
  } else if (scene !== 'empty' && mode !== 'pitch') {
    // (WO24) The arena has more spheres; its creatures arrive as it runs (src/sim/arena.js).
    const loot = mode === 'arena' ? rules.arena.lootCount : rules.lootCount;
    for (let i = 0; i < loot; i++) spawnBlock(W);
    if (mode === 'sandbox') {
      for (const t of DEFENDER_TYPES) spawnDefender(W, t);
      for (const [kind, x, y] of rules.sandboxProps[court.shape]) addProp(W, kind, [x, y]);
    } else if (mode !== 'arena') {
      const n = mode === 'run' ? startDefenders(rules, 1) : rules.baseDefenders;
      for (let i = 0; i < n; i++) spawnDefender(W);
    }
  }
  return W;
}

// Back to the start, standing still, every move ready (a new round; WO19: a new trip on the pitch).
function resetPlayer(W) {
  const p = W.player;
  const { x, y, facing } = startOf(W);
  W.physics.setPos(p.body, x, y, p.radius);
  W.physics.setVel(p.body, 0, 0, 0);
  Object.assign(p, {
    x, y, z: 0, prevX: x, prevY: y, prevZ: 0, vx: 0, vy: 0, vz: 0, facing,
    phase: 'none', phaseLeft: 0, slamming: false, jumping: false, jumpBuffered: 0, sinceGrounded: 0,
    tackleCooldown: 0, slamCooldown: 0, safe: 0, hitThisTackle: [], airJumps: 0, sinceStomp: Infinity,
    planting: false,
    // (WO12) Stamina is full at the start of each round.
    stamina: W.feel.stamina.max, staminaWait: 0, airDashes: W.feel.airDash.perJump, airDashLeft: 0,
    swatted: false, leaperSafe: 0,
    // (WO25)
    aim: null, shot: null,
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
    // (WO19) The team card's confirm: the match starts.
    else if (c.type === 'matchStart') startMatch(W);
    // (WO19) Checks only: everything carried scatters, as a hit would, without the hit.
    else if (c.type === 'scatterAll') scatter(W, W.chain.length);
    else if (c.type === 'set') {
      // (WO19) Checks only: the match's clock and score.
      if (W.match) {
        if (c.timeLeft !== undefined) W.match.timeLeft = c.timeLeft;
        if (c.matchScore !== undefined) W.match.score = c.matchScore;
      }
      // Checks only: set health, max health, the run's wallet or its time left; (WO9) this visit's offer, the
      // round number, the twists in force or the one coming next.
      if (c.hp !== undefined) W.hp = c.hp;
      if (c.maxHp !== undefined) W.maxHp = c.maxHp;
      // (WO21) The player's stamina.
      if (c.stamina !== undefined) W.player.stamina = c.stamina;
      // (WO16) Whether pickups appear on their own, and the seconds to the next.
      if (c.pickups !== undefined) W.options.pickups = c.pickups;
      if (c.pickupT !== undefined) W.pickupT = c.pickupT;
      // (WO24) The arena's clock.
      if (c.arenaT !== undefined && W.arena) W.arena.t = c.arenaT;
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
    } else if (c.type === 'hurt') {
      // (WO21) Checks only: a hit from just beside the player, as a bumper's charge would land.
      const p = W.player;
      hurt(W, { id: 0, x: p.x + 1, y: p.y, type: null });
    } else if (c.type === 'teleport') {
      const p = W.player;
      W.physics.setPos(p.body, c.x, c.y, (c.z ?? 0) + p.radius);
      W.physics.setVel(p.body, 0, 0, 0);
      p.x = p.prevX = c.x;
      p.y = p.prevY = c.y;
      p.vx = p.vy = p.vz = 0;
      p.shot = null;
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
  matchFrozenStep(W);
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
  // (WO19) The pitch: the team card is up; the world is set but stands still.
  if (W.match?.phase === 'intro') {
    holdStill(W);
    W.tick++;
    return;
  }
  // (WO20) The restart action: a new attempt at the end of this step (the pitch's three touches), where the out's
  // retry happens too, so the fresh court is seen exactly as placed.
  const restart = !!actions.restartPressed;
  // (WO19) Between trips the court settles (bodies still fly) but nobody acts: no input, no defender moves, no
  // contacts, pickups or banks; the reset then puts everything back. (WO20) Likewise after an out.
  const between = W.match?.phase === 'reset' || W.match?.phase === 'out';
  if (between) actions = STILL;
  const { rules } = W;
  const carry = W.chain.length;
  const clinging = W.defenders.reduce((n, d) => n + (d.latched ? 1 : 0), 0);
  // (WO24) A spitter's puddle slows the player (on top of the weight).
  const puddle = W.player.inPuddle ? rules.spitter.puddle.slow : 1;
  const speedFactor = Math.max(rules.minSpeedFactor, 1 - carry * rules.weightPerBlock) * rules.hugger.slowEach ** clinging * puddle;
  const jumpFactor = Math.max(rules.minJumpFactor, 1 - carry * rules.jumpLossPerBlock);

  if (W.run) updateHoles(W);
  playerIntent(W, actions, speedFactor, jumpFactor);
  if (!between) updateDefenders(W);
  updatePals(W);
  W.physics.step();
  settleBlocks(W);
  settleDefenders(W);
  settlePals(W);
  settleProps(W);
  playerSettle(W);
  putBackPlayer(W);
  if (!between) updateContacts(W, actions);
  // (WO24) Spitter blobs land (a direct hit hurts) and puddles shrink away.
  if (!between && !W.over) updateBlobs(W);
  // (WO21) Downward: knockouts, you off the edge, arriving on the next floor.
  if (W.down && !W.over) updateDown(W);
  if (W.over) {
    updateGiant(W, W.events.slice(mark), false);
    return;
  }
  palContacts(W);
  if (!between) {
    updateLoot(W);
    updateBank(W);
  }
  updateStreak(W);
  // Only while a round is being played: not in the target loop's clear or pick (WO16); (WO19) not between trips.
  const playing = (!W.run || W.run.phase === 'play') && !between;
  // (WO16) Pickups: new ones appear in the run's play and the sandbox (not endless, not the empty court).
  // (WO19) And in the pitch's play.
  updatePickups(W, playing && W.mode !== 'endless' && W.options.pickups);
  // Heat brings defenders in, except on a check's empty court (which gets only what it asks for). (WO19) Not on
  // the pitch: the team's roster is fixed.
  // (WO21) Nor in Downward: each floor has its own creatures.
  // (WO24) The arena brings its own: the roster joining over time, the base count rising, heat on top.
  // The arena's clock runs on a check's empty court too; only its arrivals wait on respawn.
  if (W.arena && playing) updateArena(W, W.options.respawn);
  else if (hasHealth(W) && W.options.respawn && playing && !W.match && !W.down) updateHeat(W, heatBase(W));

  const s = W.stats;
  s.time += W.dt;
  s.stateTime[playerState(W.player, clinging)] += W.dt;
  // (WO24) Style is classed in the arena too (it sets a bank's points there).
  if (W.run || W.arena) updateStyle(W);
  if (W.run) updateRound(W);
  // (WO19) The match: its clock, and the reset between trips.
  if (W.match) {
    updateMatch(W);
    if (restart) matchRestart(W);
    if (W.over) {
      updateGiant(W, W.events.slice(mark), false);
      W.tick++;
      return;
    }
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
  // (WO21) Downward decides for itself (falling through the floor is the point; off the edge costs health).
  if (W.down) return;
  if (p.z > W.rules.outOfBoundsDepth) return;
  const { x, y } = startOf(W);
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
    // (WO19) The pitch's match, with the team's target and speed now; (WO20) and its silver and gold loads.
    match: W.match
      ? { ...JSON.parse(JSON.stringify(W.match)), target: W.team.target, speed: W.team.speed, silver: W.team.silver, gold: W.team.gold }
      : null,
    chain: W.chain.slice(),
    player: {
      x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz,
      prevZ: p.prevZ, facing: p.facing, radius: p.radius, grounded: p.grounded,
      phase: p.phase, slamming: p.slamming, tackleCooldown: p.tackleCooldown, slamCooldown: p.slamCooldown,
      safe: p.safe, airJumps: p.airJumps, planting: p.planting,
      // (WO12)
      stamina: p.stamina, airDashes: p.airDashes, airDashLeft: p.airDashLeft, swatted: p.swatted, leaperSafe: p.leaperSafe,
      // (WO21)
      charging: p.charging, charge: p.charge, peak: p.peak,
      // (WO24)
      inPuddle: !!p.inPuddle,
      // (WO25) The aim (and where it lands) and the shot in flight.
      aim: p.aim ? { ...p.aim, ...aimSnapshot(W, p) } : null,
      shot: p.shot ? { ...p.shot } : null,
    },
    // (WO21) Downward: the floor, both floors' eyes, strengths and tiles left; else null.
    down: W.down ? downSnapshot(W) : null,
    defenders: W.defenders.map((d) => ({
      ...pos(d), type: d.type, st: d.st, dizzy: d.dizzy, latched: d.latched, loot: d.loot, loot2: d.loot2, leaving: d.leaving,
      q: d.q.slice(), windup: d.windup,
      // (WO19) The pitch: its home (a line defender), whether it defends the goal or its line is beaten, and its
      // post now (or null).
      home: d.home ? { ...d.home } : null, line: d.line ?? -1, goal: !!d.goal, beaten: !!d.beaten,
      post: W.defence.posts.has(d.id) ? { ...W.defence.posts.get(d.id) } : null,
      // (WO24) Facing (a shielder's shield), a mite's swarm, a splitter's split clock, a splitling's life, popped.
      yaw: d.yaw, swarm: d.swarm, splitT: d.splitT, life: d.life, popped: d.popped, touchCd: d.touchCd,
    })),
    // (WO24) The arena's clock and the creatures met; a spitter's blobs in the air and its puddles.
    arena: W.arena ? { t: W.arena.t, met: W.arena.met.slice() } : null,
    blobs: W.blobs.map((b) => ({ ...b })),
    puddles: W.puddles.map((q) => ({ ...q })),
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

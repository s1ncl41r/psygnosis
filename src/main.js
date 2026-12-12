// Boots the game: input, sim, renderer, sound, UI, and the fixed-timestep loop that ties them together.
// Modes: #artboard (or ?artboard) shows the art board; #dev adds the Dev screen and opens tuning;
// #momentum turns on the momentum movement test; #giant brings back the shelved giant with his lower camera;
// #timed plays the shelved timed loop (WO8-WO9) instead of WO16's target rounds;
// #classic plays without WO17's Rift rules (the WO16 game); #grip uses grip movement instead of momentum;
// #pitch starts on the pitch (WO19: a one-way attack against a ladder of teams);
// #trips plays the pitch as WO19's trips-and-clock match instead of WO20's three touches and one score;
// (WO24) #arena starts in the arena (endless); (WO29) #clay draws the shelved clay look (WO27-28)
// instead of gummy, and #gummy (the WO27 word) still means gummy;
// (WO21) #sandbox, #run and #down start in that mode (#down: Downward, the floors you dunk through); #menu opens the
// front end, which a page with no hash (and no ?check or ?mode) also opens; the front end writes these words;
// hash words combine with '+' (#dev+momentum, #dev+giant, #dev+timed, #classic+grip, #dev+pitch, #pitch+trips);
// docs/modes.md lists every mode, variant and word;
// ?mode=run starts in the run (the loop, WO8); ?mode=pitch on the pitch; ?mode=endless in the shelved old run rules;
// ?check installs the check hook (?scene=empty for an empty court).
import { feel } from './tuning/feel.js';
import { looks } from './tuning/looks.js';
import { rules } from './tuning/rules.js';
import { sound } from './tuning/sound.js';
import { creatures } from './tuning/creatures.js';
import { giant } from './tuning/giant.js';
import { teams } from './tuning/teams.js';
import { createInput } from './input.js';
import { loadSave } from './save.js';
import { t } from './i18n/index.js';
import { initPhysics } from './sim/physics.js';
import { MODES, createWorld, freeWorld, stepWorld, freezeStep, isFrozen, drainEvents, snapshot } from './sim/world.js';
import { createClock } from './sim/clock.js';
import { slamPower } from './sim/down.js';
import { createView } from './render/view.js';
import { createArtboard } from './render/artboard.js';
import { createAudio } from './audio/index.js';
import { createHud } from './ui/hud.js';
import { createSandboxBar } from './ui/sandboxBar.js';
import { createTuningPanel } from './ui/tuningPanel.js';
import { createRunOver } from './ui/runOver.js';
import { createHome } from './ui/home.js';
import { statsText } from './ui/stats.js';
import { createLadder } from './ui/ladder.js';
import { createPitchScreens } from './ui/pitchScreens.js';
import { createFrontEnd, createPauseMenu } from './ui/frontEnd.js';
import { loadArena, loadDown, writeArena, writeDown } from './save.js';
import { createDevScreen } from './devScreen.js';
import { installCheckHook } from './checkHook.js';

const params = new URLSearchParams(globalThis.location.search);
// The hash holds words joined by '+', e.g. #dev+momentum (WO10).
const hashWords = new Set(globalThis.location.hash.slice(1).split('+').filter(Boolean));
// #momentum: the momentum movement (WO10) from boot. (It is the default now, so this changes nothing unless
// feel.moveModel is set back to 'grip'.)
if (hashWords.has('momentum')) feel.moveModel = 'momentum';
// #timed: the shelved timed loop (WO8-WO9: timer, buzzer, home panel, shop) in place of WO16's target rounds.
if (hashWords.has('timed')) rules.loop = 'timed';
// #classic: the WO16 game, without the Rift rules test (WO17).
if (hashWords.has('classic')) rules.rift.on = false;
// #grip: the grip movement (WO1-WO9) in place of momentum.
if (hashWords.has('grip')) feel.moveModel = 'grip';
// #trips: the pitch's WO19 match (trips, a clock, five health) in place of WO20's three touches and one score.
if (hashWords.has('trips')) rules.sudden.on = false;
// #giant: the shelved giant (WO14, shelved in WO15) back for a look, with the lower camera that shows him.
if (hashWords.has('giant')) {
  rules.giant.shelved = false;
  looks.camTiltDeg = looks.camGiant.tiltDeg;
  looks.camDistance = looks.camGiant.distance;
}
// (WO29) #clay: the shelved clay look (WO27-28) in place of gummy, the default. #gummy (WO27's word for gummy) is kept
// so old links still work; it means the default, and wins if both are given.
if (hashWords.has('clay')) looks.style = 'clay';
if (hashWords.has('gummy')) looks.style = 'gummy';
const $ = (id) => document.getElementById(id);
const canvas = $('game');
const stage = $('stage');
// (WO19) teams: the pitch's ladder, so the panel's target and speed sliders and "Copy settings" reach them.
const tables = { feel, rules, looks, sound, teams, creatures }; // creatures (WO33): for the panel's skinAll switch

// A hash change switches mode, which means a fresh boot.
globalThis.addEventListener('hashchange', () => globalThis.location.reload());

$('name').textContent = t('title');
$('hint').textContent = t('hint.controls');
$('paused').textContent = t('pause.title');

function bootArtboard() {
  for (const id of ['modeBtn', 'tuneBtn', 'sandbox']) $(id).hidden = true;
  const board = createArtboard(canvas, looks, rules, $('words'), creatures, feel, giant);
  const loop = () => {
    board.draw();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// Pad rumble for sim events. Strengths and lengths from feel.rumble, all scaled by feel.rumbleScale.
function rumbleFor(input, e) {
  const r = feel.rumble;
  // (WO19) A match won rumbles; a match lost doesn't. (WO20) Out uses its own.
  // (WO25) A shoot press with nothing carried has its own light tick.
  const type = e.type === 'matchOver' ? (e.beaten ? 'matchWon' : null)
    : e.type === 'denied' && e.action === 'shoot' && e.why === 'empty' ? 'shootEmpty' : e.type;
  const spec = r[type];
  if (!spec || typeof spec !== 'object') return;
  // (WO17) A Rift dunk grows with its load (e.grow): stronger (the pad caps at full) and longer, up to r.maxMs.
  const grow = e.grow ?? 1;
  const amount = (e.type === 'land' ? Math.min(1, e.speed / r.landFullSpeed) : 1) * grow;
  const k = feel.rumbleScale * amount;
  // (WO26) A shot's release: the strong motor grows with the hold.
  const strong = spec.strong + (spec.strongPerF ?? 0) * (e.f ?? 0);
  input.rumble(strong * k, spec.weak * k, Math.min(r.maxMs, spec.ms * grow));
}

async function bootGame() {
  await initPhysics();
  const seed = Number(params.get('seed') ?? 1) >>> 0;
  const checking = params.has('check');
  const scene = checking ? (params.get('scene') ?? 'default') : 'default';
  // Loaded so the save path runs from day one; nothing reads it yet.
  loadSave();

  const input = createInput(globalThis.window);
  const clock = createClock(feel);
  const view = createView(canvas, looks, rules, $('words'), creatures, giant);
  // Check pages keep a log of every sound that plays.
  const soundLog = [];
  const audio = createAudio(sound, checking ? (id) => soundLog.push(id) : null);
  input.onFirstPress(() => audio.start());
  const hud = createHud(stage, looks);
  const eventLog = [];
  let W = null;

  const modeBtn = $('modeBtn');
  const tuning = createTuningPanel(stage, $('tuneBtn'), tables, () => (W.mode === 'sandbox' ? statsText(W, tables) : null));
  const over = createRunOver(stage, () => start(W.mode));
  const home = createHome(stage, (command) => W.commands.push(command));
  createSandboxBar($('sandbox'), (command) => W.commands.push(command), rules);
  // (WO21) The front end: choosing writes the hash words and reloads (the hashchange listener reloads; the same
  // hash again needs a plain reload).
  const frontEnd = createFrontEnd(stage, rules.frontEnd, (words) => {
    const hash = words.join('+');
    if (globalThis.location.hash.slice(1) === hash) globalThis.location.reload();
    else globalThis.location.hash = hash;
  });
  // The pause menu's "Front end": this page with no hash, no mode and no check, which opens the front end.
  const pauseMenu = createPauseMenu(stage, () => setPaused(false), () => globalThis.location.assign(globalThis.location.pathname));
  const dev = hashWords.has('dev') ? createDevScreen(document) : null;
  if (dev) tuning.show(true);
  // (WO19) The pitch's ladder (saved progress) and its screens: the team card, the ladder, the match result.
  const ladder = createLadder(teams);
  const screens = createPitchScreens(stage, {
    teams, rules, ladder,
    onPlay: (id) => start('pitch', id),
    onStart: () => W.commands.push({ type: 'matchStart' }),
  });

  // (Re)start a run in a mode: a fresh world, a fresh scene. teamId: (WO19, the pitch) the team to play; by
  // default the ladder's next unbeaten team. The pitch opens on that team's card.
  function start(mode, teamId) {
    if (W) freeWorld(W);
    const team = mode === 'pitch' ? (teams.find((q) => q.id === teamId) ?? teams[ladder.nextIndex()]) : null;
    W = createWorld({ feel, rules, looks }, seed, { mode, scene, team });
    view.reset();
    over.hide();
    home.hide();
    setPaused(false);
    tuning.setMode(mode, team ? teams.indexOf(team) : -1);
    const offered = rules.modes.offered;
    const next = offered[(offered.indexOf(mode) + 1) % offered.length];
    modeBtn.textContent = t({ sandbox: 'mode.toSandbox', run: 'mode.toRun', pitch: 'mode.toPitch', arena: 'mode.toArena', down: 'mode.toDown' }[next]);
    // (WO9) The sandbox bar hands out free loot: it shows in the sandbox only.
    $('sandbox').hidden = mode !== 'sandbox';
    if (W.match) screens.showCard(W);
    else screens.hide();
    // (WO21) What's running, for the front end's check (a page without the check hook).
    document.documentElement.dataset.mode = mode;
  }
  // (WO19) The button cycles the offered modes: sandbox -> run -> pitch -> sandbox. The shelved modes (endless,
  // and WO23 Downward) go to the sandbox.
  modeBtn.addEventListener('click', () => {
    modeBtn.blur();
    const offered = rules.modes.offered;
    const i = offered.indexOf(W.mode);
    start(i < 0 ? 'sandbox' : offered[(i + 1) % offered.length]);
  });

  function setPaused(on) {
    if (W) W.paused = on;
    $('paused').style.display = on ? 'block' : 'none';
    pauseMenu.show(on);
  }

  // One sim step. During hit-stop the step is frozen and no input is taken, so presses wait for it to end.
  function simStep() {
    if (isFrozen(W)) {
      freezeStep(W);
      return;
    }
    const actions = input.take();
    const still = { ...actions, move: [0, 0], jump: false, jumpPressed: false, tacklePressed: false, slamPressed: false, slam: false };
    // (WO21) The front end takes the menu presses; the sandbox behind it steps with nobody touching the pad.
    if (frontEnd.open) {
      frontEnd.onActions(actions);
      stepWorld(W, { ...still, pausePressed: false, restartPressed: false });
      return;
    }
    // (WO19) The pitch's screens take the menu presses while they are up (the card, the ladder, the result); the
    // world then steps with nobody touching the pad, so the confirm that starts a match isn't also a jump.
    if (screens.open) {
      screens.onActions(actions);
      if (!W.over) stepWorld(W, still);
      return;
    }
    // Run over: confirm (south button, Space, Enter) starts a new run.
    if (W.over) {
      if (actions.confirmPressed) start(W.mode);
      return;
    }
    // The home between rounds takes the menu presses (Start is "next round" there, not pause).
    if (W.run?.phase === 'home') home.onActions(actions);
    else if (actions.pausePressed) setPaused(!W.paused);
    // (WO21) Paused: the pause menu takes the menu presses.
    else if (W.paused) pauseMenu.onActions(actions);
    stepWorld(W, actions);
  }

  // Hand this frame's sim events to the renderer, sound and rumble (and the check log).
  function flushEvents() {
    const events = drainEvents(W);
    if (!events.length) return;
    view.onEvents(events, W);
    audio.onEvents(events);
    hud.onEvents(events);
    home.onEvents(events);
    for (const e of events) {
      rumbleFor(input, e);
      if (e.type === 'runOver') {
        home.hide();
        // (WO21) Downward keeps its bests (psy.down); the result shows the best floor.
        if (W.mode === 'down') {
          const best = loadDown();
          best.bestFloor = Math.max(best.bestFloor, W.stats.floor);
          best.bestScore = Math.max(best.bestScore, W.score);
          best.runs += 1;
          writeDown(best);
          W.stats.bestFloor = best.bestFloor;
        }
        // (WO24) The arena keeps its bests (psy.arena): the best score and the longest time survived.
        if (W.mode === 'arena') {
          const best = loadArena();
          best.bestScore = Math.max(best.bestScore, W.score);
          best.bestTime = Math.max(best.bestTime, W.arena.t);
          best.runs += 1;
          writeArena(best);
          W.stats.arenaBest = { score: best.bestScore, time: best.bestTime };
        }
        over.show(W, statsText(W, tables));
      } else if (e.type === 'roundEnd') home.show(W);
      else if (e.type === 'roundStart') home.hide();
      // (WO19) The match starts: the card goes. The match ends: the ladder keeps the result, the result shows.
      else if (e.type === 'matchStart') screens.hide();
      else if (e.type === 'matchOver') {
        ladder.record(e);
        screens.showOver(W, statsText(W, tables));
      }
    }
    if (checking) eventLog.push(...events);
  }

  // One frame: poll devices once (latching presses), run however many sim steps real time owes.
  function runFrame(dt) {
    input.poll();
    const steps = clock.frame(dt);
    for (let i = 0; i < steps; i++) simStep();
    flushEvents();
  }

  // (WO21) A mode word in the hash wins (the front end writes one), then ?mode=, then the sandbox.
  const hashMode = rules.frontEnd.modes.map((m) => m.word).find((w) => hashWords.has(w));
  start(hashMode ?? (MODES.includes(params.get('mode')) ? params.get('mode') : 'sandbox'), params.get('team') ?? undefined);
  // (WO21) The front end: #menu, or a plain page (no hash, no ?mode, not a check page). The sandbox plays behind it.
  if (hashWords.has('menu') || (!checking && hashWords.size === 0 && !params.has('mode'))) frontEnd.show();
  // Checks start with real time held, so every check page begins at step 0 and runs only the steps it asks for.
  if (checking) clock.hold();

  let last = performance.now();
  function frame(now) {
    // Never negative: the first frame's timestamp can come before the boot's clock reading (WO12 found -0.6 s,
    // which ran timers backwards).
    const dt = Math.max(0, Math.min((now - last) / 1000, feel.maxStepsPerFrame / feel.simHz));
    last = now;
    if (!clock.held) runFrame(dt);
    // (WO22) The bomb's fuse hiss and its cracks opening (Downward), from the world as it stands.
    const F = W.down?.floors[0];
    audio.bomb(W, !!F && slamPower(rules, W.chain.length, Math.max(W.player.peak, W.player.z)) >= F.strength, dt);
    // (WO24) The swarm's buzz, louder the nearer the closest mite.
    audio.swarmBuzz(W, dt);
    view.draw(W, W.paused || W.over || clock.held || isFrozen(W) ? 1 : clock.alpha(), dt);
    hud.update(W);
    dev?.update(input.debug(), snapshot(W), dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  if (checking) {
    installCheckHook({
      world: () => W,
      input,
      clock,
      simStep,
      runFrame,
      flushEvents,
      eventLog,
      redraw: () => view.draw(W, 1, 0),
      animateOnly: (dt) => view.draw(W, 1, dt, false),
      restart: (mode, team) => start(mode, team),
      home,
      ladder,
      screens,
      camera: view.camera,
      onScreen: view.onScreen,
      audio,
      soundLog,
      seed,
      tables,
      art: view.art,
      giant: view.giant,
      spitMarks: view.spitMarks,
    });
  }
}

if (params.has('artboard') || hashWords.has('artboard')) bootArtboard();
else bootGame();

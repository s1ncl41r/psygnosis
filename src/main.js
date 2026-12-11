// Boots the game: input, sim, renderer, sound, UI, and the fixed-timestep loop that ties them together.
// Modes: #artboard (or ?artboard) shows the art board; #dev adds the Dev screen and opens tuning;
// #momentum turns on the momentum movement test; #giant brings back the shelved giant with his lower camera;
// #timed plays the shelved timed loop (WO8-WO9) instead of WO16's target rounds;
// #classic plays without WO17's Rift rules (the WO16 game); #grip uses grip movement instead of momentum;
// hash words combine with '+' (#dev+momentum, #dev+giant, #dev+timed, #classic+grip);
// ?mode=run starts in the run (the loop, WO8); ?mode=endless in the shelved old run rules;
// ?check installs the check hook (?scene=empty for an empty court).
import { feel } from './tuning/feel.js';
import { looks } from './tuning/looks.js';
import { rules } from './tuning/rules.js';
import { sound } from './tuning/sound.js';
import { creatures } from './tuning/creatures.js';
import { giant } from './tuning/giant.js';
import { createInput } from './input.js';
import { loadSave } from './save.js';
import { t } from './i18n/index.js';
import { initPhysics } from './sim/physics.js';
import { MODES, createWorld, freeWorld, stepWorld, freezeStep, isFrozen, drainEvents, snapshot } from './sim/world.js';
import { createClock } from './sim/clock.js';
import { createView } from './render/view.js';
import { createArtboard } from './render/artboard.js';
import { createAudio } from './audio/index.js';
import { createHud } from './ui/hud.js';
import { createSandboxBar } from './ui/sandboxBar.js';
import { createTuningPanel } from './ui/tuningPanel.js';
import { createRunOver } from './ui/runOver.js';
import { createHome } from './ui/home.js';
import { statsText } from './ui/stats.js';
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
// #giant: the shelved giant (WO14, shelved in WO15) back for a look, with the lower camera that shows him.
if (hashWords.has('giant')) {
  rules.giant.shelved = false;
  looks.camTiltDeg = looks.camGiant.tiltDeg;
  looks.camDistance = looks.camGiant.distance;
}
const $ = (id) => document.getElementById(id);
const canvas = $('game');
const stage = $('stage');
const tables = { feel, rules, looks, sound };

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
  const spec = r[e.type];
  if (!spec || typeof spec !== 'object') return;
  // (WO17) A Rift dunk grows with its load (e.grow): stronger (the pad caps at full) and longer, up to r.maxMs.
  const grow = e.grow ?? 1;
  const amount = (e.type === 'land' ? Math.min(1, e.speed / r.landFullSpeed) : 1) * grow;
  const k = feel.rumbleScale * amount;
  input.rumble(spec.strong * k, spec.weak * k, Math.min(r.maxMs, spec.ms * grow));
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
  const dev = hashWords.has('dev') ? createDevScreen(document) : null;
  if (dev) tuning.show(true);

  // (Re)start a run in a mode: a fresh world, a fresh scene.
  function start(mode) {
    if (W) freeWorld(W);
    W = createWorld({ feel, rules, looks }, seed, { mode, scene });
    view.reset();
    over.hide();
    home.hide();
    setPaused(false);
    tuning.setMode(mode);
    modeBtn.textContent = mode === 'sandbox' ? t('mode.toRun') : t('mode.toSandbox');
    // (WO9) The sandbox bar hands out free loot: it shows in the sandbox only.
    $('sandbox').hidden = mode !== 'sandbox';
  }
  // The button switches between the sandbox and the run; the shelved endless mode goes back to the sandbox.
  modeBtn.addEventListener('click', () => {
    modeBtn.blur();
    start(W.mode === 'sandbox' ? 'run' : 'sandbox');
  });

  function setPaused(on) {
    if (W) W.paused = on;
    $('paused').style.display = on ? 'block' : 'none';
  }

  // One sim step. During hit-stop the step is frozen and no input is taken, so presses wait for it to end.
  function simStep() {
    if (isFrozen(W)) {
      freezeStep(W);
      return;
    }
    const actions = input.take();
    // Run over: confirm (south button, Space, Enter) starts a new run.
    if (W.over) {
      if (actions.confirmPressed) start(W.mode);
      return;
    }
    // The home between rounds takes the menu presses (Start is "next round" there, not pause).
    if (W.run?.phase === 'home') home.onActions(actions);
    else if (actions.pausePressed) setPaused(!W.paused);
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
        over.show(W, statsText(W, tables));
      } else if (e.type === 'roundEnd') home.show(W);
      else if (e.type === 'roundStart') home.hide();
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

  start(MODES.includes(params.get('mode')) ? params.get('mode') : 'sandbox');
  // Checks start with real time held, so every check page begins at step 0 and runs only the steps it asks for.
  if (checking) clock.hold();

  let last = performance.now();
  function frame(now) {
    // Never negative: the first frame's timestamp can come before the boot's clock reading (WO12 found -0.6 s,
    // which ran timers backwards).
    const dt = Math.max(0, Math.min((now - last) / 1000, feel.maxStepsPerFrame / feel.simHz));
    last = now;
    if (!clock.held) runFrame(dt);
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
      restart: (mode) => start(mode),
      home,
      audio,
      soundLog,
      seed,
      tables,
      art: view.art,
      giant: view.giant,
    });
  }
}

if (params.has('artboard') || hashWords.has('artboard')) bootArtboard();
else bootGame();

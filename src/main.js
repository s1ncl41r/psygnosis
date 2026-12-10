// Boots the game: input, sim, renderer, and the fixed-timestep loop that ties them together.
// Modes: #artboard (or ?artboard) shows the art board; #dev adds the Dev screen; ?check installs the check hook.
import { feel } from './tuning/feel.js';
import { looks } from './tuning/looks.js';
import { createInput } from './input.js';
import { makeRng } from './rng.js';
import { loadSave } from './save.js';
import { t } from './i18n/index.js';
import { createWorld, stepWorld, drainEvents, snapshot } from './sim/world.js';
import { createClock } from './sim/clock.js';
import { createView } from './render/view.js';
import { createArtboard } from './render/artboard.js';
import { createDevScreen } from './devScreen.js';
import { installCheckHook } from './checkHook.js';

const params = new URLSearchParams(globalThis.location.search);
const hash = globalThis.location.hash.slice(1);
const canvas = document.getElementById('game');
const hint = document.getElementById('hint');
const pausedLabel = document.getElementById('paused');

// A hash change switches mode, which means a fresh boot.
globalThis.addEventListener('hashchange', () => globalThis.location.reload());

function bootArtboard() {
  const board = createArtboard(canvas, looks);
  const loop = () => {
    board.draw();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// Pad rumble for sim events. Strengths and lengths from feel.rumble, all scaled by feel.rumbleScale.
function rumbleFor(input, e) {
  const r = feel.rumble;
  const k = feel.rumbleScale;
  let spec = null;
  let amount = 1;
  if (e.type === 'land') {
    spec = r.land;
    amount = Math.min(1, e.speed / r.landFullSpeed);
  } else if (e.type === 'tackle') spec = r.tackle;
  else if (e.type === 'slamLand') spec = r.slamLand;
  else if (e.type === 'denied') spec = r.denied;
  if (spec) input.rumble(spec.strong * k * amount, spec.weak * k * amount, spec.ms);
}

function bootGame() {
  const seed = Number(params.get('seed') ?? 1) >>> 0;
  const rng = makeRng(seed);
  // Loaded so the save path runs from day one; nothing reads it yet.
  loadSave();

  const input = createInput(globalThis.window);
  const world = createWorld({ feel, looks }, rng.fork('world'));
  const clock = createClock(feel);
  const view = createView(canvas, looks);
  const dev = hash === 'dev' ? createDevScreen(document) : null;
  const checking = params.has('check');
  const eventLog = [];

  hint.textContent = t('hint.controls');
  pausedLabel.textContent = t('pause.title');

  function setPaused(on) {
    world.paused = on;
    pausedLabel.style.display = on ? 'block' : 'none';
  }

  // One sim step from one take of input.
  function step(actions) {
    if (actions.pausePressed) setPaused(!world.paused);
    stepWorld(world, actions, feel);
  }

  // Hand this frame's sim events to the renderer and rumble (and the check log).
  function flushEvents() {
    const events = drainEvents(world);
    if (!events.length) return;
    view.onEvents(events, world);
    for (const e of events) rumbleFor(input, e);
    if (checking) eventLog.push(...events);
  }

  // One frame: poll devices once (latching presses), run however many sim steps real time owes.
  function runFrame(dt) {
    input.poll();
    const steps = clock.frame(dt);
    for (let i = 0; i < steps; i++) step(input.take());
    flushEvents();
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, feel.maxStepsPerFrame / feel.simHz);
    last = now;
    if (!clock.held) runFrame(dt);
    view.draw(world, world.paused || clock.held ? 1 : clock.alpha(), dt);
    dev?.update(input.debug(), snapshot(world), dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  if (checking) {
    installCheckHook({
      world,
      input,
      clock,
      step,
      runFrame,
      flushEvents,
      eventLog,
      redraw: () => view.draw(world, 1, 0),
      seed,
    });
  }
}

if (params.has('artboard') || hash === 'artboard') bootArtboard();
else bootGame();

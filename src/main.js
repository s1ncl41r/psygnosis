// Boots the game: input, sim, renderer, and the fixed-timestep loop that ties them together.
import { feel } from './tuning/feel.js';
import { looks } from './tuning/looks.js';
import { createInput } from './input.js';
import { makeRng } from './rng.js';
import { loadSave } from './save.js';
import { t } from './i18n/index.js';
import { createWorld, stepWorld } from './sim/world.js';
import { createClock } from './sim/clock.js';
import { createView } from './render/view.js';
import { createArtboard } from './render/artboard.js';
import { installCheckHook } from './checkHook.js';

const params = new URLSearchParams(globalThis.location.search);
const canvas = document.getElementById('game');
const hint = document.getElementById('hint');
const pausedLabel = document.getElementById('paused');

function bootArtboard() {
  const board = createArtboard(canvas, looks);
  const loop = () => {
    board.draw();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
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

  hint.textContent = t('hint.controls');
  pausedLabel.textContent = t('pause.title');

  function setPaused(on) {
    world.paused = on;
    pausedLabel.style.display = on ? 'block' : 'none';
  }

  // One sim step from one read of input.
  function step(actions) {
    if (actions.pausePressed) setPaused(!world.paused);
    stepWorld(world, actions, feel);
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, feel.maxStepsPerFrame / feel.simHz);
    last = now;
    if (!clock.held) {
      const actions = input.read();
      if (actions.pausePressed) setPaused(!world.paused);
      const quiet = { ...actions, pausePressed: false };
      const steps = clock.frame(dt);
      for (let i = 0; i < steps; i++) stepWorld(world, quiet, feel);
    }
    view.draw(world, world.paused ? 1 : clock.alpha(), dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  if (params.has('check')) {
    installCheckHook({ world, input, clock, step, redraw: () => view.draw(world, 1, 0), seed });
  }
}

if (params.has('artboard')) bootArtboard();
else bootGame();

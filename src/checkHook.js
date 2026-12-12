// A read-only debug hook for checks, installed as window.__psy only when the page URL has ?check.
// Checks drive the game through the real input layer (feed) and step the sim by exact counts (advance),
// or fake whole frames of any length (frame) to exercise the frame loop itself.
// ?scene=empty starts with nothing on the court (no loot, defenders or props, no replacements, no heat, and in
// the run no fresh loot or defenders each round), so a check can add exactly what it needs with command().

import { snapshot } from './sim/world.js';
import { insideBy } from './sim/court.js';
import { SOUND_EVENTS } from './audio/index.js';
import { PATCHES_PER_COMPILE, patchReport } from './render/materials/skins.js';
import { GIANT_PATCHES_PER_COMPILE, giantPatchReport } from './render/materials/giant.js';
import { CLAY_PATCHES_PER_COMPILE, clayPatchReport } from './render/materials/clay.js';

export function installCheckHook({ world, input, clock, simStep, runFrame, flushEvents, eventLog, redraw, animateOnly, restart, home, ladder, screens, camera, onScreen, audio, soundLog, seed, tables, art, giant, spitMarks }) {
  const hook = {
    seed,
    // (WO24) What the spit layer drew in the last frame: [{ id, kind: 'ring' | 'puddle', x, y, r, visible }].
    spitMarks: () => spitMarks(),
    // (WO24) One sim step, then draw a frame of dt seconds without stepping (so the spit layer follows the sim).
    stepAndDraw(dt) {
      input.poll();
      simStep();
      flushEvents();
      animateOnly(dt);
      return snapshot(world());
    },
    // (WO19) The pitch's ladder: its saved state, each team's status ('beaten', 'next', 'locked') and the next
    // team's index; reset() starts it over (pages share storage, so a check starts from a known ladder).
    ladder: {
      state: () => ladder.state(),
      status: (i) => ladder.status(i),
      nextIndex: () => ladder.nextIndex(),
      reset: () => ladder.reset(),
      // (WO20) The saved sphere total, and the best on a team.
      spheres: () => ladder.spheres(),
      best: (id) => ladder.best(id),
    },
    // (WO19) The pitch's screens: which view is up ('card', 'ladder', 'over' or null), the chosen row, every row.
    pitchScreens: () => ({ view: screens.view, selected: screens.selected, rows: screens.rows }),
    // (WO19) The camera after the last drawn frame: its focus and position (sim axes), and where a court point
    // (sim axes) lands on screen ({ x, y } -1..1, inView: inside the view and the far plane).
    camera: () => camera(),
    onScreen: (x, y, z) => onScreen(x, y, z),
    // Draw one frame of dt seconds without stepping the sim (the camera eases on).
    animate(seconds, fps = 60) {
      for (let i = 0; i < Math.round(seconds * fps); i++) animateOnly(1 / fps);
    },
    // The home between rounds (WO8): whether it is showing, which row is chosen (an item id, 'reroll' or
    // 'next'), and (WO9) every row in order; and whether the sandbox bar is showing.
    home: () => ({ open: home.open, selected: home.selected, rows: home.rows }),
    sandboxBarShown: () => !document.getElementById('sandbox').hidden,
    // Creature art (WO6), or null with looks.creatureArt off. What is drawn, after the last drawn frame:
    //   expressions(): { player: name, <defender id>: name }; glow(): the same, each creature's glow;
    //   crown(): the player creature's crown { x, y, z } (sim axes); gut(id): where a grabber holds a stolen
    //   block { x, y, z, size }; blockAt(id): where block id is drawn { x, y, z, scale }; states: which
    //   expression each sim state shows (creatures.states); patches(): every skin shader patch
    //   { compiles: { gummy, fur }, applied, missing }; patchesPerCompile: { gummy, fur }.
    creatures: art ? {
      expressions: () => ({ ...art.expressions() }),
      states: JSON.parse(JSON.stringify(art.states)),
      blockAt: (id) => art.blockAt(id),
      glow: () => ({ ...art.glow() }),
      crown: () => { const v = art.crown(); return { x: v.x, y: v.z, z: v.y }; },
      gut: (id) => art.gut(id),
      // legs(): per entity id, each leg after the last frame { stretch, ahead (shares of the leg's reach),
      // starting (a step began this frame), mode ('step', 'dash', 'air' or 'tumble') }.
      legs: () => art.legs(),
      // (WO30) model(): the generated player model after the last frame, or null while it isn't dressed (not loaded
      // yet, or looks.playerModel.on off): { ok, nLeg, nSt, drop, legs: [{ planted (the game's foot), soleY (the
      // model's foot), courtY, footY (the game's foot), ankleErr (the model ankle from its target), knee (degrees) }] }.
      model: () => art.model(),
      // fog(): the scene fog's near and far, and the camera's distance to the farthest point of the court.
      fog: () => art.fog(),
      // One sim step, then animate the creatures for dt seconds without drawing (the leg check runs hundreds).
      stepAndAnimate(dt) {
        input.poll();
        simStep();
        flushEvents();
        animateOnly(dt);
      },
      patches: () => JSON.parse(JSON.stringify(patchReport)),
      patchesPerCompile: PATCHES_PER_COMPILE,
      // (WO27) The look ('clay' or 'gummy'); poses(): per entity id { poses struck, foot: its first leg's foot,
      // root: where its root is drawn, clay }; clayPatches(): every clay and stone patch { compiles, applied,
      // missing }; craft(): the craft effects alive; exposure(): the renderer's exposure now (the flicker).
      look: art.look,
      clay: art.clay,
      poses: () => JSON.parse(JSON.stringify(art.poses())),
      clayPatches: () => JSON.parse(JSON.stringify(clayPatchReport)),
      clayPatchesPerCompile: CLAY_PATCHES_PER_COMPILE,
      craft: () => art.craft(),
      exposure: () => art.exposure(),
    } : null,
    // The giant (WO14), after the last drawn frame: eyes() { shown, eyes: [{ x, y }, { x, y }] } (screen
    // coordinates -1..1, +y up); patches(): his eye shader patches { compiles, applied, missing }. His mood is
    // in state().giant; command({ type: 'setGiant', temper, dull, cooldown, auto }) sets it.
    giant: giant ? {
      eyes: () => giant.eyes(),
      // Animate (without drawing) for `seconds` of frames, so the camera catches up with the player and he
      // settles at his place; then where his eyes land.
      settle(seconds, fps = 60) {
        for (let i = 0; i < Math.round(seconds * fps); i++) animateOnly(1 / fps);
        return giant.eyes();
      },
      patches: () => JSON.parse(JSON.stringify(giantPatchReport)),
      patchesPerCompile: GIANT_PATCHES_PER_COMPILE,
    } : null,
    // A copy of every tuning table, so a check can say "rules.bumperWindup" instead of a number.
    tuning: () => JSON.parse(JSON.stringify(tables)),
    // Set one tuning value live, as the tuning panel does (WO10): table 'feel', path 'moveModel' or 'momentum.accel'.
    setTuning: (table, path, value) => {
      const keys = path.split('.');
      const last = keys.pop();
      keys.reduce((o, k) => o[k], tables[table])[last] = value;
    },
    // Sim steps per second, so a check can ask for "one second" without knowing the tuning.
    stepsPerSecond: Math.round(1 / clock.stepTime),
    // A plain copy of sim state; changing it changes nothing.
    state: () => snapshot(world()),
    // How far (x, y) is inside the court's edge (negative: outside), whatever the court's shape.
    insideBy: (x, y) => insideBy(world().court, x, y),
    // Fake a controller through src/input.js: { stick: [x, y], jump, tackle, slam, pause, up, down, confirm, next }.
    // reads: how many input reads it lasts before the fake pad goes neutral (default: until fed again).
    feed: (state, reads) => input.feed(state, reads),
    clearFeed: () => input.clearFeed(),
    // Queue a sim command, as the sandbox buttons do, plus check-only ones:
    //   { type: 'addDefender', kind, at: [x, y] }, { type: 'addBlocks', n, at: [x, y, z?] },
    //   { type: 'addProp', kind, at }, { type: 'clearDefenders' }, { type: 'clearProps' },
    //   { type: 'teleport', x, y, z? }, { type: 'throwBlock', id, v: [x, y, z] } (checks only).
    //   The loop (WO8): { type: 'buy', item }, { type: 'nextRound' }, (WO9) { type: 'reroll' }, and (checks only)
    //   { type: 'set', hp?, maxHp?, loot?, style?, timeLeft?, offer?: [ids], round?, twists?: [ids], nextTwist? }.
    command: (c) => world().commands.push(JSON.parse(JSON.stringify(c))),
    // Stop real time from moving the sim; from then on only advance() and frame() step it.
    hold: () => clock.hold(),
    release: () => clock.release(),
    // Run exactly n sim steps, reading input once per step. Returns the state after.
    // A step frozen by hit-stop counts as a step (and takes no input).
    // It does not draw: the page's own frame loop draws what's there. (Until WO5 it drew once per call, and
    // checks call advance(1) hundreds of times in a row; in software drawing that queued seconds of frames
    // that the browser had to work through before the page could close or the next one boot.)
    advance(n) {
      for (let i = 0; i < n; i++) {
        input.poll();
        simStep();
      }
      flushEvents();
      return snapshot(world());
    },
    // Run one frame of the real frame loop as if dt seconds had passed (0 gives a frame with no sim step).
    frame(dt) {
      runFrame(dt);
      return snapshot(world());
    },
    // Every sim event since the page loaded (or since clearEvents), oldest first, as plain copies.
    events: () => eventLog.map((e) => ({ ...e })),
    clearEvents: () => {
      eventLog.length = 0;
    },
    // Start over in a mode ('sandbox', 'run', 'pitch' or 'endless'), same seed and scene. team: (WO19) on the
    // pitch, the team's id (default: the ladder's next unbeaten team).
    restart: (mode, team) => restart(mode, team),
    // Sound: whether it has started (first real key or button press), every sound id played since the page
    // loaded (or clearSounds), and a way to hand the sound module made-up events, as the frame loop does.
    audioStarted: () => audio.started,
    sounds: () => soundLog.slice(),
    clearSounds: () => {
      soundLog.length = 0;
    },
    soundEvents: SOUND_EVENTS,
    hearEvents: (events) => audio.onEvents(events),
    // Milliseconds per sim step and per drawn frame, averaged over n of each (for perf reports).
    timeSteps(n) {
      const t0 = performance.now();
      for (let i = 0; i < n; i++) {
        input.poll();
        simStep();
      }
      flushEvents();
      const t1 = performance.now();
      for (let i = 0; i < n; i++) redraw();
      const t2 = performance.now();
      return { stepMs: (t1 - t0) / n, drawMs: (t2 - t1) / n };
    },
  };
  globalThis.__psy = Object.freeze(hook);
}

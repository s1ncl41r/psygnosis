// The only file that reads (or rumbles) the pad, or reads the keyboard. Everything else asks for game actions:
//   move           [x, y], length 0..1. x+ is right, y+ is toward the camera (stick down).
//   jump           held. jumpPressed: a press since the last sim step took one.
//   tacklePressed  a press since the last sim step took one.
//   pause          held. pausePressed likewise.
//
// Press latch: poll() samples devices once per frame and latches every new press. take() hands the latched
// presses to exactly one sim step and clears them, so a press on a frame with no sim step waits for the next
// step, and a frame with several steps gives it to the first only. Held state is whatever the last poll saw.
// Keyboard presses latch on keydown itself, so a tap shorter than a frame still counts.
//
// Scripted input (for checks) is fed as raw device state and goes through the same mapping and latch.

import { feel } from './tuning/feel.js';

// Standard-mapping pad layout.
const PAD_AXIS_X = 0;
const PAD_AXIS_Y = 1;
const PAD_SOUTH = 0;
const PAD_EAST = 1;
const PAD_WEST = 2;
const PAD_START = 9;

const KEYS = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  jump: ['Space'],
  tackle: ['ShiftLeft', 'ShiftRight', 'KeyK'],
  pause: ['Escape'],
};
const PRESS_ACTIONS = ['jump', 'tackle', 'pause'];
const HANDLED = new Set(Object.values(KEYS).flat());

// Radial dead zone: inside it reads zero; outside it is rescaled so the edge of the zone is 0 and full tilt is 1.
export function applyDeadZone(x, y, deadZone) {
  const mag = Math.hypot(x, y);
  if (mag <= deadZone) return [0, 0];
  const scaled = Math.min(1, (mag - deadZone) / (1 - deadZone));
  return [(x / mag) * scaled, (y / mag) * scaled];
}

const NEUTRAL = Object.freeze({ stick: [0, 0], jump: false, tackle: false, pause: false });

export function createInput(target = globalThis.window) {
  const down = new Set();
  // Presses latched since the last take(): action -> true.
  const latched = { jump: false, tackle: false, pause: false };
  // Held state from the last poll.
  let held = { jump: false, tackle: false, pause: false };
  let move = [0, 0];
  // Raw device view from the last poll, for the Dev screen.
  let raw = { padId: null, stick: [0, 0], buttons: [], keys: [] };
  // Scripted input: a state, and how many more polls it lasts (Infinity = until cleared).
  let script = null;
  let scriptReads = 0;
  // Counts of presses delivered to sim steps, for the Dev screen.
  const delivered = { jump: 0, tackle: 0, pause: 0 };

  const anyDown = (codes) => codes.some((c) => down.has(c));
  // Called once, on the first key, pointer or pad button press (sound may only start after one).
  const firstPress = [];
  let pressedOnce = false;
  const noteFirstPress = () => {
    if (pressedOnce) return;
    pressedOnce = true;
    for (const cb of firstPress) cb();
  };

  if (target) {
    target.addEventListener('pointerdown', noteFirstPress);
    target.addEventListener('keydown', (e) => {
      noteFirstPress();
      // Sliders and text fields keep their keys.
      if (e.target?.tagName === 'INPUT') return;
      if (!HANDLED.has(e.code)) return;
      e.preventDefault();
      if (!e.repeat) {
        for (const a of PRESS_ACTIONS) if (KEYS[a].includes(e.code)) latched[a] = true;
      }
      down.add(e.code);
    });
    target.addEventListener('keyup', (e) => {
      down.delete(e.code);
    });
    target.addEventListener('blur', () => down.clear());
  }

  function readPad() {
    const pads = globalThis.navigator?.getGamepads?.() ?? [];
    for (const pad of pads) {
      if (pad && pad.connected) return pad;
    }
    return null;
  }

  // Sample devices once: update held state, latch new presses. Call once per frame.
  function poll() {
    let stick;
    let state;
    if (script) {
      const s = script;
      stick = s.stick ?? [0, 0];
      state = { jump: !!s.jump, tackle: !!s.tackle, pause: !!s.pause };
      raw = { padId: 'scripted', stick, buttons: [], keys: [] };
      scriptReads -= 1;
      if (scriptReads <= 0) {
        script = { ...NEUTRAL };
        scriptReads = Infinity;
      }
      move = applyDeadZone(stick[0], stick[1], feel.stickDeadZone);
    } else {
      const pad = readPad();
      stick = pad ? [pad.axes[PAD_AXIS_X] ?? 0, pad.axes[PAD_AXIS_Y] ?? 0] : [0, 0];
      const btn = (i) => !!pad?.buttons[i]?.pressed;
      state = {
        jump: anyDown(KEYS.jump) || btn(PAD_SOUTH),
        tackle: anyDown(KEYS.tackle) || btn(PAD_WEST) || btn(PAD_EAST),
        pause: anyDown(KEYS.pause) || btn(PAD_START),
      };
      if (pad?.buttons.some((b) => b.pressed)) noteFirstPress();
      raw = {
        padId: pad ? pad.id : null,
        stick,
        buttons: pad ? pad.buttons.map((b) => b.value) : [],
        keys: [...down],
      };
      move = applyDeadZone(stick[0], stick[1], feel.stickDeadZone);
      if (move[0] === 0 && move[1] === 0) {
        const kx = (anyDown(KEYS.right) ? 1 : 0) - (anyDown(KEYS.left) ? 1 : 0);
        const ky = (anyDown(KEYS.down) ? 1 : 0) - (anyDown(KEYS.up) ? 1 : 0);
        if (kx !== 0 || ky !== 0) {
          const len = Math.hypot(kx, ky);
          move = [kx / len, ky / len];
        }
      }
    }
    for (const a of PRESS_ACTIONS) {
      if (state[a] && !held[a]) latched[a] = true;
    }
    held = state;
  }

  // Hand latched presses to one sim step and clear them. Call once per sim step.
  function take() {
    const actions = {
      move: [move[0], move[1]],
      jump: held.jump,
      jumpPressed: latched.jump,
      tacklePressed: latched.tackle,
      pause: held.pause,
      pausePressed: latched.pause,
    };
    for (const a of PRESS_ACTIONS) {
      if (latched[a]) delivered[a] += 1;
      latched[a] = false;
    }
    return actions;
  }

  return {
    poll,
    take,
    // One poll and one take: for code that steps the sim once per read (checks' advance()).
    read() {
      poll();
      return take();
    },
    // Fake a controller: { stick: [x, y], jump, tackle, pause }, raw like a real pad. Replaces real devices.
    // reads: how many polls it lasts before the fake pad goes neutral (default: until cleared or fed again).
    feed(state, reads = Infinity) {
      script = { ...NEUTRAL, ...state };
      scriptReads = reads;
    },
    clearFeed() {
      script = null;
    },
    onFirstPress(cb) {
      if (pressedOnce) cb();
      else firstPress.push(cb);
    },
    // Ask the pad to rumble. strong, weak: 0..1. Skipped silently where the browser or pad can't.
    rumble(strong, weak, ms) {
      if (script) return;
      const pad = readPad();
      const act = pad?.vibrationActuator;
      if (!act || typeof act.playEffect !== 'function') return;
      const clamp = (v) => Math.max(0, Math.min(1, v));
      act
        .playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(strong), weakMagnitude: clamp(weak) })
        .catch(() => {});
    },
    // Everything the Dev screen shows about devices.
    debug() {
      return {
        padId: raw.padId,
        rawStick: raw.stick,
        stick: move,
        deadZone: feel.stickDeadZone,
        buttons: raw.buttons,
        keys: raw.keys,
        held: { ...held },
        latched: { ...latched },
        delivered: { ...delivered },
      };
    },
  };
}

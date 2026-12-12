// The only file that reads (or rumbles) the pad, or reads the keyboard. Everything else asks for game actions:
//   move           [x, y], length 0..1. x+ is right, y+ is toward the camera (stick down).
//   jump           held. jumpPressed: a press since the last sim step took one.
//   tacklePressed  the dash button (players see "dash"): a press since the last sim step took one.
//   slamPressed    the slam button (WO12: its own button, was shared with dash), likewise.
//                  (WO23) In play it does nothing now: the slam and the charged jump moved to the jump button
//                  (feel.controls 'x'). (WO25) In the 'x' layout it is shoot (src/sim/shoot.js): slamPressed
//                  starts the aim, slam held grows it. The shelved 'split' layout still reads it as slam.
//                  On menus the east button is still "back".
//   pause          held. pausePressed likewise.
// Menu presses (the home between rounds, WO8; the run-over screen):
//   upPressed, downPressed   d-pad, the stick pushed past feel.menuStick, or W/S and the arrow keys
//   leftPressed, rightPressed  (WO21) likewise sideways (A/D and the arrow keys): the front end's variants
//   confirmPressed           the south button, Space or Enter (buy; start a new run)
//   nextPressed              Start or N (start the next round)
//   backPressed              (WO19) the east button, Escape or Backspace (the pitch's screens: back to the ladder).
//                            On a pad east is also slam and Escape is also pause: menus and play never share a step.
//   restartPressed           (WO20) the Select/View button or R (the pitch: restart the attempt at once; on the
//                            result screen, try the team again).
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
const PAD_SELECT = 8;
const PAD_START = 9;
const PAD_DPAD_UP = 12;
const PAD_DPAD_DOWN = 13;
const PAD_DPAD_LEFT = 14;
const PAD_DPAD_RIGHT = 15;

const KEYS = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  jump: ['Space'],
  tackle: ['ShiftLeft', 'ShiftRight', 'KeyJ'],
  slam: ['KeyK'],
  pause: ['Escape'],
  confirm: ['Space', 'Enter', 'NumpadEnter'],
  next: ['KeyN'],
  back: ['Escape', 'Backspace'],
  restart: ['KeyR'],
};
const PRESS_ACTIONS = ['jump', 'tackle', 'slam', 'pause', 'up', 'down', 'left', 'right', 'confirm', 'next', 'back', 'restart'];
const HANDLED = new Set(Object.values(KEYS).flat());
const noPresses = () => Object.fromEntries(PRESS_ACTIONS.map((a) => [a, false]));

// Radial dead zone: inside it reads zero; outside it is rescaled so the edge of the zone is 0 and full tilt is 1.
export function applyDeadZone(x, y, deadZone) {
  const mag = Math.hypot(x, y);
  if (mag <= deadZone) return [0, 0];
  const scaled = Math.min(1, (mag - deadZone) / (1 - deadZone));
  return [(x / mag) * scaled, (y / mag) * scaled];
}

const NEUTRAL = Object.freeze({ stick: [0, 0], jump: false, tackle: false, slam: false, pause: false, up: false, down: false, left: false, right: false, confirm: false, next: false, back: false, restart: false });

export function createInput(target = globalThis.window) {
  const down = new Set();
  // Presses latched since the last take(): action -> true.
  const latched = noPresses();
  // Held state from the last poll.
  let held = noPresses();
  let move = [0, 0];
  // Raw device view from the last poll, for the Dev screen.
  let raw = { padId: null, stick: [0, 0], buttons: [], keys: [] };
  // Scripted input: a state, and how many more polls it lasts (Infinity = until cleared).
  let script = null;
  let scriptReads = 0;
  // Counts of presses delivered to sim steps, for the Dev screen.
  const delivered = Object.fromEntries(PRESS_ACTIONS.map((a) => [a, 0]));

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
    const M = feel.menuStick;
    if (script) {
      const s = script;
      stick = s.stick ?? [0, 0];
      // A fake pad: south is jump and confirm, Start is pause and next, east is slam and back, as on a real one.
      state = {
        jump: !!s.jump, tackle: !!s.tackle, slam: !!s.slam, pause: !!s.pause,
        up: !!s.up || stick[1] < -M, down: !!s.down || stick[1] > M,
        left: !!s.left || stick[0] < -M, right: !!s.right || stick[0] > M,
        confirm: !!(s.confirm || s.jump), next: !!(s.next || s.pause), back: !!(s.back || s.slam),
        restart: !!s.restart,
      };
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
        tackle: anyDown(KEYS.tackle) || btn(PAD_WEST),
        slam: anyDown(KEYS.slam) || btn(PAD_EAST),
        pause: anyDown(KEYS.pause) || btn(PAD_START),
        up: anyDown(KEYS.up) || btn(PAD_DPAD_UP) || stick[1] < -M,
        down: anyDown(KEYS.down) || btn(PAD_DPAD_DOWN) || stick[1] > M,
        left: anyDown(KEYS.left) || btn(PAD_DPAD_LEFT) || stick[0] < -M,
        right: anyDown(KEYS.right) || btn(PAD_DPAD_RIGHT) || stick[0] > M,
        confirm: anyDown(KEYS.confirm) || btn(PAD_SOUTH),
        next: anyDown(KEYS.next) || btn(PAD_START),
        back: anyDown(KEYS.back) || btn(PAD_EAST),
        restart: anyDown(KEYS.restart) || btn(PAD_SELECT),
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
      slamPressed: latched.slam,
      // (WO21) Held: holding slam on the ground charges a jump.
      slam: held.slam,
      pause: held.pause,
      pausePressed: latched.pause,
      upPressed: latched.up,
      downPressed: latched.down,
      // (WO21) The front end: change a variant or option.
      leftPressed: latched.left,
      rightPressed: latched.right,
      confirmPressed: latched.confirm,
      nextPressed: latched.next,
      backPressed: latched.back,
      restartPressed: latched.restart,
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
    // Fake a controller: { stick: [x, y], jump, tackle, slam, pause, up, down, confirm, next, back, restart }, raw like a real pad.
    // Replaces real devices.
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

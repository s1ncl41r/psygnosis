// The only file that reads the pad or keyboard. Everything else asks for game actions:
//   move  [x, y], length 0..1. x+ is right, y+ is toward the camera (stick down).
//   act   held; actPressed is true on the read where it went down.
//   pause held; pausePressed likewise.
// Scripted input (for checks) is fed as raw device state and goes through the same mapping.

import { feel } from './tuning/feel.js';

// Standard-mapping pad layout.
const PAD_AXIS_X = 0;
const PAD_AXIS_Y = 1;
const PAD_SOUTH = 0;
const PAD_START = 9;

const KEYS_LEFT = ['KeyA', 'ArrowLeft'];
const KEYS_RIGHT = ['KeyD', 'ArrowRight'];
const KEYS_UP = ['KeyW', 'ArrowUp'];
const KEYS_DOWN = ['KeyS', 'ArrowDown'];
const KEYS_ACT = ['Space'];
const KEYS_PAUSE = ['Escape'];
const HANDLED = new Set([...KEYS_LEFT, ...KEYS_RIGHT, ...KEYS_UP, ...KEYS_DOWN, ...KEYS_ACT, ...KEYS_PAUSE]);

// Radial dead zone: inside it reads zero; outside it is rescaled so the edge of the zone is 0 and full tilt is 1.
export function applyDeadZone(x, y, deadZone) {
  const mag = Math.hypot(x, y);
  if (mag <= deadZone) return [0, 0];
  const scaled = Math.min(1, (mag - deadZone) / (1 - deadZone));
  return [(x / mag) * scaled, (y / mag) * scaled];
}

export function createInput(target = globalThis.window) {
  const down = new Set();
  let script = null;
  let prevAct = false;
  let prevPause = false;

  const anyDown = (codes) => codes.some((c) => down.has(c));

  if (target) {
    target.addEventListener('keydown', (e) => {
      if (!HANDLED.has(e.code)) return;
      e.preventDefault();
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

  function readDevices() {
    if (script) {
      return {
        stick: script.stick ?? [0, 0],
        keys: [0, 0],
        act: !!script.act,
        pause: !!script.pause,
      };
    }
    const pad = readPad();
    const stick = pad ? [pad.axes[PAD_AXIS_X] ?? 0, pad.axes[PAD_AXIS_Y] ?? 0] : [0, 0];
    const keys = [
      (anyDown(KEYS_RIGHT) ? 1 : 0) - (anyDown(KEYS_LEFT) ? 1 : 0),
      (anyDown(KEYS_DOWN) ? 1 : 0) - (anyDown(KEYS_UP) ? 1 : 0),
    ];
    return {
      stick,
      keys,
      act: anyDown(KEYS_ACT) || !!pad?.buttons[PAD_SOUTH]?.pressed,
      pause: anyDown(KEYS_PAUSE) || !!pad?.buttons[PAD_START]?.pressed,
    };
  }

  return {
    // Sample devices and return game actions. Call once per frame (or once per scripted step).
    read() {
      const d = readDevices();
      let move = applyDeadZone(d.stick[0], d.stick[1], feel.stickDeadZone);
      if (move[0] === 0 && move[1] === 0 && (d.keys[0] !== 0 || d.keys[1] !== 0)) {
        const len = Math.hypot(d.keys[0], d.keys[1]);
        move = [d.keys[0] / len, d.keys[1] / len];
      }
      const actions = {
        move,
        act: d.act,
        actPressed: d.act && !prevAct,
        pause: d.pause,
        pausePressed: d.pause && !prevPause,
      };
      prevAct = d.act;
      prevPause = d.pause;
      return actions;
    },
    // Fake a controller: { stick: [x, y], act, pause }, raw like a real pad. Replaces real devices until cleared.
    feed(state) {
      script = { ...state };
    },
    clearFeed() {
      script = null;
    },
  };
}

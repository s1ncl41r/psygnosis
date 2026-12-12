// Sandbox spawn controls, usable with a mouse and shown in both modes. Each button sends a command to the sim.
import { t } from '../i18n/index.js';

const BUTTONS = [
  ['sandbox.bumper', { type: 'addDefender', kind: 'bumper' }],
  ['sandbox.grabber', { type: 'addDefender', kind: 'grabber' }],
  ['sandbox.hugger', { type: 'addDefender', kind: 'hugger' }],
  ['sandbox.leaper', { type: 'addDefender', kind: 'leaper' }], // (WO12)
  ['sandbox.spitter', { type: 'addDefender', kind: 'spitter' }], // (WO24)
  ['sandbox.splitter', { type: 'addDefender', kind: 'splitter' }],
  ['sandbox.shielder', { type: 'addDefender', kind: 'shielder' }],
  ['sandbox.swarm', { type: 'addDefender', kind: 'swarm' }],
  ['sandbox.clearDefenders', { type: 'clearDefenders' }],
  ['sandbox.blocks', { type: 'addBlocks', n: 10 }],
  ['sandbox.ball', { type: 'addProp', kind: 'ball' }],
  ['sandbox.crates', { type: 'addProp', kind: 'crates' }],
  ['sandbox.ramp', { type: 'addProp', kind: 'ramp' }],
  ['sandbox.clearProps', { type: 'clearProps' }],
  // (WO16) The next pickup in order, in front of the player.
  ['sandbox.pickup', { type: 'dropPickup' }],
  // (WO14) The giant: force an act now (still with its tell), or turn him on or off.
  ['sandbox.giantGift', { type: 'giantAct', kind: 'gift' }],
  ['sandbox.giantMeddle', { type: 'giantAct', kind: 'meddle' }],
  ['sandbox.giantSlam', { type: 'giantAct', kind: 'slam' }],
  ['sandbox.giantToggle', { type: 'giantToggle' }],
];

// bar: the footer element. send(command): queue a command for the sim. rules: the rules table (WO15: the giant's
// buttons aren't shown while he is shelved).
export function createSandboxBar(bar, send, rules) {
  const label = document.createElement('span');
  label.textContent = t('sandbox.label');
  bar.appendChild(label);
  const shown = BUTTONS.filter(([id]) => !(rules.giant.shelved && id.startsWith('sandbox.giant')));
  for (const [id, command] of shown) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = t(id);
    b.addEventListener('click', () => {
      b.blur();
      send({ ...command });
    });
    bar.appendChild(b);
  }
}

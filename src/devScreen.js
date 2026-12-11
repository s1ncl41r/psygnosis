// Dev screen (#dev): live input and player state over the running game. Developer-facing, so its labels
// live here rather than in src/i18n/en.json. Reads data it is handed; changes nothing.

const PAD_BUTTON_NAMES = [
  'south', 'east', 'west', 'north', 'LB', 'RB', 'LT', 'RT',
  'select', 'start', 'L3', 'R3', 'up', 'down', 'left', 'right', 'home',
];
// How long a "pressed" cell stays lit after a press reaches the sim, in seconds.
const FLASH = 0.25;
const STICK_PX = 140;

const CSS = `
#dev-screen { position: fixed; top: 10px; left: 10px; width: 300px; padding: 10px 12px;
  background: rgba(16,17,19,0.88); color: #d8d8d8; font: 12px/1.45 ui-monospace, Menlo, monospace;
  border: 1px solid #3a3c40; border-radius: 6px; pointer-events: none; }
#dev-screen h3 { margin: 8px 0 4px; font-size: 11px; color: #8a8d91; text-transform: uppercase; letter-spacing: .08em; }
#dev-screen h3:first-child { margin-top: 0; }
#dev-screen table { border-collapse: collapse; width: 100%; }
#dev-screen td { padding: 0 6px 0 0; white-space: nowrap; }
#dev-screen .on { color: #111; background: #e6e6e6; border-radius: 3px; padding: 0 4px; }
#dev-screen .dim { color: #666; }
#dev-screen .btns span { display: inline-block; margin: 0 4px 2px 0; padding: 0 4px; border-radius: 3px; background: #26282c; }
#dev-screen canvas { display: block; margin: 4px 0; }
`;

const fmt = (n) => (n >= 0 ? ' ' : '') + n.toFixed(3);
const on = (v, text) => `<span class="${v ? 'on' : 'dim'}">${text}</span>`;

export function createDevScreen(doc = document) {
  const style = doc.createElement('style');
  style.textContent = CSS;
  doc.head.appendChild(style);

  const root = doc.createElement('div');
  root.id = 'dev-screen';
  root.innerHTML = `
    <h3>Pad</h3><div id="dev-pad"></div>
    <h3>Stick</h3><canvas id="dev-stick" width="${STICK_PX}" height="${STICK_PX}"></canvas><div id="dev-stick-num"></div>
    <h3>Buttons</h3><div id="dev-buttons" class="btns"></div>
    <h3>Actions</h3><table id="dev-actions"></table>
    <h3>Player</h3><table id="dev-player"></table>`;
  doc.body.appendChild(root);

  const $ = (id) => root.querySelector('#' + id);
  const ctx = $('dev-stick').getContext('2d');
  const lastDelivered = { jump: 0, tackle: 0, slam: 0, pause: 0 };
  const flash = { jump: 0, tackle: 0, slam: 0, pause: 0 };

  function drawStick(d) {
    const c = STICK_PX / 2;
    const R = c - 6;
    ctx.clearRect(0, 0, STICK_PX, STICK_PX);
    ctx.strokeStyle = '#5b5e63';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(c, c, R, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(200,80,80,0.25)';
    ctx.beginPath(); ctx.arc(c, c, R * d.deadZone, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(c - R, c); ctx.lineTo(c + R, c); ctx.moveTo(c, c - R); ctx.lineTo(c, c + R); ctx.stroke();
    // Raw stick: hollow. After dead zone: filled.
    ctx.strokeStyle = '#d8d8d8';
    ctx.beginPath(); ctx.arc(c + d.rawStick[0] * R, c + d.rawStick[1] * R, 6, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#f2f2f2';
    ctx.beginPath(); ctx.arc(c + d.stick[0] * R, c + d.stick[1] * R, 4, 0, Math.PI * 2); ctx.fill();
  }

  return {
    // d: input.debug(). s: the sim snapshot. dt: frame seconds.
    update(d, s, dt) {
      for (const a of Object.keys(flash)) {
        flash[a] = Math.max(0, flash[a] - dt);
        if (d.delivered[a] !== lastDelivered[a]) flash[a] = FLASH;
        lastDelivered[a] = d.delivered[a];
      }

      $('dev-pad').textContent = d.padId ?? 'no pad (keyboard)';
      drawStick(d);
      $('dev-stick-num').innerHTML =
        `raw ${fmt(d.rawStick[0])} ${fmt(d.rawStick[1])}<br>` +
        `out ${fmt(d.stick[0])} ${fmt(d.stick[1])} &nbsp;dead zone ${d.deadZone}`;

      const btns = d.buttons.map((v, i) => on(v > 0.5, `${PAD_BUTTON_NAMES[i] ?? i} ${v.toFixed(2)}`));
      const keys = d.keys.map((k) => on(true, k));
      $('dev-buttons').innerHTML = [...btns, ...keys].join('') || '<span class="dim">none</span>';

      const row = (name, held, pressed) =>
        `<tr><td>${name}</td><td>${held === null ? '' : on(held, 'held')}</td><td>${on(pressed, 'pressed')}</td>` +
        `<td class="dim">×${d.delivered[name] ?? ''}</td></tr>`;
      $('dev-actions').innerHTML =
        `<tr><td>move</td><td colspan="3">${fmt(d.stick[0])} ${fmt(d.stick[1])}</td></tr>` +
        row('jump', d.held.jump, flash.jump > 0) +
        row('tackle', null, flash.tackle > 0) +
        row('slam', null, flash.slam > 0) +
        row('pause', d.held.pause, flash.pause > 0);

      const p = s.player;
      const cell = (k, v) => `<tr><td>${k}</td><td>${v}</td></tr>`;
      $('dev-player').innerHTML =
        cell('z', p.z.toFixed(3)) +
        cell('grounded', on(p.grounded, String(p.grounded))) +
        cell('phase', p.phase + (p.slamming ? ' + slamming' : '')) +
        cell('tackle cooldown', p.tackleCooldown.toFixed(2)) +
        cell('slam cooldown', p.slamCooldown.toFixed(2)) +
        cell('stamina', p.stamina.toFixed(1)) +
        cell('air dashes', p.airDashes + (p.airDashLeft > 0 ? ' (dashing)' : '')) +
        cell('speed', Math.hypot(p.vx, p.vy).toFixed(2)) +
        cell('tick', s.tick);
    },
  };
}

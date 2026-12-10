// The home between rounds (WO8, mode 'run'): a plain panel over the paused court. Shows the round just
// finished, health, both currencies and the shop. Controller first: up and down choose, confirm buys (or starts
// the next round from the last row), next starts the next round. Mouse works too.
// Buying is a sim command ({ type: 'buy', item }), so it stays deterministic; this panel only sends commands
// and shows what the sim says.
import { t } from '../i18n/index.js';
import { looks } from '../tuning/looks.js';

const CSS = `
#home { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 4;
  background: rgba(7,6,11,.55); }
#home .card { background: rgba(27,29,32,.96); border: 1px solid var(--line); border-radius: 6px; padding: 20px 24px;
  width: 560px; max-width: 100%; max-height: 100%; overflow: auto; box-sizing: border-box; }
#home h1 { font-size: 20px; margin: 0 0 12px; }
#home h2 { font-size: 12px; margin: 14px 0 6px; color: var(--loot); font-weight: 600; text-transform: uppercase; letter-spacing: .06em; }
#home .facts { display: grid; grid-template-columns: 1fr auto; gap: 2px 16px; font-variant-numeric: tabular-nums; }
#home .facts span:nth-child(odd) { color: var(--dim); }
#home .facts span:nth-child(even) { text-align: right; }
#home ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
#home li button { width: 100%; text-align: left; display: grid; grid-template-columns: 1fr auto; gap: 0 12px; padding: 8px 10px; }
#home li button .d { color: var(--dim); grid-column: 1; }
#home li button .p { grid-row: 1; grid-column: 2; text-align: right; font-variant-numeric: tabular-nums; }
#home li button .s { grid-column: 2; text-align: right; color: var(--dim); }
#home li button.can .s { color: var(--loot); }
#home li button.no { opacity: .55; }
#home li button.sel { border-color: var(--loot); outline: 2px solid var(--loot); outline-offset: 1px; }
#home li button.flash-ok { background: rgba(242,182,60,.22); }
#home li button.flash-no { background: rgba(239,83,80,.22); }
#home .next { margin-top: 14px; width: 100%; }
#home .next.sel { outline: 2px solid var(--loot); outline-offset: 2px; }
#home .keys { color: var(--dim); font-size: 12px; margin-top: 10px; }
`;

// onCommand(command): queue a sim command.
export function createHome(stage, onCommand) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const box = document.createElement('div');
  box.id = 'home';
  box.hidden = true;
  box.innerHTML = `<div class="card" role="dialog" aria-modal="true" aria-labelledby="homeTitle">
    <h1 id="homeTitle"></h1>
    <h2 data-t="home.round"></h2><div class="facts" data-a="round"></div>
    <div class="facts" data-a="status" style="margin-top:8px"></div>
    <h2 data-t="home.shop"></h2><ul></ul>
    <button class="solid next" type="button" tabindex="-1"></button>
    <div class="keys" data-t="home.keys"></div>
  </div>`;
  stage.appendChild(box);
  for (const el of box.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  const list = box.querySelector('ul');
  const next = box.querySelector('.next');
  next.addEventListener('click', () => {
    next.blur();
    onCommand({ type: 'nextRound' });
  });

  let W = null;
  let sel = 0;
  let items = [];
  const rows = new Map(); // item id -> button

  const facts = (node, pairs) => {
    node.innerHTML = '';
    for (const [k, v] of pairs) {
      const a = document.createElement('span');
      const b = document.createElement('span');
      a.textContent = k;
      b.textContent = String(v);
      node.append(a, b);
    }
  };

  // The item's state line: owned, can buy, need n more, health full.
  function stateOf(id) {
    const item = W.rules.shop[id];
    const n = W.run.owned[id] ?? 0;
    if (item.limit !== null && n >= item.limit) return [item.limit > 1 ? t('home.ownedCount', { n, max: item.limit }) : t('home.owned'), 'no'];
    if (id === 'patchUp' && W.hp >= W.maxHp) return [t('home.full'), 'no'];
    const have = W.run.wallet[item.currency];
    if (have < item.price) return [t('home.poor', { n: item.price - have }), 'no'];
    const count = item.limit !== null && item.limit > 1 ? ` · ${t('home.ownedCount', { n, max: item.limit })}` : '';
    return [t('home.affordable') + count, 'can'];
  }

  function render() {
    if (!W?.run) return;
    const run = W.run;
    box.querySelector('h1').textContent = t('home.title', { n: run.round });
    facts(box.querySelector('[data-a=round]'), [
      [t('home.lootEarned'), run.roundLog.loot],
      [t('home.styleEarned'), run.roundLog.style],
      [t('home.lost'), run.roundLog.lost],
    ]);
    facts(box.querySelector('[data-a=status]'), [
      [t('home.health'), t('home.healthValue', { hp: W.hp, max: W.maxHp })],
      [t('home.wallet'), t('home.walletValue', { loot: run.wallet.loot, style: run.wallet.style })],
    ]);
    items = W.rules.shop.items.slice();
    if (rows.size !== items.length) {
      list.innerHTML = '';
      rows.clear();
      for (const id of items) {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.tabIndex = -1;
        b.dataset.item = id;
        b.innerHTML = '<span class="n"></span><span class="p"></span><span class="d"></span><span class="s"></span>';
        b.addEventListener('click', () => {
          b.blur();
          sel = items.indexOf(id);
          onCommand({ type: 'buy', item: id });
        });
        li.appendChild(b);
        list.appendChild(li);
        rows.set(id, b);
      }
    }
    for (const id of items) {
      const item = W.rules.shop[id];
      const b = rows.get(id);
      const [state, cls] = stateOf(id);
      b.querySelector('.n').textContent = t(`shop.${id}.name`);
      b.querySelector('.d').textContent = t(`shop.${id}.desc`);
      b.querySelector('.p').textContent = t('home.price', { n: item.price, currency: t('currency.' + item.currency) });
      b.querySelector('.s').textContent = state;
      b.className = cls;
      b.dataset.state = cls;
    }
    next.textContent = t('home.next', { n: run.round + 1 });
    highlight();
  }

  // The last row (index items.length) is the next-round button.
  function highlight() {
    items.forEach((id, i) => rows.get(id).classList.toggle('sel', i === sel));
    next.classList.toggle('sel', sel === items.length);
  }

  function flash(id, ok) {
    const b = rows.get(id);
    if (!b) return;
    b.classList.add(ok ? 'flash-ok' : 'flash-no');
    b.querySelector('.s').textContent = t(ok ? 'home.bought' : 'home.denied');
    // render() resets the row's classes and state line.
    setTimeout(render, looks.homeFlashMs);
  }

  return {
    get open() {
      return !box.hidden;
    },
    show(world) {
      W = world;
      sel = 0;
      box.hidden = false;
      render();
    },
    hide() {
      box.hidden = true;
    },
    // Sim events while open: a purchase (or a refused one) updates the panel and flashes the item.
    onEvents(events) {
      if (box.hidden) return;
      for (const e of events) {
        if (e.type === 'bought') {
          render();
          flash(e.item, true);
        } else if (e.type === 'denied' && e.action === 'buy') {
          flash(e.item, false);
        }
      }
    },
    // This step's input actions (src/input.js), while open.
    onActions(a) {
      if (box.hidden) return;
      const last = items.length;
      if (a.upPressed) sel = (sel + last) % (last + 1);
      if (a.downPressed) sel = (sel + 1) % (last + 1);
      if (a.upPressed || a.downPressed) highlight();
      if (a.nextPressed) onCommand({ type: 'nextRound' });
      else if (a.confirmPressed) onCommand(sel === last ? { type: 'nextRound' } : { type: 'buy', item: items[sel] });
    },
    // Which row is chosen (for checks): an item id, or 'next'.
    get selected() {
      return sel === items.length ? 'next' : items[sel];
    },
  };
}

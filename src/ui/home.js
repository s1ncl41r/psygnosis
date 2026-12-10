// The home between rounds (WO8, mode 'run'): a plain panel over the paused court. Shows the round just
// finished, health and both currencies, and (WO9) a draft rather than a catalogue:
//   - a warning about the twist coming next round, if one is, with the twists already in force;
//   - Picks: this visit's drawn items (gone next round if not bought), then the Reroll row;
//   - Always here: Patch up, whose price rises each time it is bought;
//   - the Start round button.
// Controller first: up and down choose, confirm buys (or rerolls, or starts the next round from the last row),
// next starts the next round. Mouse works too. Buying and rerolling are sim commands ({ type: 'buy', item },
// { type: 'reroll' }), so they stay deterministic; this panel only sends commands and shows what the sim says.
import { t } from '../i18n/index.js';
import { looks } from '../tuning/looks.js';
import { ownedCount, priceOf, rerollPrice } from '../sim/owned.js';

const CSS = `
#home { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 4;
  background: rgba(7,6,11,.55); }
#home .card { background: rgba(27,29,32,.96); border: 1px solid var(--line); border-radius: 6px; padding: 20px 24px;
  width: 560px; max-width: 100%; max-height: 100%; overflow: auto; box-sizing: border-box; }
#home h1 { font-size: 20px; margin: 0 0 12px; }
#home h2 { font-size: 12px; margin: 14px 0 6px; color: var(--loot); font-weight: 600; text-transform: uppercase; letter-spacing: .06em; }
#home h2 small { color: var(--dim); text-transform: none; letter-spacing: 0; font-weight: 400; margin-left: 8px; }
#home .facts { display: grid; grid-template-columns: 1fr auto; gap: 2px 16px; font-variant-numeric: tabular-nums; }
#home .facts span:nth-child(odd) { color: var(--dim); }
#home .facts span:nth-child(even) { text-align: right; }
#home .twist { margin-top: 12px; border: 1px solid var(--danger); border-radius: 4px; padding: 8px 10px; }
#home .twist h2 { color: var(--danger); margin: 0 0 4px; }
#home .twist .on { color: var(--dim); font-size: 12px; margin-top: 4px; }
#home ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
#home li button { width: 100%; text-align: left; display: grid; grid-template-columns: 1fr auto; gap: 0 12px; padding: 8px 10px; }
#home li button .d { color: var(--dim); grid-column: 1; }
#home li button .p { grid-row: 1; grid-column: 2; text-align: right; font-variant-numeric: tabular-nums; }
#home li button .s { grid-column: 2; text-align: right; color: var(--dim); }
#home li button.can .s { color: var(--loot); }
#home li button.no { opacity: .55; }
#home li button.reroll { border-style: dashed; }
#home li button.sel { border-color: var(--loot); outline: 2px solid var(--loot); outline-offset: 1px; }
#home li button.flash-ok { background: rgba(242,182,60,.22); }
#home li button.flash-no { background: rgba(239,83,80,.22); }
#home .empty { color: var(--dim); padding: 4px 0; }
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
    <div class="twist" data-a="twist" hidden><h2 data-t="home.twist"></h2><div data-a="twistText"></div><div class="on" data-a="twistsOn"></div></div>
    <h2><span data-t="home.picks"></span><small data-t="home.picksNote"></small></h2>
    <ul data-a="picks"></ul>
    <h2 data-t="home.always"></h2>
    <ul data-a="always"></ul>
    <button class="solid next" type="button" tabindex="-1"></button>
    <div class="keys" data-t="home.keys"></div>
  </div>`;
  stage.appendChild(box);
  for (const el of box.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  const $a = (name) => box.querySelector(`[data-a=${name}]`);
  const next = box.querySelector('.next');
  next.addEventListener('click', () => {
    next.blur();
    onCommand({ type: 'nextRound' });
  });

  let W = null;
  let sel = 0;
  // The selectable rows, in order: { kind: 'item', id } | { kind: 'reroll' } | { kind: 'next' }.
  let rows = [];
  const buttons = new Map(); // row key -> button
  const keyOf = (row) => (row.kind === 'item' ? row.id : row.kind);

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

  // An item's state line and class: bought this visit, owned (at its limit), health full, need n more, can buy.
  function stateOf(id) {
    const item = W.rules.shop[id];
    const run = W.run;
    const n = ownedCount(W, id);
    const counted = item.limit !== null && item.limit > 1 ? ` · ${t('home.ownedCount', { n, max: item.limit })}` : '';
    if (run.taken.includes(id)) return [t('home.taken') + counted, 'no'];
    if (item.limit !== null && n >= item.limit) return [item.limit > 1 ? t('home.ownedCount', { n, max: item.limit }) : t('home.owned'), 'no'];
    if (id === 'patchUp' && W.hp >= W.maxHp) return [t('home.full'), 'no'];
    const have = run.wallet[item.currency];
    const price = priceOf(W, id);
    if (have < price) return [t('home.poor', { n: price - have }), 'no'];
    return [t('home.affordable') + counted, 'can'];
  }

  function button(row, onClick) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.tabIndex = -1;
    b.dataset.row = keyOf(row);
    b.innerHTML = '<span class="n"></span><span class="p"></span><span class="d"></span><span class="s"></span>';
    b.addEventListener('click', () => {
      b.blur();
      sel = rows.findIndex((r) => keyOf(r) === keyOf(row));
      onClick();
    });
    li.appendChild(b);
    buttons.set(keyOf(row), b);
    return li;
  }

  function fillItem(b, id) {
    const item = W.rules.shop[id];
    const [state, cls] = stateOf(id);
    b.querySelector('.n').textContent = t(`shop.${id}.name`);
    b.querySelector('.d').textContent = t(`shop.${id}.desc`);
    b.querySelector('.p').textContent = t('home.price', { n: priceOf(W, id), currency: t('currency.' + item.currency) });
    b.querySelector('.s').textContent = state;
    b.className = cls;
    b.dataset.state = cls;
  }

  function fillReroll(b) {
    const D = W.rules.shop.draft;
    const price = rerollPrice(W);
    const have = W.run.wallet[D.rerollCurrency];
    const can = have >= price;
    b.querySelector('.n').textContent = t('home.reroll');
    b.querySelector('.d').textContent = t('home.rerollDesc');
    b.querySelector('.p').textContent = t('home.price', { n: price, currency: t('currency.' + D.rerollCurrency) });
    b.querySelector('.s').textContent = can ? t('home.affordable') : t('home.poor', { n: price - have });
    b.className = 'reroll ' + (can ? 'can' : 'no');
    b.dataset.state = can ? 'can' : 'no';
  }

  function render() {
    if (!W?.run) return;
    const run = W.run;
    const S = W.rules.shop;
    box.querySelector('h1').textContent = t('home.title', { n: run.round });
    facts($a('round'), [
      [t('home.lootEarned'), run.roundLog.loot],
      [t('home.styleEarned'), run.roundLog.style],
      [t('home.lost'), run.roundLog.lost],
    ]);
    facts($a('status'), [
      [t('home.health'), t('home.healthValue', { hp: W.hp, max: W.maxHp })],
      [t('home.wallet'), t('home.walletValue', { loot: run.wallet.loot, style: run.wallet.style })],
    ]);
    // The twist coming next round, and those already in force.
    $a('twist').hidden = !run.nextTwist;
    if (run.nextTwist) {
      $a('twistText').innerHTML = `<b>${t(`twist.${run.nextTwist}.name`)}</b>: ${t(`twist.${run.nextTwist}.desc`)}`;
      $a('twistsOn').textContent = run.twists.length ? t('home.twistsOn', { list: run.twists.map((id) => t(`twist.${id}.name`)).join(', ') }) : '';
    }

    rows = [
      ...run.offer.map((id) => ({ kind: 'item', id })),
      { kind: 'reroll' },
      { kind: 'item', id: S.draft.fixed },
      { kind: 'next' },
    ];
    buttons.clear();
    const picks = $a('picks');
    picks.innerHTML = '';
    if (!run.offer.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = t('home.none');
      picks.appendChild(li);
    }
    for (const id of run.offer) picks.appendChild(button({ kind: 'item', id }, () => onCommand({ type: 'buy', item: id })));
    picks.appendChild(button({ kind: 'reroll' }, () => onCommand({ type: 'reroll' })));
    const always = $a('always');
    always.innerHTML = '';
    always.appendChild(button({ kind: 'item', id: S.draft.fixed }, () => onCommand({ type: 'buy', item: S.draft.fixed })));
    for (const id of [...run.offer, S.draft.fixed]) fillItem(buttons.get(id), id);
    fillReroll(buttons.get('reroll'));
    buttons.set('next', next);
    next.textContent = t('home.next', { n: run.round + 1 });
    sel = Math.min(sel, rows.length - 1);
    highlight();
  }

  function highlight() {
    rows.forEach((row, i) => buttons.get(keyOf(row))?.classList.toggle('sel', i === sel));
  }

  function flash(key, ok, text) {
    const b = buttons.get(key);
    if (!b || b === next) return;
    b.classList.add(ok ? 'flash-ok' : 'flash-no');
    b.querySelector('.s').textContent = text;
    // render() rebuilds the rows and their state lines.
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
    // Sim events while open: a purchase or a reroll (or a refused one) updates the panel and flashes the row.
    onEvents(events) {
      if (box.hidden) return;
      for (const e of events) {
        if (e.type === 'bought') {
          render();
          flash(e.item, true, t('home.bought'));
        } else if (e.type === 'rerolled') {
          render();
          flash('reroll', true, t('home.rerolled'));
        } else if (e.type === 'denied' && e.action === 'buy') {
          flash(e.item, false, t('home.denied'));
        } else if (e.type === 'denied' && e.action === 'reroll') {
          flash('reroll', false, t('home.denied'));
        }
      }
    },
    // This step's input actions (src/input.js), while open.
    onActions(a) {
      if (box.hidden) return;
      const n = rows.length;
      if (a.upPressed) sel = (sel + n - 1) % n;
      if (a.downPressed) sel = (sel + 1) % n;
      if (a.upPressed || a.downPressed) highlight();
      if (a.nextPressed) {
        onCommand({ type: 'nextRound' });
        return;
      }
      if (!a.confirmPressed) return;
      const row = rows[sel];
      if (row.kind === 'next') onCommand({ type: 'nextRound' });
      else if (row.kind === 'reroll') onCommand({ type: 'reroll' });
      else onCommand({ type: 'buy', item: row.id });
    },
    // Which row is chosen (for checks): an item id, 'reroll' or 'next'; and every row in order.
    get selected() {
      return rows[sel] ? keyOf(rows[sel]) : null;
    },
    get rows() {
      return rows.map(keyOf);
    },
  };
}

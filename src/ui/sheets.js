/* Slide-up sheets over the town: one at a time, with a dimmed backdrop that closes it when tapped.
     Goods: what the town has in stock, what each good sells for now, and a Sell On or Off switch per good.
     Research: the town's research items, their next level's price and wait, and the one running.
     Perks: the town's charter (deeds it would pay now, what earns the next one, Sign), the deeds held, the perk pairs.
     Menu: Graphics, Volume (the Music and Sound sliders), Install, save slots, copying the save out and loading one in, the help cards, the title screen.
   Every word here follows the owner's writing rule (PLAN.md): plain, short, no colons or semicolons. */
import { GOODS } from '../data/goods.js';
import { BUILDINGS } from '../data/buildings.js';
import { saturation, eventFactor, boomNow, sellMode, setSellMode, SELL_MODES } from '../core/market.js';
import { explainPrice } from '../core/explain.js';
import { goodStall, stallWords } from '../core/stall.js';
import { explainBox, unitText } from './explain.js';
import { encode } from '../core/save.js';
import { loadGame } from '../core/setup.js';
import { SLOTS, activeSlot, slotSummary, importText, clearSave, backupSave } from './storage.js';
import { conventionOffered, callConvention, legacyFor, legacyHeld, legacyMul, legacyDeedMul, nextLegacyDeeds } from '../core/convention.js';
import { CONVENTION } from '../data/convention.js';
import { badgeCount, badgeRows, badgeTally, badgeLine, badgeFirstOpen } from '../core/badges.js';
import { BADGE } from '../data/badges.js';
import { installButton } from './install.js';
import { checkUpdates } from './update.js';
import { GAME_VERSION } from '../version.js';
import { versionWords } from './title.js';
import { setStock, RESERVE } from '../core/defense.js';
import { setSwitch } from './switch.js';
import { motion, setMotion } from '../render/motion.js';
import { fmt, fmtLive, ago, goodsLine, levelsDone, priceNote, priceLabel, haveWords, priceOver, MODE_LINES, MODE_WORDS, modePic, modeState, boomClock, each } from './format.js';
import { RESEARCH } from '../data/research.js';
import { itemsOf, researchLevel, researchCost, researchTime, researchBlock, startResearch, queueResearch, researchOpen, labsRunning } from '../core/research.js';
import { PERKS, DEEDS } from '../data/perks.js';
import { deedParts, nextDeed, signCharter, pickPerk, perkState, charterOffered, waveDeedsAt } from '../core/charter.js';
import { isOutpost } from '../core/economy.js';
import { TOWNS } from '../data/towns/index.js';
import { canFound, foundTown, nextTowns, deedsOf, nodesHeld, foundRule } from '../core/empire.js';
import { LEGACY_PERKS, LEGACY_PERK } from '../data/legacy.js';
import { nodePrice, nodesTotal, nodesCount, nodeExample } from '../core/tree.js';
import { legacyState, pickLegacy, legacyDeedsPick, legacyPickDeeds, foundExample } from '../core/legacy.js';
import { capitalNext, canFoundCapital } from '../core/capital.js';
import { held, sellPrice } from '../core/stocks.js';
import { LOCKED_WORD } from './state.js';
import { autoOpen, autoOf, setAuto, retryState, retryUps, towerBlock, towerEvery, nextTowerUp, nextResearch, foremenOf, foremenWorking, setForemen } from '../core/automation.js';
import { PATH_LEVEL, TOWERS } from '../data/towers.js';
import { INSTITUTION, INSTITUTIONS } from '../data/institutions.js';
import { AUTO, RETRY_NAME } from '../data/automation.js';
import { ARMS } from '../data/arms.js';
import { armsBlock, armsLoss, callToArms, militia, armsWait } from '../core/arms.js';
import { upsCount } from '../core/goals.js';
import { bossName } from './lost.js';
const upFirst = s => s[0].toUpperCase() + s.slice(1);
import { ordersOf, takeOrder, giveUpOrder } from '../core/orders.js';
import { ORDERS } from '../data/orders.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const btn = (text, cls = 'btn small', id) => { const b = el('button', cls, text); if (id) b.id = id; return b; };
const TOWN_NAMES = Object.fromEntries(Object.entries(TOWNS).map(([id, t]) => [id, t.short || t.name]));

/* A sheet: build(body) fills it; frame(dt) (optional, returned by build) runs while it is open. A frame function may
   carry .sync, called by sync() right after the play screen repaints its top bar and goods strip, so a sheet that
   shows the same numbers repaints in that frame (review of 2026.11.19-7: Goods read 46 copper ore beside the strip's 45). */
/* A good's price now, one row in the words the closed row uses ("Under 1 coin each") with an arrow the way the price
   has moved, and its causes folded behind a tap on it, as a rate's parts are (clarity fix 8x: "Down 99%" over "Up 60%"
   over "Under 1 coin each" read as boom and bust at once, flagged twice, so the control changed and not the words).
   Unfolded, the causes sit over it and it stays their sum at the foot (clarity fix 8t: with the sum above the rows,
   "Demand high, Up 60%" over a crashed price read as two prices). s: the price against its usual one. */
export const PAYS_NOW = 'Pays';
export const paysWay = s => (s > 1.05 ? 'up' : s < .95 ? 'down' : '');
/* A good's price in one form on its row, folded or not, open or closed: "Pays 2 coins each", "Pays under 1 coin each"
   (clarity fix 8aa: the open row read "Pays now · Under 1 coin each" while a closed one read "Pays 2 coins each"). */
export const paysLine = pl => PAYS_NOW + ' ' + pl[0].toLowerCase() + pl.slice(1);
/* Which way a cause moves a price, one arrow, a picture in place of a percent (clarity fix 8aa: "Sold a lot
   lately Down 99%" over "Demand low Down 55%" were two percents a 12-year-old cannot add, after four wordings of these
   rows, so by the twice-flagged rule the control changed). The words are its label, read aloud and on a hover, and say how
   much. One arrow, never two or three: the fresh-eyes read of the first try found three arrows beside the one by the
   good's name and in the goods strip, and the open row ran wider than the sheet. */
export function moveArrows(m) {
  const up = m > 1, d = up ? m - 1 : 1 - m, n = d < .02 ? 0 : d < .25 ? 1 : d < .6 ? 2 : 3;
  const words = !n ? '' : (up ? ['Pays a little more', 'Pays more', 'Pays much more'] : ['Pays a little less', 'Pays less', 'Pays much less'])[n - 1];
  return { way: n ? (up ? 'up' : 'down') : '', n, words };
}
/* The word beside a price's arrow on a good's row (clarity fix 8ak: a red arrow alone in a dark box read as nothing),
   the arrows of the causes keep none. */
/* Up and Down, the words the sell modes ("Unless down", "When up") and the boom line ("Price up") use since clarity
   fix 8i: High and Low here were a second name for one thing (clarity fix 8as). */
export const WAY_WORDS = { up: 'Up', down: 'Down' };
export function arrowsEl(m, word = false) {
  const a = moveArrows(m), box = el('span', 'arrows' + (a.way ? ' ' + a.way : ''));
  box.setAttribute('role', 'img'); box.setAttribute('aria-label', a.words); box.title = a.words; box.hidden = !a.n;
  if (a.n) box.append(el('i', 'paysway ' + a.way));
  if (a.n && word) box.append(el('small', 'wayword', WAY_WORDS[a.way]));
  return box;
}
function paysBox(ex, words, s, unfolded, toggle) {
  const box = el('div', 'explain why');
  // unfolded: the usual price, then each cause with its arrows and, for a boom or bust, its time left under its name
  if (unfolded) for (const x of ex.rows) {
    const row = el('div', 'paycause'), name = el('span', null, x.label);
    if (x.clock) name.append(' ', el('small', 'payclock', x.clock));
    // the usual price in the form the sum at the foot takes, "1 coin each" over "Pays under 1 coin each" (clarity fix 8ap:
    // "Usual price 1 coin" over it read as two kinds of number)
    row.append(name, x.base !== undefined ? el('b', null, x.base >= .95 ? each(x.base) : unitText(ex.unit, x.base)) : arrowsEl(x.mul)); box.append(row);
  }
  const r = el('button', 'total paysrow');
  r.type = 'button'; r.setAttribute('aria-expanded', String(!!unfolded));
  r.append(el('span', null, paysLine(words)), arrowsEl(s, !unfolded)); box.append(r);
  box.classList.add('paysbox'); if (!unfolded) box.classList.add('folded');
  r.addEventListener('click', e => { e.stopPropagation(); toggle(); });
  return box;
}
export function createSheets(root, { onOpen = () => {} } = {}) {
  const back = el('div', 'scrim'); back.hidden = true;
  const sheet = el('section', 'sheet'); sheet.id = 'sheet'; sheet.hidden = true; sheet.setAttribute('role', 'dialog');
  const head = el('div', 'sheethead'), title = el('h2'), x = btn('Close', 'btn small', 'sheetClose');
  head.append(title, x);
  const body = el('div', 'sheetbody');
  sheet.append(head, body);
  root.append(back, sheet);
  let cur = null;
  const api = {
    get current() { return cur ? cur.id : null; },
    /* name: the title, or a function giving it, kept up while the sheet is open (clarity fix 8i: the raiders card kept
       "Wave 3" while the bar beside it read "Wave 4", since its title was set once as it opened). */
    open(id, name, build) {
      onOpen();
      body.classList.remove('picking');
      cur = { id, tick: null, name: typeof name === 'function' ? name : null }; sheet.dataset.id = id; title.textContent = cur.name ? cur.name() : name; body.replaceChildren(); body.scrollTop = 0;
      cur.tick = build(body) || null;
      back.hidden = false; sheet.hidden = false;
    },
    // the body is shared by every sheet: a Goods sheet closed with a picker open leaves no picking state behind, which
    // since clarity fix 8ap hides all but the picked good
    close() { cur = null; sheet.hidden = true; back.hidden = true; body.replaceChildren(); body.classList.remove('picking'); },
    frame(dt) {
      if (cur && cur.tick) cur.tick(dt);
      if (cur && cur.name) { const n = cur.name(); if (title.textContent !== n) title.textContent = n; }
      if (cur) moreBelow();
    },
    sync() { if (cur && cur.tick && cur.tick.sync) cur.tick.sync(); },
  };
  /* A sheet with more below its edge darkens its foot, so a row cut there reads as more to scroll to (reviews of
     2026.11.23-9 and -11: the Rail Office's price and the Vault sheet's raider list cut at the edge in landscape, with
     only a thin scrollbar to say there was more). Gone once scrolled to the end. */
  const moreBelow = () => { const m = body.scrollHeight - body.scrollTop - body.clientHeight > 4; if (body.classList.contains('more') !== m) body.classList.toggle('more', m); };
  body.addEventListener('scroll', moreBelow, { passive: true });
  x.addEventListener('click', api.close); back.addEventListener('click', api.close);
  return api;
}

/* Where a good's price stands against its full price, in one word for the end of its bar. */
/* A good's price row on the Goods sheet: [the price, how high it stands]. A price under 1 coin that is down says it
   once, by the price (review of 2026.11.22-12: "Under 1 coin each" beside "Down 99%"). */
/* A Goods row's price and how far it has moved. At its usual price the row says nothing more (review of 2026.11.23-9:
   "Full price" alone at the row's edge read as a label for nothing); the price bar in its breakdown still ends in it. */
export const priceRow = (price, s) => { const pl = priceLabel(price), pw = priceWord(s); return [pl, pw === 'Full price' || (price > 0 && price < .95 && pw.startsWith('Down')) ? '' : pw]; };
export const priceWord = s => (s > 1.05 ? 'Up ' + Math.min(99, Math.round((s - 1) * 100)) + '%' : s >= .95 ? 'Full price' : 'Down ' + Math.min(99, Math.max(5, Math.round((1 - s) * 100))) + '%'); // review of 2026.11.20-10: "1% of best" did not say best of what // review of 2026.11.20-9: "High price" beside "Under 1 coin each" read as an absolute price, a share of the good's own best price does not // review of 2026.11.20-8: "Top" and "High" alone gave no meaning // price: one unit's; almost 0 is said once, by the price at the bar's front (review of 2026.11.20-7: "Almost 0" sat where Top sits)

/* The Save for towers switch's state: how many upgrades of every tower it saves goods for, "2 upgrades" or "4 upgrades". */
export const stockWords = town => RESERVE.levels * (town.stock === 'lots' ? RESERVE.lots : 1) + ' upgrades'; // "Each tower keeps goods for · 2 upgrades", one sentence (review of 2026.11.20-14: "2 levels each" was unclear) // "Keep for towers · 2 levels each": for every tower (review of 2026.11.20-13: "Next 2 levels" did not say of what)
/* Its label: the same words as each building's "Keep 84 timber for towers", so the two read as one idea, how much and
   which goods (review of 2026.11.20-8: "Save for towers" looked like a second control for the same thing). */
/* Review of 2026.11.20-15: "Each tower keeps goods for" read as a time span, its pill did not look tappable, and the
   building cards called the same idea Keep for towers. Now one name, Save for towers, and two plain buttons. */
export const STOCK_LABEL = 'Stock for towers';
/* The owner's own words for the two choices (2026-11-19, "Stock for towers: Normal / Lots"): the counts of upgrades
   were read five times and flagged again as "Save for towers · 2 upgrades" (review of 2026.11.23-9), so by the
   twice-flagged rule the numbers leave the buttons; each row's "for towers" count shows what is kept. */
/* Each choice also says what it keeps, one short sentence under its name, as the sell modes do (clarity fix 8d: Normal and
   Lots said nothing of what they keep, and the same idea on the building cards was flagged before, so the control
   changed from two bare words to two choices with their effect). */
export const STOCK_CHOICES = [['normal', 'Normal'], ['lots', 'Lots']];
export const stockLine = k => 'Keeps goods for ' + RESERVE.levels * (k === 'lots' ? RESERVE.lots : 1) + ' upgrades of every tower.'; // review of 2026.11.20-9: the building cards' switch says which good ("Keep timber for towers"), this one how much

/* Town orders on the Goods sheet (src/core/orders.js): the town's reputation, the order running with how much is sent and
   the time left, and the offers with Take. Taking another while one runs, or Give up, takes two taps, since it costs
   reputation. Rows are built once for each set of orders (sig) and only their words and bars change after that. */
export const orderName = o => fmt(o.need) + ' ' + GOODS[o.good].name.toLowerCase();
export const orderDone = (e, here) => GOODS[e.good].name + ' order filled' + (here ? '' : ' in ' + (TOWN_NAMES[e.town] || e.town)) + '. You got ' + fmt(e.coins) + ' coins.';
export const orderMissed = (e, here) => (e.gaveUp ? 'You gave up the ' : 'The ') + GOODS[e.good].name.toLowerCase() + ' order' + (here ? '' : ' in ' + (TOWN_NAMES[e.town] || e.town)) + (e.gaveUp ? '.' : ' ran out of time.') + ' Reputation is now ' + e.rep + '.';
const repAsk = 'Lose ' + ORDERS.miss + ' reputation?';
/* What the reputation does, under its bar (clarity fix 8j: "Reputation 64 of 100" was never explained where it shows). */
export function repLine(rep) {
  const pct = Math.round(100 * ORDERS.repPay * rep / ORDERS.max);
  const pays = pct >= 1 ? 'Orders pay ' + pct + '% more.' : 'Fill orders to raise it.';
  return pays + ' ' + (rep >= ORDERS.rushAt ? 'Rush orders come too.' : 'Rush orders come at ' + ORDERS.rushAt + '.');
}
export function ordersPanel(game, town) {
  const st = ordersOf(game, town);
  if (!st) return null;
  const box = el('div', 'orders'); box.id = 'orders';
  const live = [];
  box.append(el('h3', '', 'Orders'));
  const rep = el('div', 'option static'), repTxt = el('div'), repN = el('b'), bar = el('i', 'depth'), fill = el('i'), rush = el('small');
  const mark = el('i', 'mark'); mark.style.left = Math.round(100 * ORDERS.rushAt / ORDERS.max) + '%'; bar.append(fill, mark); repTxt.append(repN, bar, rush); rep.append(repTxt); box.append(rep); rep.id = 'orderRep'; // a mark where rush orders start (review of 2026.11.22-4)
  live.push(() => {
    setText(repN, 'Reputation ' + Math.round(st.rep) + ' of ' + ORDERS.max);
    const w = Math.round(100 * st.rep / ORDERS.max) + '%'; if (fill.style.width !== w) fill.style.width = w;
    setText(rush, repLine(st.rep)); // what a rush order is (review of 2026.11.23-6: "Rush orders are open")
  });
  const a = st.active;
  if (a) {
    const row = el('div', 'option running'), txt = el('div'), head = el('div', 'gnamerow'), name = el('b', '', orderName(a)), left = el('small', 'oleft');
    head.append(name, left); left.id = 'orderLeft';
    const got = el('small'), b2 = el('i', 'depth'), f2 = el('i'); b2.append(f2);
    txt.append(head, el('span', '', 'Pays ' + fmt(a.coins) + ' coins'), got, b2);
    const drop = btn('Give up'); drop.id = 'orderDrop';
    confirmTap(drop, repAsk, () => { giveUpOrder(game, town); });
    row.append(txt, drop); box.append(row); row.id = 'orderRun';
    live.push(() => {
      setText(got, 'Sent ' + fmt(Math.floor(a.got)) + ' so far');
      const w = Math.round(100 * Math.min(1, a.got / a.need)) + '%'; if (f2.style.width !== w) f2.style.width = w;
      setText(left, clock(a.left) + ' left');
    });
  }
  const list = el('div', 'goods research');
  if (!st.offers.length) list.append(el('p', 'uses', 'No new orders right now.'));
  for (const o of st.offers) {
    const row = el('div', 'option'), txt = el('div'), name = el('b');
    if (o.rush) name.append(el('i', 'lbl', 'Rush'));
    name.append(document.createTextNode(orderName(o)));
    txt.append(name, el('span', '', 'Pays ' + fmt(o.coins) + ' coins'), el('small', '', 'Deliver in ' + span(o.time)));
    const take = btn(a ? 'Take instead' : 'Take', 'btn small build'); take.dataset.order = o.id;
    const go = () => { takeOrder(game, town, o.id); };
    if (a) confirmTap(take, repAsk, go); else take.addEventListener('click', go);
    row.append(txt, take); list.append(row);
  }
  box.append(list);
  const paint = () => { for (const fn of live) fn(); };
  paint();
  return { el: box, paint, sig: () => (st.active ? st.active.id : 0) + '|' + st.offers.map(o => o.id).join(',') };
}

/* The Goods sheet. A good shows once its building is built. */
export function goodsSheet(game, town, focus = null) {
  return body => {
    const list = el('div', 'goods'), rows = {}, open = {}, whySig = {}, picking = {}, parts = {};
    if (focus) open[focus] = true; // tapped on the goods strip: that good opens with its price explained
    // one switch for the whole town (owner, 2026-11-19: keep more for towers, with no tuning good by good)
    // no line under it: each good's row says how many it keeps, and Lots doubles them there (review of 2026.11.20-3:
    // "Enough for 2 more levels on every tower and 2 new towers." read as a system explained)
    const stockRow = el('div', 'row stockrow'), seg = el('div', 'seg'); seg.id = 'stockTowers';
    const segBtns = STOCK_CHOICES.map(([k, words]) => { const b = btn('', 'btn small stockpick'); b.replaceChildren(el('b', null, words), el('small', null, stockLine(k))); b.dataset.stock = k; b.addEventListener('click', () => { setStock(town, k); paintStock(); paint(); }); return b; });
    const paintStock = () => { const cur = town.stock === 'lots' ? 'lots' : 'normal'; for (const b of segBtns) { const on = b.dataset.stock === cur; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } };
    seg.append(...segBtns); paintStock(); seg.classList.add('stockseg'); stockRow.append(el('span', 'seglabel', STOCK_LABEL), seg);
    if (town.towers && town.def && town.def.board) body.append(stockRow);
    // town orders, once they are open here, above the goods (src/core/orders.js)
    const ordersBox = el('div'); let op = null, osig = '';
    const orders = () => { const p = ordersPanel(game, town); op = p; osig = p ? p.sig() : ''; ordersBox.replaceChildren(...(p ? [p.el] : [])); };
    orders();
    body.append(ordersBox, list); // no how-it-works line (review of 2026.11.19-11): the bar under each good shows how far its price fell
    // a tapped good stays whole in view, below the pinned Save for towers row (review of 2026.11.20-6: the tap left
    // Timber's name under it)
    // end: the last box that should show with it (the sell picker under its row), so the row's name stays above it
    const inView = (row, end = row) => {
      if (!row.isConnected) return;
      const b = body.getBoundingClientRect(), r = { top: row.getBoundingClientRect().top, bottom: end.getBoundingClientRect().bottom }, top = (stockRow.isConnected && getComputedStyle(stockRow).position === 'sticky' ? stockRow.getBoundingClientRect().bottom : b.top) + 4;
      // the picker ends above the 30 px fade at the sheet's foot (.sheetbody.more), so its last mode reads whole
      const foot = end === row ? 4 : 32;
      // the sell picker shows whole, every mode on screen, even when its good's row then slides under the pinned switch
      // (clarity fix 8aa: Off sat cut under the sheet's fade, with the row's name kept whole above it; a row 2 px under
      // the switch took the scroll-up branch first, so the picker was never placed)
      if (end !== row && r.bottom > b.bottom - foot) body.scrollTop += Math.min(r.bottom - b.bottom + foot, end.getBoundingClientRect().top - top);
      else if (r.top < top) body.scrollTop -= top - r.top;
      else if (r.bottom > b.bottom - foot) body.scrollTop += Math.min(r.bottom - b.bottom + foot, r.top - top);
      requestAnimationFrame(() => wholeTop(end));
    };
    /* No row stops half under the pinned Stock for towers box (clarity fix 8ak: at the list's end the row above the tapped
       good showed with its name under the box and its Sell spare cut): the row there shows whole if the kept one (keep,
       the tapped good or its picker) still fits above the foot, else it goes under the box whole. */
    const wholeTop = keep => {
      if (!stockRow.isConnected || getComputedStyle(stockRow).position !== 'sticky') return;
      const top = stockRow.getBoundingClientRect().bottom, b = body.getBoundingClientRect();
      const cut = [...list.children].find(n => n.getClientRects().length && n.getBoundingClientRect().bottom > top + 3);
      if (!cut) return;
      const r = cut.getBoundingClientRect();
      if (r.top >= top - 3) return;
      const up = top - r.top + 4, k = keep && keep.isConnected ? keep.getBoundingClientRect() : null;
      if (!k || k.bottom + up <= b.bottom - 4) body.scrollTop -= up;
      else body.scrollTop += r.bottom - top + 2;
    };
    const shown = () => Object.entries(BUILDINGS).filter(([id, b]) => b.town === town.id && town.level(id) > 0 && !GOODS[b.makes].grid).map(([, b]) => b.makes);
    // goods shipped in from another town: what is in stock, and where it comes from (never sold here)
    const shipped = () => ((town.def && town.def.imports) || []).filter(g => (town.shipped || {})[g] > 0);
    let sig = '';
    const build = () => {
      const goods = shown(); sig = goods.join() + '|' + shipped().join();
      list.replaceChildren();
      if (!goods.length) list.append(el('p', 'uses', 'Build a Lumber Camp to make your first good.'));
      for (const g of goods) {
        const row = el('div', 'option good'), txt = el('div', 'tapwhy'), name = el('b', null, GOODS[g].name), line = el('span', 'stockline'), line2 = el('span', 'stockline'), why = el('div', 'gwhy');
        // the bar says what it is (review of 2026.11.19-12) and where it stands in a word (review of 2026.11.20-2: no scale)
        const level = el('small', 'pword'), plabel = el('small', 'plabel', 'Price'), barRow = el('span', 'depthrow'); barRow.append(plabel, level); const head = el('div', 'gnamerow'); head.append(name); // no bar: it had no label and said what the word says (review of 2026.11.20-15)
        // a stalled workshop's good says what it waits for (clarity fix 6)
        const wait = el('small', 'warn waitline'); wait.hidden = true;
        // no arrow beside the name: a boom or bust showed its way three times, by the name, on the price row with its word
        // and in the open rows (clarity fix 8ap), so the price row says which way and the open rows say why and how long
        txt.append(head, line, line2, wait, barRow, why); txt.dataset.why = g; txt.setAttribute("role", "button"); txt.tabIndex = 0; // line2: for towers and spare, its own line (review of 2026.11.20-7: "spare" wrapped alone on a phone)
        txt.addEventListener('click', () => { open[g] = !open[g]; whySig[g] = ''; paint(); requestAnimationFrame(() => inView(row)); }); // tap a good: what makes its price
        // Sell spare opens the four modes under the row (GDD.md, Market); a pick closes them
        const sw = btn('', 'btn small'); sw.dataset.good = g;
        const pick = el('div', 'sellpick'); pick.hidden = true; pick.dataset.good = g;
        // each mode with a picture of the price, lit where the mode sells (review of 2026.11.23-6)
        const picks = SELL_MODES.map(k => { const b = btn('', 'btn small'); b.replaceChildren(modePic(k), el('b', 'modeword', MODE_WORDS[k]), el('small', 'modeline', MODE_LINES[k])); /* every mode its picture, the switch's word and one line (clarity fix 8h; the word since 8o, so a row matches its switch) */ b.dataset.mode = k; b.addEventListener('click', () => { setSellMode(town, g, k); picking[g] = false; paint(); requestAnimationFrame(() => inView(row)); }); return b; });
        pick.append(...picks);
        // opening the modes folds the good's price rows, so its own price row says the price beside its name (Words theme 2
        // part 1b, 8ax item 2: opened from the strip, the price was only in the folded rows, which landscape hides while
        // picking, and the modes were picked with no price in view)
        sw.addEventListener('click', () => { picking[g] = !picking[g]; if (picking[g]) { open[g] = false; whySig[g] = null; } /* null, not '': '' is the folded rows' own mark, so they were never cleared and the price showed twice (fresh-eyes read of part 1b) */ paint(); requestAnimationFrame(() => (picking[g] ? (body.scrollTop = 0) : inView(row))); });
        row.append(txt, sw); list.append(row, pick);
        rows[g] = { row, line, line2, wait, sw, why, txt, level, plabel, pick, picks };
      }
      for (const g of shipped()) {
        const row = el('div', 'option good'), txt = el('div'), line = el('span');
        txt.append(el('b', null, GOODS[g].name), line); row.append(txt); list.append(row);
        rows['in:' + g] = { line, good: g };
      }
      paint();
    };
    const paint = () => {
      for (const [g, r] of Object.entries(rows)) {
        if (r.good) { const t = fmtLive(Math.floor(town.goods[r.good] || 0)) + ' in stock · sent by ' + (TOWN_NAMES[GOODS[r.good].town] || 'another town'); if (r.line.textContent !== t) r.line.textContent = t; continue; }
        const kept = Math.ceil((town.keep || {})[g] || 0);
        const ex = explainPrice(game, town, g);
        const mode = sellMode(town, g), selling = mode !== 'off', have = town.goods[g] || 0;
        // every unit kept for towers: nothing is sold now, so no price (review 2026-11-18: "sells for 0 coins each" next to Sell On)
        const txt = goodsLine({ have, kept, selling, price: ex.value, open: !!open[g] });
        const cut = txt.indexOf(' · '), a = cut < 0 ? txt : txt.slice(0, cut), b2 = cut < 0 ? '' : txt.slice(cut + 3);
        if (r.line.textContent !== a) r.line.textContent = a;
        if (r.line2.textContent !== b2) r.line2.textContent = b2;
        if (r.line2.hidden !== !b2) r.line2.hidden = !b2;
        const wt = stallWords(game, town, goodStall(game, town, g));
        if (r.wait.textContent !== wt) r.wait.textContent = wt;
        if (r.wait.hidden !== !wt) r.wait.hidden = !wt;
        r.txt.setAttribute('aria-expanded', String(!!open[g]));
        const bm0 = boomNow(game), note = open[g] ? priceNote({ have, kept, price: ex.value, boom: !!bm0 && bm0.good === g && bm0.f > 1, bust: !!bm0 && bm0.good === g && bm0.f < 1 }) : null; // none to sell, or a price of almost 0: words, not rows
        // the demand row carries its own time left, so no sentence about it sits over the rows (clarity fix 8r: "Boom for
        // 1:11 more. Price still down." beside "Boom Up 60%" read as a contradiction, flagged on the fourth wording)
        const bmx = boomNow(game), evClock = bmx && bmx.good === g ? boomClock(bmx.left) + String.fromCharCode(160) + 'left' : ''; // the time and its word never part (fresh-eyes read of 2026.11.26-8: a dot ended a line)
        const ex2 = evClock ? { ...ex, rows: ex.rows.map(x => (x.event ? { ...x, clock: evClock } : x)) } : ex;
        const sat = saturation(game, g);
        const [pl] = priceRow(ex.value, sat * eventFactor(game, g)); // a boom or bust moves it too (review of 2026.11.22-3: "Boom" beside "Down 99%")
        const pnet = sat * eventFactor(game, g);
        const ws = open[g] ? (note || JSON.stringify(ex2.rows.map(x => [x.label, x.clock || '', moveArrows(x.mul || 1).n, x.base])) + pl + moveArrows(pnet).n + paysWay(pnet) + !!parts[g]) : '';
        if (ws !== whySig[g]) { whySig[g] = ws; r.why.replaceChildren(...(!open[g] ? [] : note ? [el('p', 'uses', note)] : [paysBox(ex2, pl, pnet, !!parts[g], () => { parts[g] = !parts[g]; paint(); })])); }
        // the closed row's move as the same arrows the open one shows (clarity fix 8aa), and none while open with its rows
        const lv = !open[g] || note ? moveArrows(pnet) : { n: 0, way: '' }, lvs = lv.n + lv.way;
        if (r.level.dataset.arrows !== lvs) { r.level.dataset.arrows = lvs; r.level.replaceChildren(...(lv.n ? [arrowsEl(pnet, true)] : [])); }
        // the price the player gets says so, beside the open rows' usual price (clarity fix 8r: "Base price 1 coin" beside
        // "Under 1 coin each" named two prices)
        // open with none spare, its note says what it would pay, so the label above it steps aside (one fact once)
        // open with its rows, the price sits at the rows' foot as their sum (clarity fix 8t: "Demand high, Up 60%" over a
        // crashed price, with the sum above the rows, read as two prices)
        const pl2 = open[g] && (!note || have - kept < 1) ? '' : paysLine(pl);
        if (r.plabel.textContent !== pl2) r.plabel.textContent = pl2;
        setSwitch(r.sw, 'Sell spare', modeState(mode), selling);
        r.sw.setAttribute('aria-expanded', String(!!picking[g])); // its mode shows once, on the picked button, while the four are open (review of 2026.11.22-3)
        if (r.pick.hidden !== !picking[g]) r.pick.hidden = !picking[g];
        // while the four modes are open the Stock for towers box scrolls with the list, so the good's row and its modes
        // both show whole under the title (clarity fix 8ak: on a phone they did not fit under the pinned box, and the row
        // slid half under it)
        { const on = Object.values(picking).some(Boolean); if (body.classList.contains('picking') !== on) body.classList.toggle('picking', on); }
        for (const b of r.picks) { const on = b.dataset.mode === mode; if (b.classList.contains('on') !== on) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } }
        // while its four modes are open the sheet shows only this good and them, so nothing sits cut at either edge
        // (clarity fix 8ap: the Stock for towers box showed cut under the title and the next good cut at the foot)
        if (r.row.classList.contains('picked') !== !!picking[g]) { r.row.classList.toggle('picked', !!picking[g]); r.pick.classList.toggle('picked', !!picking[g]); }
      }
    };
    build();
    if (focus && rows[focus]) { rows[focus].txt.classList.add('focus'); requestAnimationFrame(() => {
      // whole rows only: from the top when the good fits there, else with the good's row at the top (review of
      // 2026.11.20-6: in landscape "nearest" left the Save for towers switch cut in half under the sheet's title)
      const row = rows[focus].txt.closest('.option') || rows[focus].txt, at = row.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop;
      if (at + row.offsetHeight <= body.clientHeight) body.scrollTop = 0; else row.scrollIntoView({ block: 'start' }); // its snap point, so the row above is gone whole
      requestAnimationFrame(() => wholeTop(row)); // at the list's end it cannot reach its snap point (clarity fix 8ak)
    }); }
    // painted only when the strip is (sync), so its counts always match the strip's
    const tick = () => {}; tick.sync = () => {
      if (shown().join() + '|' + shipped().join() !== sig) build(); else paint();
      const st = ordersOf(game, town), now = st ? (st.active ? st.active.id : 0) + '|' + st.offers.map(o => o.id).join(',') : '';
      if (!!st !== !!op || now !== osig) orders(); else if (op) op.paint();
    };
    return tick;
  };
}

/* The sheet for a town not yet founded (src/core/empire.js): what it takes, and Start. go(id) is called after it is
   founded, to take the player there. */
export function foundSheet(game, id, go) {
  return body => {
    const d = TOWNS[id], f = foundRule(game, id), from = TOWNS[f.from].short || TOWNS[f.from].name;
    const out = d.outpost && TOWNS[d.outpost];
    const wave = el('p', 'uses'), coins = el('p', 'uses'), deeds = el('p', 'uses'), nodes = Object.keys(f.nodes || {}).map(() => el('p', 'uses'));
    body.append(el('p', 'uses', 'Start a new town that makes ' + (d.makesText || d.era.toLowerCase()) + '.' + (out ? ' ' + out.name + ', a new outpost, opens too.' : '')), wave, ...(f.deeds ? [deeds] : []), ...nodes, coins);
    const row = el('div', 'row'), b = btn('Start ' + d.name, 'btn primary buy', 'foundTown');
    b.addEventListener('click', () => { if (foundTown(game, id)) go(id); });
    row.append(b); body.append(row);
    const paint = () => {
      const t = game.towns[f.from], w = t ? t.bestWave || 0 : 0, c = t ? t.coins : 0;
      const a = 'Beat wave ' + f.wave + ' in ' + from + (w >= f.wave ? ' · Done' : ' · Best so far ' + w);
      const m = fmt(f.coins) + ' coins' + (c >= f.coins ? ' · Done' : ' · You have ' + fmt(c));
      if (wave.textContent !== a) wave.textContent = a;
      if (coins.textContent !== m) coins.textContent = m;
      if (f.deeds) { const h = deedsOf(game), x = 'Hold ' + f.deeds + ' deeds' + (h >= f.deeds ? ' · Done' : ' · You have ' + h + '. Sign a charter to get more.'); if (deeds.textContent !== x) deeds.textContent = x; }
      Object.entries(f.nodes || {}).forEach(([inst, n], i) => {
        const name = INSTITUTION[inst].name, h = nodesHeld(game, inst);
        const x = n + ' ' + name + ' upgrades' + (h >= n ? ' · Done' : ' · You have ' + h + '. Buy them at the Capital.');
        if (nodes[i].textContent !== x) nodes[i].textContent = x;
      });
      b.disabled = !canFound(game, id);
    };
    paint();
    let acc = 0;
    return dt => { if ((acc += dt) < .3) return; acc = 0; paint(); };
  };
}

/* Places, for a device that cannot draw the map: a button for every open town, and for each town in sight its sheet.
   go(id) puts a town in play, found(id) opens a town's Start sheet. */
export function placesSheet(game, { go, found, capital = () => {} }) {
  return body => {
    for (const id of Object.keys(TOWNS).filter(t => game.towns[t])) {
      const here = id === game.active, row = el('div', 'row');
      const b = btn(here ? TOWNS[id].name + ' · Here' : 'Play ' + TOWNS[id].name, here ? 'btn' : 'btn primary', 'place-' + id);
      b.dataset.town = id; b.disabled = here;
      b.addEventListener('click', () => go(id));
      row.append(b); body.append(row);
    }
    for (const n of nextTowns(game)) {
      const row = el('div', 'row'), b = btn(TOWNS[n.id].name + (n.ready ? ' · Ready to start' : ' · ' + LOCKED_WORD), 'btn', 'place-' + n.id);
      b.dataset.town = n.id; b.classList.toggle('dot', !!n.ready);
      b.addEventListener('click', () => found(n.id));
      row.append(b); body.append(row);
    }
    // the Capital, once it is in sight
    const cap = game.shared.capital, ready = canFoundCapital(game);
    if ((cap && cap.open) || capitalNext(game)) {
      const row = el('div', 'row'), b = btn('The Capital' + (cap.open ? '' : ready ? ' · Ready to build' : ' · ' + LOCKED_WORD), 'btn', 'place-capital');
      b.classList.toggle('dot', ready || (cap.open && !cap.active));
      b.addEventListener('click', () => capital());
      row.append(b); body.append(row);
    }
  };
}

/* A research item's levels as pips, L of them filled (clarity fix 8n); L < 0 hides them (running, or every level done,
   where the words say it). Its label for screen readers is the old words, "Level 2 of 5". */
export function paintPips(p, L, max) {
  const k = L < 0 ? '' : L + '/' + max;
  if (p.dataset.k === k) return;
  p.dataset.k = k; p.hidden = !k;
  if (!k) { p.replaceChildren(); return; }
  p.replaceChildren(...Array.from({ length: max }, (_, i) => el('i', i < L ? 'on' : null)));
  const w = levelsDone(L, max); p.setAttribute('role', 'img'); p.setAttribute('aria-label', w); p.title = w;
}
/* A short phrase that never breaks across lines (a line wraps only between phrases). */
const keep = s => s.replace(/ /g, '\u00a0');
/* Seconds in words: "40 seconds", "3 minutes". */
/* The research button while it runs (review of 2026.11.19-3: it read "Working"): the time left, short. */
export const span = s => s < 90 ? Math.max(1, Math.ceil(s)) + ' sec' : Math.round(s / 60) + ' min';
/* A boom or bust on the Goods sheet in words, with its clock (clarity fix 8b). */
/* One pair of words, up and down, here and in the sell modes' lines (clarity fix 8h: "rising" beside "way up" and "crashed"). */
/* net: the price's move now, the market's and the event's together (the price bar's own). A boom over a good sold low
   says the price is still down (clarity fix 8k: "Price up for 1:11 more" over rows that came to Down 99%). */
export const boomWords = (f, clock, net = f) => ((f > 1) === (net >= 1) ? (f > 1 ? 'Price up for ' : 'Price down for ') + clock + ' more'
  : (f > 1 ? 'Demand high for ' : 'Demand low for ') + clock + ' more. Price still ' + (net < 1 ? 'down.' : 'up.'));
// research rows and their buttons say a running time as a clock, "0:13 left", and a length in words, "takes 80 sec"
// (clarity fix 8m, the one-timer rule: "13 sec left" and "Research 1 sec" were the last countdowns in words)
export const leftWord = s => clock(s) + ' left';
export const wait = s => s < 90 ? Math.max(1, Math.ceil(s)) + ' seconds' : Math.round(s / 60) + ' minutes';

/* The Research sheet: one row per item, with its next level's price and wait, and a bar on the one running. */
/* Where research is not open in this town, the one thing to do: build its research building, or at an outpost, the
   towns that research (owner, 2026-11-20: Auto-research was on and the Research button was gone). */
const placeName = t => ((t.def && (t.def.short || t.def.name)) || t.id).replace(/ /g, '\u00a0'); // a place's name never breaks across lines
const orList = xs => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' or ' + xs[xs.length - 1]);
export function researchClosedLine(game, town) {
  if (researchOpen(town)) return '';
  const b = town.def && town.def.researchOpens;
  if (b && BUILDINGS[b]) return 'Build the ' + BUILDINGS[b].name + ' to start research here.';
  // an outpost: no research of its own, and each town researches on its own (owner, 2026-11-22: "is research empire
  // wide or town specific? ... I was in Dry Creek and it shows what was being researched in another town")
  return placeName(town) + ' has no research. Each town researches on its own.';
}
/* Every other town that can research: { id, name, what } with what it runs and the time left, or Not researching. */
export const otherLabs = (game, town) => Object.values(game.towns).filter(t => t !== town && researchOpen(t)).map(t => ({ id: t.id, name: placeName(t), what: t.lab && RESEARCH[t.lab.id] ? RESEARCH[t.lab.id].name + ' · ' + leftWord(t.lab.left) : 'Not researching' }));
/* Research running in the other towns, one line each, "Copper Gulch · Sharp Saws · 13 sec left". This town's own
   running item is on its row below, so it is not said twice. */
/* Every other town that can research, idle ones too, so a wasted slot shows (review of 2026.11.20-16). */
/* What a town with nothing researching would start from another place's Research sheet: the item Auto-research
   would raise (one already researched by hand), else the cheapest item it can pay for now. null when none (review of
   2026.11.23-9: the outpost's sheet only said a rule, so its rows got something to do). */
export function idlePick(town) {
  if (!researchOpen(town) || town.lab) return null;
  const auto = nextResearch(town);
  if (auto) return auto.id;
  let best = null;
  for (const id of itemsOf(town)) {
    if (researchBlock(town, id)) continue;
    const c = researchCost(town, id);
    if (town.coins + 1e-9 >= c && (!best || c < best.c)) best = { id, c };
  }
  return best ? best.id : null;
}
export const elsewhereLines = (game, town) => otherLabs(game, town).map(x => x.name + ' · ' + x.what);
/* The Research sheet. goTo(id) puts another town in play with its Research open (a row under Your towns). */
export function researchSheet(game, town, goTo = null) {
  return body => {
    const list = el('div', 'goods research'), rows = {}, one = el('p', 'note'); one.id = 'labOne';
    // the other towns' research, each row one tap from that town's own list (owner, 2026-11-20 and 2026-11-22). In a
    // town it comes after its own list, folded; in an outpost, which has none, it is the list, open.
    const outpost = !(town.def && town.def.researchOpens) && !researchOpen(town);
    const away = el('div', 'labaway'); away.id = 'labAway';
    const awayHead = btn('', 'btn small labfold'); awayHead.id = 'labAwayFold';
    const awayList = el('div', 'goods research'); awayList.id = 'labAwayList';
    let folded = !outpost;
    awayHead.addEventListener('click', () => { folded = !folded; paintAway(true); });
    if (outpost) away.append(el('h3', '', 'Your towns'), awayList); else away.append(awayHead, awayList);
    const closed = el('p', 'note'); closed.id = 'labClosed';
    if (outpost) body.append(closed, away); else body.append(closed, one, list, away);
    let awaySig = '';
    const paintAway = (force = false) => {
      const labs = otherLabs(game, town), sig = labs.map(x => x.id + x.what).join('|');
      if (force || sig !== awaySig) {
        awaySig = sig;
        awayList.replaceChildren(...labs.map(x => {
          const r = el('button', 'option labrow' + (x.what === 'Not researching' ? ' idle' : '')); r.dataset.town = x.id;
          r.append(el('b', null, x.name), el('small', null, x.what));
          r.addEventListener('click', () => { if (goTo) goTo(x.id); });
          // a town with nothing running gets a button that starts its next item from here
          const t = game.towns[x.id], pick = t && idlePick(t);
          if (!pick) return r;
          const line = el('div', 'labline'), go = btn('', 'btn small labstart'); go.dataset.start = x.id;
          go.append(el('span', null, 'Start'), el('small', null, RESEARCH[pick].name));
          go.setAttribute('aria-label', 'Start ' + RESEARCH[pick].name + ' in ' + ((t.def && (t.def.short || t.def.name)) || t.id));
          go.addEventListener('click', () => { const p = idlePick(t); if (p) startResearch(game, t, p); paintAway(true); });
          line.append(r, go);
          return line;
        }));
      }
      const fl = (folded ? 'Show' : 'Hide') + ' your other towns'; if (awayHead.textContent !== fl) awayHead.textContent = fl;
      awayHead.setAttribute('aria-expanded', String(!folded));
      awayList.hidden = folded;
      away.hidden = !labs.length;
      const c = researchClosedLine(game, town); if (closed.textContent !== c) closed.textContent = c; closed.hidden = !c;
      list.hidden = !researchOpen(town);
    }; // while one runs, the others say why they wait (the 2026.11.20-2 screenshots: "after Thick Walls" read as a need)
    for (const id of itemsOf(town)) {
      const r = RESEARCH[id], row = el('div', 'option'), txt = el('div');
      const name = el('b'), info = el('small'), price = el('span', 'need coinneed'), bar = el('i', 'depth'), fill = el('i');
      // the levels done as a row of pips beside the name, one per level, filled when done (clarity fix 8n: "Level 2 of 5" beside "takes
      // 80 sec" read as done or as next, the second flag on these words after 8k, so a picture says it)
      const pips = el('span', 'pips'), infoT = el('span'), head = el('span', 'rhead'); info.append(infoT); head.append(name, pips);
      bar.append(fill); txt.append(head, el('span', null, r.about));
      if (r.worse) txt.append(el('span', 'worse', r.worse));
      const costs = el('span', 'costrow'); costs.append(price); txt.append(info, costs, bar);
      const go = btn('Research', 'btn small build timer'); go.dataset.research = id;
      go.addEventListener('click', () => { if (!startResearch(game, town, id) && town.lab) queueResearch(town, id); paint(); }); // while one runs: line it up next
      row.append(txt, go); list.append(row);
      rows[id] = { row, name, info: infoT, pips, price, costs, bar, fill, go };
    }
    const paint = () => {
      paintAway();
      const o = ''; // no line: the running item's button counts down and the others read Busy (reviews of 2026.11.20-4 and -5: "One at a time." read as a rule, then the time said three times)
      if (one.textContent !== o) one.textContent = o; one.hidden = !o;
      for (const [id, x] of Object.entries(rows)) {
        const r = RESEARCH[id], L = researchLevel(town, id), lab = town.lab && town.lab.id === id ? town.lab : null, block = researchBlock(town, id);
        const n = r.name; if (x.name.textContent !== n) x.name.textContent = n;
        // the price as have / need, red when short, like every other cost (review of 2026.11.19-13), and while another
        // item runs it says so in place of a grayed button with no reason
        const info = lab ? 'Researching level ' + (L + 1) + ' of ' + r.max
          : block === 'max' ? 'All ' + r.max + ' levels done'
          : keep('Takes ' + span(researchTime(town, id)));
        if (x.info.textContent !== info) x.info.textContent = info;
        paintPips(x.pips, !lab && block !== 'max' ? L : -1, r.max);
        const need = researchCost(town, id); // the price over what you have, as on every card (review of 2026.11.20-15)
        x.costs.hidden = !!lab || block === 'max';
        priceOver(x.price, need, 'coins', town.coins);
        x.price.classList.toggle('low', town.coins + 1e-9 < need);
        x.bar.hidden = !lab;
        if (lab) { const w = Math.round(100 * (1 - lab.left / lab.total)) + '%'; if (x.fill.style.width !== w) x.fill.style.width = w; }
        // while another runs, the others line up one next (review of 2026.11.20-6: "Busy" on a grayed button)
        const next = town.labNext === id, lineUp = !lab && !!town.lab && block !== 'max';
        const label = lab ? leftWord(lab.left) : block === 'max' ? 'Done' : next ? 'Up next' : 'Research'; // while one runs it lines this up and then says Up next (review of 2026.11.23-7: "Line up" was flagged, and "Do next" before it, so the button keeps its one word) // review of 2026.11.20-18: "Research next" was unclear, Line up then Up next // the same verb as the free button (review of 2026.11.20-14: "Do next" beside Research) // "Next" read as a next page (review of this release)
        if (x.go.textContent !== label) x.go.textContent = label;
        x.go.disabled = !!block && !lineUp; x.row.classList.toggle('running', !!lab); x.go.classList.toggle('on', next);
      }
    };
    paint();
    let acc = 0;
    return dt => { if ((acc += dt) < .25) return; acc = 0; paint(); };
  };
}

/* Automation: three rows for this town, each with an On / Off switch once it is open. Foremen switch every hired
   foreman of the town at once; Auto-towers and Auto-research open with the War Office and the University. */
/* What Auto-towers waits for: the first good the next upgrade is short of, else the coins (it spends at most half). */
export function autoWait(town, cost) {
  const g = Object.entries(cost.goods || {}).find(([k, n]) => !town.has(k, n));
  return g ? 'Waiting for ' + fmt(g[1]) + ' ' + GOODS[g[0]].name.toLowerCase() : 'Waiting for ' + fmt(cost.coins * 2) + ' coins';
}
export function autoSheet(game, town, openResearch = null) {
  return body => {
    const list = el('div', 'goods research auto'), rows = {};
    body.append(el('p', 'note', 'Auto never spends more than half your coins.'), list);
    const add = (id, name, about) => {
      const row = el('div', 'option'), txt = el('div'), info = el('small'), sw = btn('Turn on', 'btn small'); sw.dataset.auto = id;
      txt.append(el('b', null, name), el('span', null, about), info); row.append(txt, sw); list.append(row);
      rows[id] = { row, info, sw };
      return rows[id];
    };
    add('foremen', 'Foremen', 'Upgrades buildings in this town that have a foreman.').sw.addEventListener('click', () => { setForemen(town, !foremenWorking(town)); paint(); });
    add('towers', 'Auto-towers', 'Upgrades one tower in this town every few minutes.').sw.addEventListener('click', () => { setAuto(game, town, 'towers', !autoOf(game, town).towers); paint(); });
    // Evaluation 3 fix 3i item 4: "Fight the war wagon again" also covers a fallen vault, so the name says lost waves
    add('retry', RETRY_NAME, 'After the ' + bossName(town) + ' gets through or the vault falls, this town keeps playing and tries again by itself.').sw.addEventListener('click', () => { setAuto(game, town, 'retry', !autoOf(game, town).retry); paint(); });
    add('research', 'Auto-research', 'Starts the next research in this town by itself.').sw.addEventListener('click', () => { setAuto(game, town, 'research', !autoOf(game, town).research); paint(); });
    // Call to arms by Auto: only at a boss or a low vault, with its own switch (owner idea, 2026-11-20)
    add('arms', ARMS_NAME, "Calls this town's workers out when the boss is on the road or the vault is low.").sw.addEventListener('click', () => { setAuto(game, town, 'arms', !autoOf(game, town).arms); paint(); });
    // its line opens Research, so what it runs is one tap away (owner, 2026-11-20)
    if (openResearch) { const see = btn('See research', 'btn small'); see.id = 'autoSeeResearch'; see.addEventListener('click', () => openResearch()); rows.research.row.querySelector('div').append(see); rows.research.see = see; }
    const set = (x, open, on, line) => {
      x.sw.disabled = !open; const label = on ? 'Turn off' : 'Turn on';
      if (x.sw.textContent !== label) x.sw.textContent = label;
      x.sw.classList.toggle('on', on); x.sw.setAttribute('aria-pressed', String(on));
      if (x.info.textContent !== line) x.info.textContent = line;
      x.row.classList.toggle('running', on);
    };
    const paint = () => {
      const a = autoOf(game, town), hired = foremenOf(town).length, working = foremenWorking(town);
      set(rows.foremen, hired > 0, working > 0, !hired ? 'Upgrade a building to level 10, then tap it and hire a foreman.' : working + ' of ' + hired + ' working');
      const tb = towerBlock(game, town), n = nextTowerUp(town);
      const tLine = !autoOpen(game, 'towers') ? 'Build the ' + INSTITUTION[AUTO.opens.towers].name + ' at the Capital first.'
        : !a.towers ? 'Every ' + wait(towerEvery(game)) + (a.last ? ' · last ' + TOWERS[a.last.kind].name + ' to level ' + a.last.level : '')
        : tb === 'won' ? 'Upgrades a tower when a raid gets through.'
        : tb === 'none' ? 'Nothing to upgrade yet. Build a tower first.'
        : tb === 'path' ? (town.towers.some(t => t.level + 1 === PATH_LEVEL && !t.path) ? 'Tap a level 4 tower and pick its path.' : 'Tap a level 19 tower and pick its upgrade.')
        : tb === 'coins' ? autoWait(town, n.cost) // the good it waits for, by name (review of 2026.11.20-11: "150 coins or its goods" beside 9.25M coins)
        : tb === 'wait' ? 'Next upgrade in ' + wait(a.wait)
        : 'Upgrading a tower now';
      set(rows.towers, autoOpen(game, 'towers'), !!a.towers && autoOpen(game, 'towers'), tLine);
      const rs = retryState(game, town), bw = a.boss ? a.boss.wave : 0;
      const yLine = !autoOpen(game, 'retry') ? 'Build the ' + INSTITUTION[AUTO.opens.retry].name + ' at the Capital first.'
        : !a.retry ? ''
        // the reason (review of 2026.11.20-13: "On hold for now" gave none), as the map card's box says it, the lost wave
        // and the strip's count in its one form (Evaluation 3 fix 3i item 1)
        : rs === 'again' ? 'Back from wave ' + bw + ' · ' + upsCount(...retryUps(game, town))
        : rs === 'stuck' ? (a.towers ? 'Tries again once Auto-towers can upgrade' : 'Turn on Auto-towers, or upgrade a tower yourself')
        : rs === 'climb' ? 'Trying wave ' + bw + ' again' + (a.boss.tries > 1 ? ' · try ' + a.boss.tries : '')
        : 'Ready if a boss gets through';
      set(rows.retry, autoOpen(game, 'retry'), !!a.retry && autoOpen(game, 'retry'), yLine);
      const r = nextResearch(town);
      const rLine = !autoOpen(game, 'research') ? 'Build the ' + INSTITUTION[AUTO.opens.research].name + ' at the Capital first.'
        : !a.research ? 'Off'
        : town.lab ? RESEARCH[town.lab.id].name + ' · ' + leftWord(town.lab.left) // the item and its time, as Research says it (owner, 2026-11-20)
        : r ? 'Starting ' + RESEARCH[r.id].name
        : 'Waiting for coins, or research something by hand first';
      set(rows.research, autoOpen(game, 'research'), !!a.research && autoOpen(game, 'research'), rLine === 'Off' ? '' : rLine);
      { const open = autoOpen(game, 'arms'), line = armsLine(game, town); set(rows.arms, open, !!a.arms && open, !open || a.arms || line !== 'Ready' ? line : ''); }
      if (rows.research.see) { const h = !autoOpen(game, 'research'); if (rows.research.see.hidden !== h) rows.research.see.hidden = h; }
    };
    paint();
    let acc = 0;
    return dt => { if ((acc += dt) < .25) return; acc = 0; paint(); };
  };
}

/* A fixed-width clock for a short wait: "0:32", "4:59" (never more than 4 characters under 10 minutes). */
export const clock = s => { const n = Math.max(0, Math.ceil(s - 1e-9)); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); };
/* The To arms clock, one source for the button and its sheet (clarity fix 8m: "Ready in 4:09" beside "Ready again in
   4:10"): "Back in 0:42" while the workers fight, "Ready in 4:10" while they rest, nothing when ready. */
export const armsClock = town => { const a = town.arms || { t: 0 }; return a.t > 0 ? 'Back in ' + clock(a.t) : armsWait(town) > 0 ? 'Ready in ' + clock(armsWait(town)) : ''; };
/* Where Call to arms stands, in words for its sheet and the Auto sheet. */
export function armsLine(game, town) {
  const b = armsBlock(game, town), a = town.arms || { t: 0 };
  return b === 'closed' ? 'Buy the Armory at the War Office first.'
    : b === 'none' ? 'Build a building first. Its workers are the ones who fight.'
    : b === 'fighting' ? 'Your workers are fighting. ' + clock(a.t) + ' left.'
    : b === 'wait' ? armsClock(town) + '.'
    : 'Ready';
}
/* One name for Call to arms on screen, the side button's (clarity fix 8o: "To arms" on the button, "Call to arms" on its
   card and its tip), and the sheet's button says what it does. */
export const ARMS_NAME = 'To arms', ARMS_GO = 'Call workers out';
/* Call to arms (owner idea, 2026-11-20): what a call does and what it costs, before the tap, then its time. */
export function armsSheet(game, town) {
  return body => {
    const what = el('div', 'explain'), row = (a, b) => { const r = el('div'), v = el('b', null, b); r.append(el('span', null, a), v); what.append(r); return v; };
    body.append(el('p', 'note', 'Your workers leave the buildings and fight raiders on the road. The buildings make nothing until they come back.'), what);
    // the fight's time above the coins it costs, so the loss reads as over that time (fresh-eyes read of fix 3b: "Income
    // lost About 0.17 coins" above "They fight for" read as a second or the whole call)
    const workers = row('Workers from', '');
    row('They fight for', span(ARMS.seconds));
    const lost = row('Income lost', ''); // coins, named as coins (clarity fix 8j: "Goods lost · About 11.6K coins" counted goods in coins)
    // the rest after a call, which counts down in its own row while it runs, so the sheet never shows two times for one wait
    // (review of 2026.11.23-6: "Call again after 5 min" beside "Ready again in 4 min")
    const restName = row('Rest after a call', '').previousSibling, rest = restName.nextSibling;
    // the button says what it does, and stays pinned at the sheet's foot (clarity fix 8o: in landscape it sat half under
    // the edge of the scrolling sheet)
    const go = btn(ARMS_GO, 'btn primary buy', 'callArms'), state = el('p', 'uses'), foot = el('div', 'sheetfoot');
    go.addEventListener('click', () => { callToArms(game, town); paint(); });
    foot.append(go); body.append(state, foot);
    const paint = () => {
      const n = militia(town).length, l = armsLoss(game, town), b = armsBlock(game, town);
      setText(workers, n === 1 ? '1 building' : n + ' buildings');
      // no fraction of a coin, which the game shows nowhere else (the same read)
      setText(lost, l.coins < 1 ? 'Under 1 coin' : 'About ' + fmt(l.coins) + ' coins');
      go.disabled = !!b;
      const waiting = b === 'wait';
      paintRest();
      setText(state, b && !waiting ? armsLine(game, town) : ''); state.hidden = !b || waiting;
    };
    // the rest's clock is the To arms button's own (armsClock), painted every frame as the button's is (clarity fix 8m);
    // it sits on the gray button, so the button says why it is off, and the rest row keeps its length (fresh-eyes read
    // of 2026.11.26-7: a gray "Call workers out" read as broken, and in landscape the clock row sat under the pinned foot)
    const paintRest = () => { const c = armsBlock(game, town) === 'wait' ? armsClock(town) : ''; setText(go, c || ARMS_GO); setText(restName, 'Rest after a call'); setText(rest, span(ARMS.cooldown)); };
    paint();
    let acc = 0;
    return dt => { paintRest(); if ((acc += dt) < .25) return; acc = 0; paint(); };
  };
}
const setText = (n, s) => { if (n.textContent !== s) n.textContent = s; };

/* Two taps to do something that cannot be undone: the first changes the label, the second does it. onArm runs after the
   first tap (the Convention brings what it takes into view there). */
function confirmTap(b, ask, go, onArm = null) {
  const label = b.textContent; let armed = 0;
  b.addEventListener('click', () => {
    if (armed && Date.now() - armed < 4000) { armed = 0; b.textContent = label; b.classList.remove('arm'); go(); return; }
    armed = Date.now(); b.textContent = ask; b.classList.add('arm'); if (onArm) onArm();
    setTimeout(() => { if (armed && Date.now() - armed >= 4000) { armed = 0; b.textContent = label; b.classList.remove('arm'); } }, 4100);
  });
}

/* The Menu sheet. ctx: { game, view (town view or null), toast, leave(kind, arg) } where leave saves or switches and
   reloads: leave('slot', n), leave('import', text), leave('title'). */
export function menuSheet(ctx) {
  const { game, view, toast, leave } = ctx;
  return body => {
    const sec = (name, ...kids) => { const s = el('div', 'sec'); s.append(el('h3', null, name), ...kids); body.append(s); return s; };

    // Badges (M7, Juice and extras part 5, src/core/badges.js), first, from the first one earned: the Badges card sends the
    // player here. Every group of the game, earned ones filled, the rest outlined; Pioneer only once earned.
    // A tap on a chip says what earned it, or what earns it (fresh-eyes read of the first badges build: Charters and The
    // Convention meant nothing to a new player, who could not tell how to get them); before a tap the line names the
    // next one to go for.
    if (game && badgeCount(game) > 0) {
      const box = el('div', 'badges'), n = badgeTally(game), line = el('p', 'uses bhow'), name = el('b');
      box.id = 'badgeList'; line.id = 'badgeHow';
      const say = id => { const b = BADGE[id]; if (!b) return; name.textContent = (b.label || b.name) + '. '; line.replaceChildren(name, badgeLine(game, id)); for (const c of box.querySelectorAll('.badge')) c.setAttribute('aria-pressed', String(c.dataset.badge === id)); };
      for (const gr of badgeRows(game)) {
        const row = el('div', 'brow');
        for (const b of gr.badges) {
          const chip = el('button', 'badge' + (b.got ? ' got' : ''), b.name);
          chip.type = 'button'; chip.dataset.badge = b.id; chip.setAttribute('aria-label', b.name + (b.got ? ', earned' : ', not yet'));
          // the line comes into view with the tap (second fresh-eyes read: in landscape it sat under the sheet's foot)
          chip.addEventListener('click', () => { say(b.id); line.scrollIntoView({ block: 'nearest' }); });
          row.append(chip);
        }
        box.append(el('p', 'bgroup', gr.name), row);
      }
      box.append(line);
      sec('Badges · ' + n.got + ' of ' + n.of, box);
      say(badgeFirstOpen(game));
    }

    // Graphics
    if (view && view.setQuality) {
      const row = el('div', 'seg'), opts = [['auto', 'Auto'], ['low', 'Low'], ['med', 'Medium'], ['high', 'High']];
      const paint = () => { for (const b of row.children) b.setAttribute('aria-pressed', String(b.dataset.q === view.quality)); };
      for (const [k, name] of opts) {
        const b = btn(name, 'btn small'); b.dataset.q = k;
        b.addEventListener('click', () => { view.setQuality(k); paint(); });
        row.append(b);
      }
      paint();
      sec('Graphics', row, el('p', 'uses', 'Low runs smoothest. High looks best.'));
    }

    // Motion (Juice part 2): Calm keeps the camera still when a boss comes out, and sends no coins flying (part 3); until one is picked, the device's own
    // reduce motion setting decides (src/render/motion.js)
    {
      const row = el('div', 'seg'); row.id = 'motionSeg';
      const paint = () => { for (const b of row.children) b.setAttribute('aria-pressed', String(b.dataset.m === motion())); };
      for (const [k, name] of [['full', 'Full'], ['calm', 'Calm']]) {
        const b = btn(name, 'btn small'); b.dataset.m = k;
        b.addEventListener('click', () => { setMotion(k); paint(); });
        row.append(b);
      }
      paint();
      // both choices say what they do (fresh-eyes read of 2026.12.09-1: Full had no line)
      sec('Motion', row, el('p', 'uses', 'Full moves the camera to show each boss, and coins fly to your coin count. Calm does neither.'));
    }

    // Sound: the Music and Sound sliders, and Voice where the device has its own voice to read the explainer cards
    // aloud (src/audio/speech.js), all kept on this device (src/audio/audio.js); Voice sits with the other volumes so
    // it reads as how loud (review of 2026.11.22-13: under Read aloud it could mean which voice)
    const audio = ctx.audio || (globalThis.CG && globalThis.CG.audio);
    if (audio) {
      const speech = ctx.speech || (globalThis.CG && globalThis.CG.speech), talk = !!speech && speech.available();
      const box = el('div', 'sliders');
      for (const [k, name] of [['music', 'Music'], ['sound', 'Sound'], ...(talk ? [['voice', 'Voice']] : [])]) {
        const row = el('label', 'slider'), inp = el('input'), val = el('span', 'val');
        inp.type = 'range'; inp.min = '0'; inp.max = '100'; inp.step = '5'; inp.id = k + 'Vol';
        inp.value = String(Math.round(audio.get(k) * 100));
        const show = () => { val.textContent = +inp.value ? inp.value + '%' : 'Off'; };
        inp.addEventListener('input', () => { if (k !== 'voice') audio.start(); audio.set(k, +inp.value / 100); show(); });
        if (k === 'sound') inp.addEventListener('change', () => audio.play('coin'));
        show(); row.append(el('span', 'name', name), inp, val); box.append(row);
      }
      sec('Volume', box);
      if (talk) {
        const read = btn('', 'btn small', 'readAloud');
        const paint = () => setSwitch(read, 'Read cards aloud', audio.get('read') ? 'On' : 'Off', !!audio.get('read'));
        read.addEventListener('click', () => { audio.set('read', !audio.get('read')); paint(); });
        paint();
        sec('Read aloud', read);
      }
    }

    // Save slots
    const slots = el('div', 'slots'), mine = activeSlot();
    let liveLine = null, liveText = null; // the playing slot's line follows the purse while the Menu is open (review of 2026.11.23-1)
    for (let n = 1; n <= SLOTS; n++) {
      // the slot in play shows the game as it is now, not its last save (review of 2026.11.19-8: 999K beside the top bar's 9.99M)
      const live = n === mine && game && game.town, s = live ? { n, town: game.active, wave: game.town.wave, coins: game.town.coins } : slotSummary(n), row = el('div', 'option slot'), txt = el('div');
      txt.append(el('b', null, 'Slot ' + n + (n === mine ? ' · playing' : '')),
        el('span', null, s.empty ? 'Empty' : s.damaged ? 'This save is damaged' : slotWords(s, live)));
      if (live) { liveLine = txt.lastChild; liveText = () => slotWords({ n, town: game.active, wave: game.town.wave, coins: game.town.coins }, true); }
      row.append(txt);
      if (n !== mine) {
        const go = btn(s.empty ? 'New game' : 'Play'); go.dataset.slot = n; go.classList.add('slotgo');
        go.addEventListener('click', () => leave('slot', n));
        row.append(go);
        if (!s.empty) { const del = btn('Delete'); del.dataset.del = n; confirmTap(del, 'Sure?', () => { clearSave(n); ctx.reopen(); }); row.append(del); }
      }
      slots.append(row);
    }
    sec('Save slots', slots);

    // Copy the save out
    const out = el('textarea', 'savetext'); out.readOnly = true; out.hidden = true; out.id = 'saveOut'; out.rows = 3;
    const copy = btn('Copy save', 'btn small', 'copySave'), file = btn('Save as file', 'btn small', 'fileSave');
    const text = () => encode(game, Date.now());
    copy.addEventListener('click', async () => {
      const t = text();
      try { await navigator.clipboard.writeText(t); toast('Save copied. Paste it somewhere safe, like a note.', 3000); }
      catch (e) { out.value = t; out.hidden = false; out.focus(); out.select(); toast('Copy the text in the box.', 3000); }
    });
    file.addEventListener('click', () => {
      const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text()], { type: 'text/plain' }));
      a.href = url; a.download = 'copper-gulch-save.txt'; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    const r1 = el('div', 'row'); r1.append(copy, file);
    sec('Copy your save', el('p', 'uses', 'Keep a copy of your game, or move it to another phone or computer.'), r1, out);

    // Load a save in
    const inp = el('textarea', 'savetext'); inp.id = 'saveIn'; inp.rows = 3; inp.placeholder = 'Paste a save here';
    const load = btn('Load save', 'btn small', 'loadSave'), pick = btn('Open file', 'btn small', 'openSave'), msg = el('p', 'warn'); msg.hidden = true;
    const fileIn = el('input'); fileIn.type = 'file'; fileIn.accept = '.txt,.json,text/plain'; fileIn.hidden = true;
    pick.addEventListener('click', () => fileIn.click());
    fileIn.addEventListener('change', async () => { const f = fileIn.files && fileIn.files[0]; if (f) { inp.value = await f.text(); msg.hidden = true; } });
    let ready = null, armed = 0;
    load.addEventListener('click', () => {
      try { ready = importText(inp.value, loadGame).text; }
      catch (e) { msg.textContent = e.message; msg.hidden = false; return; }
      if (armed && Date.now() - armed < 5000) { leave('import', ready); return; }
      armed = Date.now(); msg.textContent = 'This replaces the game in slot ' + mine + '. Tap Load save again to go ahead.'; msg.hidden = false;
    });
    inp.addEventListener('input', () => { armed = 0; msg.hidden = true; });
    const r2 = el('div', 'row'); r2.append(load, pick);
    sec('Load a save', inp, r2, msg, fileIn);

    // The rest
    const help = btn('Show help cards again', 'btn small', 'helpAgain');
    help.addEventListener('click', () => { const seen = game.shared.seen || (game.shared.seen = {}); for (const k of Object.keys(seen)) delete seen[k]; ctx.onHelp(); toast('The help cards will show again as you play.', 3000); });
    const upd = btn('Check for updates', 'btn small'); upd.addEventListener('click', () => checkUpdates(true));
    const home = btn('Title screen', 'btn small', 'toTitle'); home.addEventListener('click', () => leave('title'));
    const r3 = el('div', 'row'); r3.append(installButton(), upd, help, home);
    sec('More', r3, el('p', 'ver', versionWords(GAME_VERSION) + '\u00a0· Free,\u00a0no\u00a0ads'));
    // repainted with the top bar (sync), so the two coin counts always match
    const tick = () => {}; tick.sync = () => { if (!liveLine) return; const t = liveText(); if (liveLine.textContent !== t) liveLine.textContent = t; };
    return tick;
  };
}
/* A save slot's line on the Menu: its place, wave and coins, and how long ago it was saved (not for the slot in play). */
export const slotWords = (s, live) => (TOWN_NAMES[s.town] || 'Town') + ' · Wave ' + s.wave + ' · ' + fmtLive(s.coins) + ' coins' + (live ? '' : ' · ' + ago(Date.now() - s.at));

/* The Charter's two plain lines on the Perks sheet (clarity fix 9): what signing takes and keeps, then what a deed does. */
export const charterWords = name => ({
  keep: name + ' starts over at wave 1 with no buildings, goods or research. Signing keeps your coins, your deeds and your other towns.',
  deed: 'Each deed gives you ' + Math.round(DEEDS.income * 100) + '% more coins in every town.',
});
/* What a charter does to the town's shares (Market depth part 3a), only while the player holds some: they sell first,
   at today's price. */
export const charterShares = (game, town) => {
  const n = game.shared.stocks ? held(game, town.id) : 0;
  return n ? 'Signing sells your ' + n + (n === 1 ? ' share' : ' shares') + ' in ' + town.def.name + ' for ' + fmt(n * sellPrice(game, town)) + ' coins.' : '';
};
/* The Convention's plain lines on the Perks sheet (M7, the top layer part 2a3): what calling it starts over and keeps,
   then what a Legacy does. */
// Evaluation 3 fix 3d (REVIEW.md theme 3, 2026-12-10): the section read as a loss, since nothing said Legacy comes from
// deeds and the gone list left out research, Influence, the Capital and the Airfield. After five words themes on these
// lines its form changed (rule: a line that reads two ways after two rewordings): one line on where Legacy comes from,
// then two lists side by side, Gone and You keep (conventionLists), the deeds' coins and the Legacy's in one unit.
export const conventionWords = () => ({
  reset: 'You start over in Dry Creek.',
  source: 'Every ' + CONVENTION.perDeeds + ' deeds you hold give 1 Legacy, which you keep forever.',
  // the coins and the deeds from waves (M7 part 3b), each share from its own data (the tip card says it; the sheet's
  // You keep list gives the totals)
  legacy: 'Each Legacy gives you ' + Math.round(CONVENTION.income * 100) + '% more coins in all your towns and ' + Math.round(CONVENTION.waveDeeds * 100) + '% more deeds from waves.',
});
/* The Convention's two lists (fix 3d): every big thing a call resets (callConvention keeps only the Legacy, badges,
   stats, the cards seen and the settings, GDD.md), and what it keeps, the Legacy as its totals after the call and the
   Legacy perk pairs it opens. The deeds' coins and the Legacy's coins are in one unit, so the trade can be weighed. */
export function conventionLists(game) {
  const deeds = deedsHeld(game), total = legacyHeld(game) + legacyFor(game);
  const perks = LEGACY_PERKS.filter(p => p.need <= total).length;
  return {
    gone: [deeds + (deeds === 1 ? ' deed' : ' deeds') + ' · ' + Math.round(DEEDS.income * 100 * deeds) + '% more coins', 'Every town and outpost', 'Coins and Influence', 'Research, laws and shares', 'The Capital and the Airfield', 'Your deed perks'],
    // the read of this box's shots: 1125% gone against 100% kept read as a pure loss, with nothing on what comes back
    again: deeds > 0 ? 'With ' + deeds + ' deeds again, you make ' + Math.round((legacyMul(total) / legacyMul(legacyHeld(game)) - 1) * 100) + '% more coins than now.' : '',
    keep: [total + ' Legacy · ' + legacyMore(total), legacyDeedsMore(total) + ' deeds from waves', ...(perks ? [perks + (perks === 1 ? ' Legacy perk' : ' Legacy perks') + ' to pick'] : []), 'Badges and stats', 'Settings'],
  };
}
/* A pair's heading names which perk of yours it is (fix 3d: "Your perk Old Trails" over "Pick one of these two" read as
   a swap of the first for one of the next two). i: the pair's place in its list; need: the locked pair's need. */
const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
export const pairHead = (i, st, need = '', kind = 'deed') => 'Your ' + ORDINAL[i] + ' ' + kind + ' perk' + (st === 'locked' ? ' · Needs ' + need : st === 'open' ? ' · ' + PAIR_PICK : ' · Picked');
/* The charter section's Legacy line (M7 part 3b): the deeds a town's waves pay are counted with the Legacy in, so the
   section says so (bonuses never stack out of sight); empty in a life with no Legacy. */
// with Land Claims picked it names both sources and says their total, which multiply (the fresh-eyes read of 2026.12.08-2:
// "100% more" beside "50% more" did not say whether a pick makes it 150% or 200%)
export const legacyDeedWords = (held, pick = null) => held > 0 ? 'Your Legacy' + (pick && pick.deeds ? ' and ' + pick.name + ' give' : ' gives') + ' you ' + Math.round((legacyDeedMul(held) * (1 + ((pick && pick.deeds) || 0)) - 1) * 100) + '% more deeds from waves.' : '';
/* "144% more coins": what Legacy held gives, as one share more than the coins without it. */
export const legacyMore = n => Math.round((legacyMul(n) - 1) * 100) + '% more coins';
/* The deeds part on a row of its own under each coins row (fresh-eyes read of 2026.12.07-8: "100% more coins" named half
   of the Legacy, and both parts on one row ran off a phone's side). */
export const LEGACY_DEEDS_ROW = 'Deeds from waves';
// extra: the share a picked side adds (Land Claims), so the row shows the total after a pick
export const legacyDeedsMore = (n, extra = 0) => Math.round((legacyDeedMul(n) * (1 + extra) - 1) * 100) + '% more';
/* A Legacy side's worked example under its line, before it is picked (Words theme 5: Old Trails' line read two ways in
   four wordings, and Land Claims' 50% did not say whether the deeds row would read 150% or 200%). Old Trails names the
   next town not yet founded (foundExample, from foundRule), Land Claims the deeds row's total from the row's own words.
   Empty when there is nothing to show. */
export function legacyExample(game, pairId, side) {
  const x = LEGACY_PERK[pairId] && LEGACY_PERK[pairId][side];
  if (!x) return '';
  const f = foundExample(game, pairId, side);
  // the price after the wave, in the strip's own unit (fix 3j part 2 item 7: the goal "Save coins to open Iron Ridge"
  // at wave 38 read as the perk doing nothing, since the example named only the wave)
  if (f) {
    const price = [f.coins ? fmt(f.coins) + ' coins' : '', f.deeds ? f.deeds + (f.deeds === 1 ? ' deed' : ' deeds') : ''].filter(Boolean).join(' and ');
    return 'Start ' + f.town + ' after wave ' + f.wave + ' in ' + f.from + ', not wave ' + f.base + '.' + (price ? ' It still costs ' + price + '.' : '');
  }
  const have = legacyHeld(game), now = legacyPickDeeds(game);
  // in deeds, not shares (Words theme 7: "50% more" beside "from 100% more to 200% more" read as a mismatch twice, since
  // the shares multiply; a count at one best wave needs no sum), from the charter's own count (waveDeedsAt)
  if (x.deeds && have > 0) {
    // the deeds of 10 waves past the first deed's wave, so the two counts keep the side's share exactly (the read of this
    // box's shots: "best wave 43 pays 5, or 7" counted the first deed too, and 7 is not 50% more than 5)
    const w = DEEDS.wave + 2 * DEEDS.waveStep, m = legacyDeedMul(have), d = f => waveDeedsAt(w, f) - waveDeedsAt(DEEDS.wave, f);
    return 'With your ' + have + ' Legacy, every ' + (w - DEEDS.wave) + ' waves past wave ' + DEEDS.wave + ' pay ' + d(m * (1 + now)) + ' deeds, or ' + d(m * (1 + now + x.deeds)) + ' with ' + x.name + '.';
  }
  // Capital Plans (Words theme 6: "35% less Influence, 312 less in all" read as 312 off each upgrade in two wordings, so
  // its form changed): the first upgrade's price and all of them together, with this side and without, from nodePrice
  if (x.nodeOff) {
    const mine = (game.shared.legacy && game.shared.legacy.picks) || {}, without = { ...mine, [pairId]: null }, withIt = { ...mine, [pairId]: side };
    // one upgrade whose rounded price keeps the share exactly, then the total saved with no total beside it (Words theme
    // 8: 588 against 900 is not 35%, and "the last 2 upgrades cost 65, not 100" read as a share on those two only), so it
    // can be weighed against Old Favors' 150 Influence; else the whole sum (Words theme 7)
    const s = nodeExample(game, withIt, without);
    if (s) return 'So an upgrade priced at ' + s.without + ' Influence costs ' + s.with + '. All ' + s.count + ' upgrades together save you ' + s.saved + ' Influence.';
    return 'All the Capital' + String.fromCharCode(39) + 's upgrades together cost ' + nodesTotal(game, withIt) + ' Influence, not ' + nodesTotal(game, without) + '.';
  }
  return '';
}
/* The Legacy section's one line on what picking does (Words theme 5: "Pick one" said neither whether a pick spends
   Legacy nor whether it can be changed; "Your pick stays" then read as locked or only saved). */
/* The heading over a pair that can be picked, on the deed and the Legacy perks alike (Words theme 6: "Pick one" over
   each pair read as one pick in all, with the pick note above it). */
export const PAIR_PICK = 'Pick one of these two';
/* What a Legacy pick costs and how long it stays, as two rows of the Legacy box, never a sentence (Words theme 8: "Picking
   costs no Legacy. You cannot change a pick until your next Convention." read as prose about the interface). */
// the reads of this box: "Picking costs / No Legacy" read as a broken sentence, and "A pick" alone as a noun with nothing
// before it (or a pickaxe)
export const LEGACY_PICK_ROWS = [['Picking a perk costs', 'Nothing'], ['A picked perk stays', 'Until your next Convention']];
/* The Convention's row for the next Legacy, as have / need (Words theme 8: "At 50 deeds you get 1 more Legacy" read as
   50 in all or 50 more, then "With 5 more deeds, calling gives you 5 Legacy" as one deed a Legacy, and "Get 5 more deeds"
   as deeds the call pays, so after two wordings its form changed). [label, value] */
export const legacyNextRow = game => ['Deeds for 1 more Legacy', deedsHeld(game) + ' / ' + nextLegacyDeeds(game)];
const deedsHeld = game => (game.shared.charter && game.shared.charter.deeds) || 0;
/* What an act pays, on the row of its button, the count inside the line (Words theme 7: "Sign now and get" ended its
   line with the deeds on the row below, read as the deeds held, the third read of it; one form for the charter and the
   Convention). */
export const payWords = (act, n, unit) => act + ' gives you ' + n + ' ' + (unit === 'deed' && n !== 1 ? 'deeds' : unit);
/* Where a charter's deeds come from, in one line under its button ("For best wave 38."), never a row whose count reads as
   the deeds held (Words theme 7). p: deedParts. Empty when it pays nothing. */
export function deedFromWords(town, p) {
  const w = 'best wave ' + town.bestWave, c = fmt(town.ownEarned) + ' coins earned here';
  if (p.wave && p.coins) return p.wave + ' for ' + w + ' and ' + p.coins + ' for ' + c + '.';
  return p.wave ? 'For ' + w + '.' : p.coins ? 'For ' + c + '.' : '';
}
/* Why Sign the charter is gray, on its row (Words theme 7: below the fold on a phone, the button gray with no reason),
   with the coins this town has earned beside the need (the read of its shots: 85K beside a purse of 53.8M had no have),
   in the need's own words, since "This town has earned 0" beside the purse read as false on the next read. */
/* The Deeds box's row while no deed is held (fix 3j part 2 item 4). */
export const DEED_HOW = ['Deeds come from', 'Signing a charter'];
export const signWhen = (n, earned) => 'You can sign at wave ' + n.wave + ' or at ' + fmt(n.coins) + ' coins earned here (' + fmt(earned) + ' so far).';
/* The Perks sheet. ctx: { game, town, leave } where leave('charter') saves and reloads into the new charter. */
export function perksSheet(ctx) {
  const { game, town, leave } = ctx;
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  return body => {
    const sec = (name, ...kids) => { const s = el('div', 'sec'); s.append(el('h3', null, name), ...kids); body.append(s); return s; };
    // the Convention first, once it is offered (M7, the top layer part 2a3): what it starts over and keeps, what it pays
    // now and at the next 10 deeds, and Call with a second tap (the save is backed up before the call)
    if (conventionOffered(game)) {
      const cw = conventionWords(), call = btn('Call the Convention', 'btn small primary', 'callConvention');
      // Polish judgment part 2b: the confirm shows what the call takes. In a short sheet (landscape) the Gone list sat a
      // scroll below "Tap again to call", so the first tap slides the button's row to the top with the list whole under it
      const showGone = () => {
        const body = call.closest('.sheetbody'), gone = document.getElementById('convGone');
        if (!body || !gone) return;
        const v = body.getBoundingClientRect(), g = gone.getBoundingClientRect();
        if (g.bottom > v.bottom + 1) body.scrollTop += r.getBoundingClientRect().top - v.top;
      };
      confirmTap(call, 'Tap again to call', () => { backupSave(game); if (callConvention(game) > 0) leave('convention'); }, showGone);
      const pay = legacyFor(game);
      // "Calling gives you", never "Call now" (Words theme 7: beside the wave bar's Call now it read as one button)
      const r = el('div', 'row signrow'); r.id = 'convCallRow'; r.append(el('small', 'pairhead', payWords('Calling', pay, 'Legacy')), call);
      const rows = el('div', 'explain why'); rows.id = 'legacyRows';
      const add = (l, v) => { const x = el('div'); x.append(el('span', null, l), el('b', null, v)); rows.append(x); return x; };
      add(...legacyNextRow(game)).id = 'legacyNext';
      // Gone and You keep side by side (fix 3d); what Legacy held now is in the You keep list's total, beside the pay row
      const ls = conventionLists(game), lists = el('div', 'convlists');
      for (const [id, head, items] of [['convGone', 'Gone', ls.gone], ['convKeep', 'After calling', ls.keep]]) {
        const col = el('div'); col.id = id; const ul = el('ul');
        for (const t of items) ul.append(el('li', null, t));
        col.append(el('b', null, head), ul); lists.append(col);
      }
      // what comes back, at the foot of the You keep box: that column is the shorter one, so the line adds no height and
      // Sign the charter's reason stays whole on a phone (its shot check, read red with the line under the lists)
      if (ls.again) { const again = el('p', 'again', ls.again); again.id = 'convAgain'; lists.lastChild.append(again); }
      const s = sec('Convention · All your towns', el('p', 'uses', cw.reset + ' ' + cw.source), rows, r, lists);
      s.id = 'conventionSec';
    }
    // in a life after a Convention the sheet opens in every place from the first minute, with only the Legacy perks until
    // this town's charter is offered (M7 part 2b); once it is, the Legacy section sits below the deed perks
    if (!(charterOffered(game) && !isOutpost(town))) {
      const paintL = legacySection(game, sec);
      let accL = 0;
      return dt => { if ((accL += dt) < .3) return; accL = 0; paintL(); };
    }
    // the charter (the perk pairs follow the deeds without a heading of their own: the sheet is called Perks)
    // short rows, not sentences (review of 2026.11.20-5: the deed lines were dense prose), and a button the size of the others
    const now = el('p', 'uses'), sign = btn('Sign the charter', 'btn small primary', 'signCharter');
    const rowOf = box => { const r = el('div'), l = el('span'), v = el('b'); r.append(l, v); box.append(r); return { r, l, v }; };
    const set = (e, t) => { if (e.textContent !== t) e.textContent = t; };
    // where the deeds come from, one line under the button (Words theme 7: rows of "Best wave 38 / 3 deeds" over "You have
    // No deeds yet" read as deeds held)
    const from = el('p', 'uses charterline'); from.id = 'charterFrom';
    const next = el('p', 'uses'); next.id = 'charterNext';
    confirmTap(sign, 'Tap again to sign', () => { if (signCharter(game, town) > 0) leave('charter'); });
    // what a charter is comes first, then what signing pays under its own small heading (review of 2026.11.20-8:
    // "Charter" and "deed" were not explained and the deed rows were hard to read)
    // two plain lines first (clarity fix 9, review 9: the rows alone were unreadable): what you lose and keep, then what a
    // deed does. Only a source that pays has a row, so no row reads "0 deeds" beside the one that pays.
    const cw = charterWords(town.def.name);
    const keepLine = el('p', 'uses', cw.keep); keepLine.id = 'charterKeep';
    const deedLine = el('p', 'uses', cw.deed); deedLine.id = 'charterDeed';
    const shareLine = el('p', 'uses'); shareLine.id = 'charterShares';
    // what signing pays, or why it cannot yet, on the button's own row (clarity fix 8b: pinned to the sheet's foot the
    // button covered the rows in landscape; Words theme 7: the gray button's reason sat under a phone's fold)
    const getHead = el('small', 'pairhead'); getHead.id = 'signHead';
    const r = el('div', 'row signrow'); r.append(getHead, sign);
    // the Legacy's share of the deeds from waves, under where they come from (M7 part 3b), only in a life after a Convention
    const legacyLine = el('p', 'uses', legacyDeedWords(legacyHeld(game), legacyDeedsPick(game))); legacyLine.id = 'charterLegacy'; legacyLine.hidden = !legacyLine.textContent;
    // the button and what it pays first, so a phone shows them under the Convention's section too (Words theme 7); what
    // signing resets follows, and the second tap guards the button
    // the heading names its town (Words theme 8: under the Convention's "coins and deeds are gone", the Charter's "You keep
    // your coins, your deeds" read as the same act)
    sec('Charter · ' + town.def.name, r, from, next, legacyLine, keepLine, shareLine, deedLine, now);
    // the deeds held, and after signing
    const held = el('div', 'explain why'); held.id = 'deedsHeld';
    const have = rowOf(held), after = rowOf(held); after.r.id = 'deedsAfter';
    // where a deed comes from, beside the count while it is 0 (fix 3j part 2 item 4: on a phone the Charter's sign line
    // sits a scroll above, and "Needs 1 deed" under 0 deeds said nothing of how one comes, conv-charter)
    const how = rowOf(held); how.r.id = 'deedsHow'; how.l.textContent = DEED_HOW[0]; how.v.textContent = DEED_HOW[1];
    sec('Deeds', held);
    // the perk pairs
    const pairs = el('div', 'goods perks'); body.append(pairs);
    let sig = '';
    const paint = () => {
      { const s = charterShares(game, town); set(shareLine, s); if (shareLine.hidden !== !s) shareLine.hidden = !s; }
      // the Legacy's deeds share is said once on the sheet (Words theme 8: this line and the Legacy box's Deeds from waves
      // row said it twice): here only while the Convention's section hides that row
      { const h = !legacyLine.textContent || !conventionOffered(game); if (legacyLine.hidden !== h) legacyLine.hidden = h; }
      const p = deedParts(town), n = nextDeed(town), c = game.shared.charter;
      // what signing pays is in Deeds, as the deeds now and after (review of 2026.11.19-12); this line only says when it opens
      // one line says when the next deed comes: the first one opens the button, a later one is worth waiting for (fresh-eyes read of clarity fix 9)
      now.hidden = true;
      // "Best wave", so it never reads as the wave on the top bar after a lost boss (review of 2026.11.19-12)
      set(getHead, p.total ? payWords('Signing', p.total, 'deed') : signWhen(n, town.ownEarned));
      set(from, deedFromWords(town, p)); from.hidden = !p.total;
      set(next, p.total ? 'Wait for wave ' + n.wave + ' or ' + fmt(n.coins) + ' coins earned here to get 1 more deed.' : ''); next.hidden = !p.total;
      sign.disabled = !p.total;
      const more = d => plural(d, 'deed') + ' · ' + Math.round(DEEDS.income * 100 * d) + '% more coins'; // review of 2026.11.20-13: "2 deeds, 50% more coins" ran on
      // "0 deeds", so the row reads as one plain line (fix 3j item 4: "You have No deeds yet")
      set(have.l, 'You have'); set(have.v, c.deeds ? more(c.deeds) : '0 deeds');
      if (how.r.hidden !== !!c.deeds) how.r.hidden = !!c.deeds;
      const t = c.deeds + p.total;
      set(after.l, 'After signing'); set(after.v, p.total ? Math.round(DEEDS.income * 100 * t) + '% more coins' : ''); // the coins only: the deeds signing pays are listed just above (review of 2026.11.20-15: the deed count said twice)
      after.r.hidden = !p.total || !c.deeds; // with no deeds yet it only says the deed line times the deeds above (clarity fix 9)
      // what a deed gives is said once, in the Charter's second line (review of 2026.11.20-12, clarity fix 9)
      const s = c.deeds + JSON.stringify(c.perks);
      if (s === sig) return;
      sig = s; pairs.replaceChildren();
      // only the next locked pair, so a new player meets one perk at a time (review of 2026.11.20-10: Charter, Deeds and
      // perks all arrived on one card)
      let shownLocked = 0;
      for (const [i, pair] of PERKS.entries()) {
        const st = perkState(game, pair.id), box = el('div', 'pair'); box.dataset.pair = pair.id;
        if (st === 'locked' && shownLocked++) continue;
        box.append(el('small', 'pairhead', pairHead(i, st, plural(pair.need, 'deed'))));
        for (const side of ['a', 'b']) {
          const x = pair[side], row = el('div', 'option'), txt = el('div');
          txt.append(el('b', null, x.name), el('span', null, x.about)); row.append(txt);
          if (st === 'open') {
            const go = btn('Pick', 'btn small build'); go.dataset.perk = pair.id + ':' + side;
            confirmTap(go, 'Tap again', () => { if (pickPerk(game, pair.id, side)) paint(); });
            row.append(go);
          } else if (st === side) row.classList.add('running'); // the heading says Your perk
          else if (st !== 'locked') continue; // the side not picked is left out (review of 2026.11.20-5: Fort Town half faded with no reason)
          else row.classList.add('off'); // a pair still locked is dimmed under Needs 2 deeds
          box.append(row);
        }
        pairs.append(box);
      }
    };
    const paintL = legacyHeld(game) > 0 ? legacySection(game, sec) : () => {};
    paint();
    let acc = 0;
    return dt => { if ((acc += dt) < .3) return; acc = 0; paint(); paintL(); };
  };
}

/* The Legacy perks (M7, the top layer part 2b): the Legacy held and what it gives, then each pair as the deed perks show
   theirs (Pick one with a second tap, Your perk, or Needs N Legacy with the Legacy held). Empire-wide, so its heading
   says All your towns. Returns its paint. */
function legacySection(game, sec) {
  const box = el('div', 'goods perks'), rows = el('div', 'explain why'), line = el('div'), l = el('span', null, 'You have'), v = el('b');
  const dline = el('div'), dv = el('b');
  line.append(l, v); dline.append(el('span', null, LEGACY_DEEDS_ROW), dv); rows.append(line, dline);
  // what a pick costs and how long it stays, as rows of the same box (Words theme 8), while a pair is still to pick
  const pickRows = LEGACY_PICK_ROWS.map(([a, b]) => { const x = el('div'); x.append(el('span', null, a), el('b', null, b)); rows.append(x); return x; });
  rows.id = 'legacyRowsNow';
  const s = sec('Legacy · All your towns', rows, box); s.id = 'legacySec';
  let sig = '';
  const paint = () => {
    const have = legacyHeld(game), t = have + ' Legacy · ' + legacyMore(have);
    if (v.textContent !== t) v.textContent = t;
    const dt = legacyDeedsMore(have, legacyPickDeeds(game));
    if (dv.textContent !== dt) dv.textContent = dt;
    // the Convention's section above says the Legacy held once it is offered again (never one fact twice on a card)
    const dup = conventionOffered(game);
    for (const x of [line, dline]) if (x.hidden !== dup) x.hidden = dup;
    const left = LEGACY_PERKS.some(p => { const st = legacyState(game, p.id); return st === 'open' || st === 'locked'; });
    for (const x of pickRows) if (x.hidden !== !left) x.hidden = !left;
    if (rows.hidden !== (dup && !left)) rows.hidden = dup && !left;
    // the towns founded too: Old Trails' example names the next town not yet founded
    const now = have + JSON.stringify((game.shared.legacy && game.shared.legacy.picks) || {}) + Object.keys(game.towns || {}).join();
    if (now === sig) return;
    sig = now; box.replaceChildren();
    for (const [i, pair] of LEGACY_PERKS.entries()) {
      const st = legacyState(game, pair.id), p = el('div', 'pair'); p.dataset.legacy = pair.id;
      // a locked pair names its need beside the Legacy held (have / need)
      p.append(el('small', 'pairhead', pairHead(i, st, pair.need + ' Legacy · You have ' + have, 'Legacy')));
      for (const side of ['a', 'b']) {
        const x = pair[side], row = el('div', 'option'), txt = el('div');
        txt.append(el('b', null, x.name), el('span', null, x.about)); row.append(txt);
        // its worked example, and still once picked unless a row above says the same (Land Claims' deeds row): after a pick
        // Old Trails' line alone read clumsy (fresh-eyes read of this box's shots)
        const ex = st === 'open' || st === 'locked' || (st === side && !x.deeds) ? legacyExample(game, pair.id, side) : '';
        if (ex) { const e = el('span', 'example', ex); e.dataset.example = pair.id + ':' + side; txt.append(e); }
        if (st === 'open') {
          const go = btn('Pick', 'btn small build'); go.dataset.legacyPick = pair.id + ':' + side;
          confirmTap(go, 'Tap again', () => { if (pickLegacy(game, pair.id, side)) paint(); });
          row.append(go);
        } else if (st === side) row.classList.add('running');
        else if (st !== 'locked') continue; // the side not picked is left out, as the deed perks do
        else row.classList.add('off');
        p.append(row);
      }
      box.append(p);
    }
  };
  paint();
  return paint;
}

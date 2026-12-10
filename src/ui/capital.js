/* The Capital's card on the empire map (GDD.md, The Capital): Influence, then two tabs. Contracts: the contract running
   with how far along it is, and the board of offers with Take. Institutions (GDD.md, Institutions): each institution
   with Found (coins), then its next upgrade with Buy (Influence), every cost as have / need, red when short. The rows are built once for each set of contracts and only their words and bars
   change after that, so a tap on Take is never lost to a repaint. Words follow the writing rule in PLAN.md. */
import { GOODS } from '../data/goods.js';
import { TOWNS } from '../data/towns/index.js';
import { capitalOf, capitalOpen, canFoundCapital, foundCapital, takeContract, dropContract, spareRate } from '../core/capital.js';
import { CAPITAL_DEF, CAPITAL_ABOUT } from '../data/capital.js';
import { INSTITUTIONS, boughtText, outpostWords } from '../data/institutions.js';
import { isOutpost } from '../core/economy.js';
import { capitalCalls } from '../core/map.js';
import { treeOf, founded, nodesOf, nextNode, nodeCost, foundCost, foundBlock, nodeBlock, foundInstitution, buyNode, influenceFor, instShown, nodeOff, nodePrice } from '../core/tree.js';
import { LEGACY_PERKS } from '../data/legacy.js';
import { stocksOpen, shareTowns, held, shareBonus, buyPrice, sellPrice, buyBlock, buyShare, sellShares, newsNow } from '../core/stocks.js';
import { STOCKS, NEWS } from '../data/stocks.js';
import { LAWS } from '../data/laws.js';
import { lawsShown, openLaws, lawPicked, pickLaw, pickBlock, nextLaw } from '../core/laws.js';
import { conventionOffered } from '../core/convention.js';
import { fmt, haveWords, priceOver } from './format.js';
import { span, clock } from './sheets.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
/* A line with a small label chip in front ("Next" and what it does), so no dot stands where a colon would go (review of 2026.11.20-5). */
const labeled = (label, text) => { const s = el('span', 'lbline'); s.append(el('i', 'lbl', label), document.createTextNode(text)); return s; };
const setText = (n, s) => { if (n.textContent !== s) n.textContent = s; };
const lower = g => GOODS[g].name.toLowerCase();
const townName = id => (TOWNS[id] && (TOWNS[id].short || TOWNS[id].name)) || id;
/* The Influence you hold, the same words on the card and the map label (review of 2026.11.20-8: "10 Influence" on the
   label read as a contract's pay beside "Influence to spend"). */
export const influenceWords = n => fmt(Math.floor(n)) + ' Influence';
const pays = (game, o) => 'Pays ' + fmt(o.coins) + ' coins and ' + influenceFor(game, o.influence) + ' Influence';
/* The tab the card shows; kept while the card is rebuilt. */
let tab = 'contracts';
export const capitalTab = t => { if (t) tab = t; return tab; };
/* About how long the rest takes at the town's spare rate now, in words. */
// "Done in", so it is never read as a deadline beside a rush contract's clock (review of 2026.11.24-1); "Waiting" only
// on the contract running, not on an offer nobody has taken
function eta(game, o, running = false) {
  const t = game.towns[o.town], r = t ? spareRate(game, t, o.good) : 0, left = Math.max(0, o.need - o.got);
  if (!(r > 1e-6)) return (running ? 'Waiting. ' : '') + townName(o.town) + ' has no spare ' + lower(o.good) + '. Make more ' + lower(o.good) + ' there.';
  const m = left / r / 60;
  return m < 1 ? 'Done in under a minute' : 'Done in about ' + Math.round(m) + ' min';
}

/* The toast when a contract is full. */
/* A running contract's figure, on the card and the map label: "Sent 108 of 270 timber" (review of 2026.11.20-3: the
   label did not say what is sent). */
// the Capital's map label: the good's picture, have / need and a bar, no word (clarity fix 8x: "Sent" and then
// "Contract" were both flagged, so the label shows it instead of naming it). Pinned in test/words.test.js.
export const sentWords = a => fmt(Math.floor(a.got)) + ' / ' + fmt(a.need);
/* The Capital's map label is its name alone since clarity fix 8av2 (src/ui/map.js): "Sent", "Contract", "Delivering"
   and a good's picture with an arrow were each flagged, so the line went, and its card says what runs. */
export const sentShare = a => (a.need > 0 ? Math.max(0, Math.min(1, a.got / a.need)) : 0);
/* The toast when the Capital's town first beats its wave (clarity fix 3b part 2b). */
// what the toast says once only the coins are left (clarity fix 8t: "Iron Ridge's best wave is 30. The Capital costs 25K
// coins." read as a narrator), so it says what the player does next; "You can now build" read as already affordable
export const capitalReadyWords = e => 'Save ' + fmt(e.coins) + ' coins to build the Capital on the Map.';
/* The toast when a rush contract's clock runs out (clarity fix 3b part 3a). */
export const contractMissed = e => 'The rush contract for ' + lower(e.good) + ' ran out of time. The ' + lower(e.good) + ' sent stay at the Capital.';
/* A kind's tag in front of a contract's name, as town orders show Rush (src/ui/sheets.js). */
export const KIND_WORDS = { rush: 'Rush', big: 'Big' };
const named = (o, text) => { const b = el('b'); if (o.kind) b.append(el('i', 'lbl', KIND_WORDS[o.kind])); b.append(document.createTextNode(text)); return b; };
export const contractDone = e => GOODS[e.good].name + ' delivered. You got ' + fmt(e.coins) + ' coins and ' + e.influence + ' Influence.';

/* Two taps for something that throws work away: the first changes the label, the second does it. */
function confirmTap(b, ask, go) {
  const label = b.textContent; let armed = 0;
  b.addEventListener('click', () => {
    if (armed && Date.now() - armed < 4000) { armed = 0; b.textContent = label; b.classList.remove('arm'); go(); return; }
    armed = Date.now(); b.textContent = typeof ask === 'function' ? ask() : ask; b.classList.add('arm');
    setTimeout(() => { if (armed && Date.now() - armed >= 4000) { armed = 0; b.textContent = label; b.classList.remove('arm'); } }, 4100);
  });
}

/* The card's body. sig() changes when a contract is taken, done or dropped (then the card builds a new one). */
/* The Capital card's line once the Convention is offered. */
export const CONVENTION_READY = 'The Convention is ready. Go to a town, tap Perks, then tap Call the Convention.';
export function capitalPanel(game, { changed = () => {}, toast = () => {}, influence = false } = {}) {
  const c = capitalOf(game), box = el('div', 'capital');
  const inf = el('div', 'stat static'), infN = el('b');
  inf.append(el('span', '', 'You have'), infN); // what it is (review of 2026.11.20-3: "Influence 0")
  if (influence) box.append(inf); // on the map it sits under the coins instead (review of 2026.11.20-10: said twice)
  const tabs = el('div', 'captabs'), tabBtn = {};
  // the Shares tab once the Stock Exchange stands (Market depth part 3a)
  if (tab === 'shares' && !stocksOpen(game)) tab = 'contracts';
  // the Laws tab once the first pair of laws opens (M7, the top layer part 1)
  if (tab === 'laws' && !lawsShown(game)) tab = 'contracts';
  const TABS = [['contracts', 'Contracts'], ['institutions', 'Buildings'], ...(stocksOpen(game) ? [['shares', 'Shares']] : []), ...(lawsShown(game) ? [['laws', 'Laws']] : [])];
  for (const [id, label] of TABS) {
    const b = el('button', 'btn small', label); b.id = { contracts: 'capTabContracts', institutions: 'capTabInst', shares: 'capTabShares', laws: 'capTabLaws' }[id];
    b.setAttribute('aria-pressed', String(tab === id));
    b.addEventListener('click', () => { if (tab !== id) { tab = id; changed(); } });
    tabs.append(b); tabBtn[id] = b;
  }
  // once the Convention is offered, one line above the tabs says where its call is (M7, the top layer part 2a3; on the
  // Contracts tab under the tabs it read as a contract note, fresh-eyes read of 2026.12.07-3)
  if (conventionOffered(game)) { const p = el('p', 'uses', CONVENTION_READY); p.id = 'capConvention'; p.style.marginBottom = '8px'; box.append(p); }
  box.append(tabs);
  // the label's gold dot on the tab that wants the player, from the label's own source (theme 3a: the dot was never
  // explained, since the card opened on a running contract while the Buildings tab had Influence to spend)
  const dots = () => { const k = capitalCalls(game); for (const [id, on] of [['contracts', k.contracts], ['institutions', k.buildings], ['laws', !!k.laws]]) { const b = tabBtn[id]; if (!b) continue; if (b.classList.contains('dot') !== on) b.classList.toggle('dot', on); b.classList.add('gold'); } };
  const live = [dots];
  const paint = () => { setText(infN, influenceWords(c.influence)); for (const f of live) f(); };
  const treeSig = () => treeOf(game).founded.join(',') + ':' + INSTITUTIONS.map(i => nodesOf(game, i.id)).join(',');
  if (tab === 'institutions') {
    box.append(institutions(game, live, changed, toast));
    paint();
    return { el: box, paint, sig: () => 'i|' + treeSig() };
  }
  if (tab === 'laws') {
    box.append(lawsList(game, live, changed, toast));
    paint();
    return { el: box, paint, sig: () => 'l|' + openLaws(game).map(l => l.id + (lawPicked(game, l.id) || '')).join(',') };
  }
  if (tab === 'shares') {
    box.append(sharesList(game, live, changed));
    paint();
    return { el: box, paint, sig: () => 's|' + treeSig() + '|' + shareTowns(game).map(t => t.id + held(game, t.id)).join(',') };
  }
  const a = c.active;
  if (a) {
    box.append(el('h3', '', 'Working on'));
    const row = el('div', 'option running'), txt = el('div'), name = named(a, fmt(a.need) + ' ' + lower(a.good) + ' from ' + townName(a.town));
    const got = el('small'), bar = el('i', 'depth'), fill = el('i'), when = el('span');
    // a rush contract's time left is its own line under its name: beside the name, a long name wrapped round it on a
    // phone and the clock sat in the title's middle (Words theme 2 part 2a, 8bi item 5); alone on its line nothing
    // moves as it counts (the live-numbers rule)
    const left = el('small', 'oleft line'); left.id = 'contractLeft';
    bar.append(fill); txt.append(name); if (a.kind === 'rush') txt.append(left);
    txt.append(el('span', '', pays(game, a)), got, bar, when);
    const drop = el('button', 'btn small', 'Give up'); drop.id = 'contractDrop'; // review of 2026.11.20-14: "Drop" was unclear
    confirmTap(drop, () => lostAsk(a), () => { if (dropContract(game)) changed(); });
    row.append(txt, drop); box.append(row);
    live.push(() => {
      setText(got, 'Sent ' + fmt(Math.floor(a.got)) + ' so far'); // the heading above names the amount and the good (review of 2026.11.20-4)
      const w = Math.round(100 * Math.min(1, a.got / a.need)) + '%'; if (fill.style.width !== w) fill.style.width = w;
      // a rush contract shows its clock, in a fixed-width box (the live-numbers rule)
      // the offer's own words, "Must arrive in", so the clock reads as the deadline beside "Done in about 2 min" (Words
      // theme 2 part 2b2: "9:59 left" beside it was two times with no word for which counts); past 9:59 it says the
      // minutes, since the clock stops at 9:59 and read as frozen
      if (a.kind === 'rush') setText(left, 'Must arrive in ' + (a.left > 599 ? Math.ceil(a.left / 60) + ' min' : clock(a.left)));
      setText(when, eta(game, a, true));
    });
  } else box.append(el('p', 'uses', 'No contract running.')); // a state, not a how-to in warning red (review of 2026.11.19-10)
  box.append(el('h3', '', 'Offers')); // not Contracts again under the Contracts tab (review of 2026.11.20-7)
  // what Switch costs is on Switch itself at the first tap ("Lose 120 sent?", lostAsk): the line above the offers that
  // said it read as a rule book (theme 3b, 8bf item 5, capital-phone), and the button already says it in its own words
  const list = el('div', 'goods research');
  if (!c.offers.length) list.append(el('p', 'uses', 'No contracts right now. Build new kinds of buildings in your towns.'));
  for (const o of c.offers) {
    const row = el('div', 'option'), txt = el('div'), when = el('small');
    txt.append(named(o, fmt(o.need) + ' ' + lower(o.good) + ' from ' + townName(o.town)), el('span', '', pays(game, o)), when);
    if (o.kind === 'rush') txt.append(el('small', '', 'Must arrive in ' + span(o.time) + ' or it is lost'));
    const take = el('button', 'btn small build', a ? 'Switch' : 'Take'); take.dataset.contract = o.id;
    const go = () => { if (takeContract(game, o.id)) changed(); };
    if (a) confirmTap(take, () => lostAsk(a), go); else take.addEventListener('click', go); // says what the running one loses (review of 2026.11.20-2)
    row.append(txt, take); list.append(row);
    live.push(() => setText(when, eta(game, o)));
  }
  box.append(list);
  paint();
  return { el: box, paint, sig: () => 'c|' + (c.active ? c.active.id : 0) + '|' + c.offers.map(o => o.id).join(',') };
}

/* What the second tap on Give up or Switch costs: the goods already sent stay at the Capital, unpaid. */
export const lostAsk = a => (a.got >= 1 ? 'Lose ' + fmt(Math.floor(a.got)) + ' sent?' : 'Tap again');

/* "35 Influence" over "have 12", red when short. */
function cost(small, have, need, unit, note = '') { priceOver(small, need, unit, have, note); // the price over what you have, as on every card (review of 2026.11.20-15)
  small.classList.toggle('short', have + 1e-9 < need); }

/* The Institutions tab: one row per institution. Not founded, what it does and Found. Founded, how many upgrades it has
   and the next one with Buy. */
/* The price an upgrade would cost without the Legacy pick that takes a share off, under its price, naming the pick
   ("10 without Capital Plans"), or '' with none (Words theme 8: a sentence over the tabs said the share and no price
   showed it working; bonuses never out of sight, M7 part 3c2). n: the upgrade's place in its branch, from 0. */
export function withoutWords(game, n) {
  if (!(nodeOff(game) > 0)) return '';
  const picks = (game.shared.legacy && game.shared.legacy.picks) || {};
  const by = LEGACY_PERKS.map(p => picks[p.id] && p[picks[p.id]]).filter(x => x && x.nodeOff).map(x => x.name).join(' and ');
  return '(' + fmt(nodePrice(game, n, {})) + ' without ' + by + ')';
}
function institutions(game, live, changed, toast) {
  const list = el('div', 'goods research');
  const say = s => outpostWords(s, Object.values(game.towns).filter(isOutpost).map(t => t.def.short || t.def.name));
  for (const inst of INSTITUTIONS) {
    if (!instShown(game, inst.id)) continue; // the Stock Exchange shows once Thunder Mesa is founded
    const row = el('div', 'option'), txt = el('div'), small = el('small');
    if (!founded(game, inst.id)) {
      txt.append(el('b', '', inst.name), labeled('Once built', say(inst.about)), small);
      const b = el('button', 'btn small build', 'Build'); b.dataset.found = inst.id;
      b.addEventListener('click', () => { if (foundInstitution(game, inst.id)) { toast(inst.name + ' is built.', 4000); changed(); } });
      row.append(txt, b);
      live.push(() => { cost(small, game.shared.purse.coins, foundCost(game), 'coins'); b.disabled = foundBlock(game, inst.id) !== null; });
    } else {
      const n = nodesOf(game, inst.id), node = nextNode(game, inst.id);
      txt.append(el('b', '', inst.name + ' · ' + n + ' of ' + inst.nodes.length + ' upgrades'));
      if (n) txt.append(labeled('Now', say(boughtText(inst, n)))); // what was bought stays on the card (review of 2026.11.19-11)
      if (!node) { txt.append(el('span', '', 'All upgrades done.')); row.append(txt); row.classList.add('off'); }
      else {
        txt.append(labeled('Next', say(node.about)), small);
        const b = el('button', 'btn small build', 'Upgrade'); b.dataset.node = inst.id; // Build, then Upgrade, as a town's buildings (review of 2026.11.20-8: Buy against Build)
        b.addEventListener('click', () => { if (buyNode(game, inst.id)) { toast(inst.name + ' upgraded. ' + say(node.about), 4000); changed(); } });
        row.append(txt, b);
        live.push(() => { cost(small, game.shared.capital.influence, nodeCost(game, inst.id), 'Influence', withoutWords(game, n)); small.dataset.without = inst.id; b.disabled = nodeBlock(game, inst.id) !== null; });
      }
    }
    list.append(row);
  }
  return list;
}

/* What one share adds, in percent, as a player reads it (2, 2.5, 3). */
export const sharePct = game => +(shareBonus(game) * 100).toFixed(1);
/* The Shares tab's first line, the same on every row's sum. */
export const shareLine = game => 'Each share makes its town earn ' + sharePct(game) + '% more coins. Outposts have no shares.';
/* A town's row: how many of its shares are yours, then what they add now (only once you hold one, so a row never says
   "0 of 10" and "No shares yet" both). */
export const countWords = (game, id) => held(game, id) + ' of ' + STOCKS.shares + ' shares';
export const heldWords = (game, id) => { const n = held(game, id); return n ? townName(id) + ' earns ' + +(n * shareBonus(game) * 100).toFixed(1) + '% more coins' : ''; };

/* News on a town's shares (Market depth part 3b): how much it moves the price, in percent. */
const newsPct = f => Math.round(Math.abs(f - 1) * 100);
/* A town's row while news is on there: "Gold strike. Price up 12%. 2:40 left" (empty with no news there). */
export function newsWords(game, id) {
  const n = newsNow(game);
  if (!n || n.town !== id) return '';
  return NEWS.lines[n.kind][n.what] + '. Price ' + (n.kind === 'up' ? 'up ' : 'down ') + newsPct(n.f) + '%. ' + clock(n.left) + ' left';
}
/* The toast when news comes (the 'shares:news' event): "Gold strike in Iron Ridge. Its share price is up 12% for 3 minutes." */
export const newsToast = e => NEWS.lines[e.kind][e.what] + ' in ' + townName(e.town) + '. Its share price is ' + (e.kind === 'up' ? 'up ' : 'down ') + newsPct(e.f) + '% for ' + Math.round(e.left / 60) + ' minutes.';

/* The Shares tab (Market depth part 3a): one row per town, its shares held, what they add, the price of one with
   have / need coins (red when short), what one sells for, and Buy and Sell. */
function sharesList(game, live, changed) {
  const box = el('div', 'shares'), top = el('p', 'uses');
  box.append(top);
  live.push(() => setText(top, shareLine(game)));
  const list = el('div', 'goods research');
  for (const t of shareTowns(game)) {
    const n = held(game, t.id), row = el('div', 'option'), txt = el('div'), price = el('small'), sells = el('small', 'sells'), news = el('small', 'news');
    news.dataset.shareNews = t.id;
    // the news on this town now, right under its count so it reads as the whole row's, hidden while there is none (part 3b)
    txt.append(el('b', '', townName(t.id)), el('span', '', countWords(game, t.id)), news);
    if (n) txt.append(el('span', '', heldWords(game, t.id)));
    if (n < STOCKS.shares) txt.append(price);
    if (n) txt.append(sells);
    const btns = el('div', 'sharebtns');
    const buy = el('button', 'btn small build', 'Buy'); buy.dataset.shareBuy = t.id;
    buy.addEventListener('click', () => { if (buyShare(game, t)) changed(); });
    const sell = el('button', 'btn small', 'Sell'); sell.dataset.shareSell = t.id; sell.disabled = !n;
    sell.addEventListener('click', () => { if (sellShares(game, t, 1) > 0) changed(); });
    btns.append(buy, sell); row.append(txt, btns); list.append(row);
    live.push(() => {
      if (n < STOCKS.shares) cost(price, game.shared.purse.coins, buyPrice(game, t), 'coins each');
      if (n) setText(sells, 'Sells for ' + fmt(sellPrice(game, t)) + ' coins each');
      buy.disabled = buyBlock(game, t) !== null;
      const w = newsWords(game, t.id), nw = newsNow(game);
      setText(news, w); news.hidden = !w;
      news.classList.toggle('up', !!w && nw.kind === 'up'); news.classList.toggle('down', !!w && nw.kind === 'down');
    });
  }
  box.append(list);
  return box;
}

/* The Laws tab (M7, the top layer part 1): each open pair under its name, its two sides with what each does, and Pick
   (a second tap picks, since a pick stays). A picked pair shows its law with Picked, and the other side dimmed. Under
   them, what opens the next pair and the best wave so far there. */
export const nextLawWords = game => {
  const n = nextLaw(game), t = n && game.towns[n.town];
  if (!n) return '';
  // what it has beaten, never "best" beside a map label's lower wave after a loss (fix 3c item 3: "lost wave 20", "Wave
  // 18 On hold" and "Your best there is wave 19" read as three answers twice, so the line changed form)
  return 'Beat wave ' + n.wave + ' in ' + townName(n.town) + ' to open the next pair of laws.'
    + (t ? (t.bestWave ? ' It has beaten up to wave ' + t.bestWave + ' so far.' : ' It has not beaten a wave yet.') : '');
};
/* The toast when a later pair of laws opens (the 'laws:open' event): the first pair has its tip card instead, so it
   gets no toast (a card and a toast would say it twice). On the map the Capital is in view, so it starts there. */
export const lawOpenToast = (e, onMap = false) => (e.pair === LAWS[0].id ? '' : 'A new law is open. ' + (onMap ? 'Tap Capital, then Laws.' : 'Tap Map, then Capital, then Laws.'));
function lawsList(game, live, changed, toast) {
  const box = el('div', 'laws'), list = el('div', 'goods research');
  // where a law acts and that a pick is for good, the two facts the fresh eyes of 2026.12.06-3 missed on the tab
  box.append(el('p', 'uses', 'Laws act in every town and outpost. You cannot change a law once you pick it.'));
  for (const law of openLaws(game)) {
    list.append(el('h3', '', law.name));
    const picked = lawPicked(game, law.id);
    for (const s of ['a', 'b']) {
      const side = law[s], row = el('div', 'option'), txt = el('div');
      row.dataset.law = law.id + ':' + s;
      txt.append(el('b', '', side.name), el('span', '', side.about));
      row.append(txt);
      if (picked === s) { row.classList.add('running'); row.append(el('i', 'lbl picked', 'Picked')); }
      else if (picked) row.classList.add('off');
      else {
        const b = el('button', 'btn small build', 'Pick'); b.dataset.lawPick = law.id + ':' + s;
        // the first tap brings the other side into view, so both are seen before the pick (a landscape card scrolls)
        confirmTap(b, () => { const o = list.querySelector('[data-law="' + law.id + ':' + (s === 'a' ? 'b' : 'a') + '"]'); if (o && o.scrollIntoView) o.scrollIntoView({ block: 'nearest' }); return 'Tap again'; }, () => { if (!pickBlock(game, law.id, s) && pickLaw(game, law.id, s)) { toast(side.name + ' is the law now.', 4000); changed(); } });
        row.append(b);
      }
      list.append(row);
    }
  }
  box.append(list);
  const next = el('p', 'uses'); next.id = 'lawNext';
  box.append(next);
  live.push(() => { const w = nextLawWords(game); setText(next, w); next.hidden = !w; });
  return box;
}

/* The Capital as a sheet, for a device that cannot draw the map (Places): before it is built, what it takes and Build;
   after, the same body as the map card. */
export function capitalSheet(game, toast = () => {}) {
  return body => {
    let panel = null, sig = '';
    const f = CAPITAL_DEF.found, wave = el('p', 'uses'), coins = el('p', 'uses'), b = el('button', 'btn primary buy', 'Build the Capital');
    b.id = 'foundCapital';
    b.addEventListener('click', () => { if (foundCapital(game)) paint(); }); // the sheet itself shows it is built, no toast
    const paint = () => {
      if (!capitalOpen(game)) {
        if (sig !== 'locked') { sig = 'locked'; const row = el('div', 'row'); row.append(b); body.replaceChildren(el('p', 'uses', CAPITAL_ABOUT), wave, coins, row); }
        const t = game.towns[f.from], w = t ? t.bestWave || 0 : 0, c = t ? t.coins : 0;
        setText(wave, 'Beat wave ' + f.wave + ' in ' + townName(f.from) + (w >= f.wave ? ' · Done' : ' · Best so far ' + w));
        setText(coins, fmt(f.coins) + ' coins' + (c >= f.coins ? ' · Done' : ' · You have ' + fmt(c)));
        b.disabled = !canFoundCapital(game);
        return;
      }
      if (!panel || 'open|' + panel.sig() !== sig) { panel = capitalPanel(game, { changed: () => { panel = null; paint(); }, toast, influence: true }); sig = 'open|' + panel.sig(); body.replaceChildren(panel.el); } // influence: no map here, so no Influence under the coins
      panel.paint();
    };
    paint();
    let acc = 0;
    return dt => { if ((acc += dt) < .3) return; acc = 0; paint(); };
  };
}

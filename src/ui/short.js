/* What a tower buy is short of, in one line under its price (the tower and pad cards). Pure: no DOM.
   One line for the whole buy, never one a good: the card's foot trims lines to fit, so with a line a good each screen
   size named a different good, and "Enough aluminum in about 3 minutes" read as ready while rubber was short too
   (clarity fix 8be item 2). The red have / need in the price row above names every good that is short.
   The line, by what holds the buy back most:
     a good nothing brings to this town: build its maker ("Build a Smelter to make copper.");
     a good with no end in sight: what brings more (upgrade the maker here, or the maker in the town it comes from:
       the Mesa's copper comes from Copper Gulch, and "Build a Smelter" named a building it cannot have, clarity fix 8bd
       item 4);
     else how long until every short good is in, and which maker to upgrade to make it sooner. */
import { BUILDINGS, aName } from '../data/buildings.js';
import { GOODS } from '../data/goods.js';
import { TOWNS } from '../data/towns/index.js';
import { shortfall, canPay } from '../core/defense.js';

/* "40 seconds", "3 minutes": not 84 seconds (fresh-eyes read of 2026.11.24-11). */
export const timeWords = s => { const n = s < 60 ? Math.max(1, Math.round(s)) : Math.round(s / 60); return n + (s < 60 ? ' second' : ' minute') + (n === 1 ? '' : 's'); };
const lower = g => GOODS[g].name.toLowerCase();
const list = a => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0]);
/* The building that makes a good in the town that makes it. */
const makerIn = (townId, g) => Object.keys(BUILDINGS).find(id => BUILDINGS[id].makes === g && BUILDINGS[id].town === townId) || null;

/* A wait under this many seconds gets no line: the have / need count above it rises as you watch (clarity fix 8x). */
export const SOON = 20;

export function shortLines(game, town, cost) {
  const all = shortfall(town, cost);
  if (!all.length) return [];
  const imports = (town.def && town.def.imports) || [];
  const from = s => !(s.maker && town.level(s.maker)) && imports.includes(s.good) ? GOODS[s.good].town : null;
  // 1. a good nothing brings here, then one short clause for the other goods short (fix 3j part 2 item 8: "Build a
  // Sawmill to make planks." over a red copper ore too never said how to get the copper ore, fork and fork-frost)
  const none = all.filter(s => !from(s) && !(s.maker && BUILDINGS[s.maker] && town.level(s.maker)));
  if (none.length) {
    const first = none[0], b = first.maker && BUILDINGS[first.maker];
    const head = 'Build ' + (b ? aName(b.name) : 'more') + ' to make ' + lower(first.good) + '.';
    const rest = all.filter(s => s !== first && !from(s)), stuck = rest.find(s => s.seconds === null);
    if (stuck) {
      const sb = stuck.maker && BUILDINGS[stuck.maker];
      return [head + (sb && town.level(stuck.maker) ? ' Upgrade the ' + sb.name + ' to make more ' + lower(stuck.good) + '.' : sb ? ' Build ' + aName(sb.name) + ' to make ' + lower(stuck.good) + '.' : '')];
    }
    const slow = rest.filter(s => s.seconds >= SOON), last = slow.reduce((a, s) => (!a || s.seconds > a.seconds ? s : a), null);
    return [head + (last ? ' Enough ' + list(slow.map(s => lower(s.good))) + ' in about ' + timeWords(last.seconds) + '.' : '')];
  }
  // 2. a good with no end in sight: what brings more
  for (const s of all) {
    const src = from(s);
    if (src) {
      const T = TOWNS[src], name = (T && (T.short || T.name)) || src, other = game && game.towns && game.towns[src], m = makerIn(src, s.good), mb = m && BUILDINGS[m];
      const fix = !mb ? '' : other && !other.level(m) ? ' Build ' + aName(mb.name) + ' there to send some.' : ' Upgrade the ' + mb.name + ' there to send more.';
      return [GOODS[s.good].name + ' comes from ' + name + '.' + fix];
    }
  }
  // every good with no end in sight, each with its maker, and the goods still on their way after it (Words theme 2 part
  // 2b1: "Upgrade the Rubber Farm to make more rubber." over a red aluminum read as if aluminum were fine, fork-sky)
  const stuck = all.filter(s => s.seconds === null);
  if (stuck.length) {
    const makers = [...new Set(stuck.map(s => s.maker))].map(m => 'the ' + BUILDINGS[m].name);
    const rest = all.filter(s => s.seconds !== null && s.seconds >= SOON), last = rest.reduce((a, s) => (!a || s.seconds > a.seconds ? s : a), null);
    return ['Upgrade ' + list(makers) + ' to make more ' + list(stuck.map(s => lower(s.good))) + '.' + (last ? ' Enough ' + list(rest.map(s => lower(s.good))) + ' in about ' + timeWords(last.seconds) + '.' : '')];
  }
  // 3. every short good is on its way: how long until the last is in
  const slow = all.filter(s => s.seconds >= SOON);
  if (!slow.length) return [];
  const last = slow.reduce((a, s) => (s.seconds > a.seconds ? s : a));
  // a status, not a narrator (clarity fix 8a). Words theme 2 part 1a: "Upgrade the Smelter to make copper faster." under
  // "Enough copper and bricks" read as a fix for copper alone, so a line of several goods says the fix is for the wait.
  // With several goods on their way, the fix names the maker of the good that comes in last, which decides the wait,
  // and says what it does for the wait: upgrading the maker of a good that comes in well before
  // the last one does not shorten it (Words theme 3 item 1: with rubber in by 2 minutes and aluminum by 3, "Upgrade the
  // Aluminum Works and the Rubber Farm to make them faster" took a third line, under a phone card's fold and over the
  // landscape stats, and named a building that changes nothing)
  if (slow.length > 1) {
    // one building, the maker of the good in last: two names ran to a third line under a phone card's fold even with both
    // goods in at about the same time (fork-sky, 92 and 98 seconds), and upgrading the last one's maker always shortens it
    return ['Enough ' + list(slow.map(s => lower(s.good))) + ' in about ' + timeWords(last.seconds) + '.' + (last.maker ? ' Upgrade the ' + BUILDINGS[last.maker].name + ' to wait less.' : '')];
  }
  const fix = last.maker ? ' Upgrade the ' + BUILDINGS[last.maker].name + ' to make ' + lower(last.good) + ' faster.' : '';
  return ['Enough ' + list(slow.map(s => lower(s.good))) + ' in about ' + timeWords(last.seconds) + '.' + fix];
}

/* The buildings of this town a short line names, in order, each { id, at, name }: the card makes each name a button
   that opens that building's card (Words theme 2 part 2b1: "Upgrade the Rubber Farm to make more rubber." named a
   building with nothing that led to it, fork-tesla-phone, a stuck finding). Only places on this town's own board; a
   longer name wins over one inside it. */
export function namedPlots(town, text) {
  const plots = Object.keys((town && town.def && town.def.board && town.def.board.plots) || {}).filter(id => BUILDINGS[id]);
  const hits = [];
  for (const id of plots.sort((a, b) => BUILDINGS[b].name.length - BUILDINGS[a].name.length)) {
    const name = BUILDINGS[id].name;
    for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + 1)) if (!hits.some(h => at < h.at + h.name.length && h.at < at + name.length)) hits.push({ id, at, name });
  }
  return hits.sort((a, b) => a.at - b.at);
}

/* What a pick's Choose button says when the pick cannot be paid: the one thing short ("Need rubber", "Need coins"), or
   "Need more" when several are (their red have / need sit in the price above). '' when it can be paid. Words theme 2
   part 1a: two gray Choose buttons read as broken. */
export function chooseNeed(town, cost) {
  const goods = Object.entries(cost.goods || {}).filter(([g, n]) => Math.floor((town.goods[g] || 0) + 1e-9) < n).map(([g]) => lower(g));
  const all = [...(town.coins + 1e-9 < cost.coins ? ['coins'] : []), ...goods];
  return !all.length ? '' : all.length === 1 ? 'Need ' + all[0] : 'Need more';
}

/* One state for a tower's next level, read by the tower card's buy buttons (Upgrade, the two Choose) and by the tower's
   level pill (Marks theme 5: every pill read a bare "1" in ridge-towers while a building's pill wore an up mark, so the
   towers read as not upgradable with every good there). can: the buy goes through now. word: what a gray button says.
   short: the coins are there and a good is not (the pill's red line, as a building's out of materials). */
export function buyState(town, cost) {
  const can = canPay(town, cost);
  return { can, word: can ? '' : chooseNeed(town, cost) || 'Need more', short: !can && town.coins + 1e-9 >= cost.coins };
}

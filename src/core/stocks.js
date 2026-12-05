/* The Stock Exchange (GDD.md, Market, The Stock Exchange; PLAN.md Market depth part 3a). Pure: no DOM, no three.js,
   no Math.random.
   Once Thunder Mesa is founded the Capital can build the Stock Exchange, an institution like the others (its row on
   the Buildings tab, its branch of upgrades). Once it stands, every town (not an outpost) has STOCKS.shares shares.
   The player buys and sells them with coins from the purse on the Capital's Shares tab.
   - Price: STOCKS.minutes of the town's coin income, averaged over STOCKS.avg seconds and never counting what the
     shares themselves add, so a buy never raises the next share's price. It never falls under STOCKS.keep of the
     highest it has been, nor under STOCKS.floor, nor under STOCKS.found of what founding the town cost (a town just
     founded earns almost nothing yet, and its shares are not a gift).
   - A buy costs the price plus half the spread, a sale pays the price less half the spread: a buy and a sale at once
     always lose coins (the M6a target: no buy-and-sell loop earns coins).
   - Each share held makes its town earn STOCKS.bonus more coins (the named source "Shares" on the town's income, so
     the explain view lists it), times the Stock Exchange's upgrades (the empire stat 'share').
   - A town's charter sells its shares first, at the price before the charter (src/core/charter.js).
   - Nothing but the player buys or sells: Auto and the goal strip never do (players stay in control).
   - News (part 3b): once the Stock Exchange stands, one piece of news at a time (a gold strike, a fire) moves one town's
     price by NEWS.up or NEWS.down for NEWS.last seconds, from its own random stream (s.rng). It never takes the price
     under the floor and never counts toward the best price. It never moves a town's income.
   Empire-wide state: game.shared.stocks = { held: { town: n }, rate: { town: base coins a second }, best: { town:
   highest price }, seen: { town: own coins earned at the last step }, news: the news on now or null, rng, wait: seconds
   to the next news, lastNews: the town the last news fell on }. Coins paid for shares leave the purse and
   come back when sold; they are never a town's earnings (deeds count only what a town earned).
   Events: 'shares:buy' { town, n, coins }, 'shares:sell' { town, n, coins, charter }, 'shares:news' { town, kind, what,
   f, left }, 'shares:newsend' { town, kind }. */
import { STOCKS, NEWS } from '../data/stocks.js';
import { Rng } from './rng.js';
import { isOutpost } from './economy.js';
import { capitalOpen } from './capital.js';
import { founded } from './tree.js';

export const STOCKS_ID = 'stocks';
const S = game => game.shared.stocks;
/* The Stock Exchange can be built: Thunder Mesa is founded and the Capital stands. */
export const stocksSight = game => !!game.towns[STOCKS.opens] && capitalOpen(game);
/* The Stock Exchange stands. */
export const stocksOpen = game => capitalOpen(game) && founded(game, STOCKS_ID);
/* The towns that have shares, in the order they were opened. */
export const shareTowns = game => Object.values(game.towns).filter(t => !isOutpost(t));
export const held = (game, id) => (S(game).held[id] || 0);
/* How much more coins one share makes its town earn now (0.02 is 2%). */
export const shareBonus = game => STOCKS.bonus * (game.mods ? game.mods.factor('share') : 1);
/* The factor the shares put on a town's income. */
export const sharesFactor = (game, id) => 1 + held(game, id) * shareBonus(game);

/* What founding a town cost in coins (0 for the first town). */
const foundCoins = town => (town.def && town.def.found && town.def.found.coins) || 0;
/* The least a town's share can cost: STOCKS.keep of its best, STOCKS.found of its founding price, and never under
   STOCKS.floor. */
export const shareFloor = (game, town) => Math.max(STOCKS.floor, foundCoins(town) * STOCKS.found, (S(game).best[town.id] || 0) * STOCKS.keep);
/* The price of one share without news: its town's income, never under the floor. */
export function basePrice(game, town) {
  const now = (S(game).rate[town.id] || 0) * 60 * STOCKS.minutes;
  return Math.max(shareFloor(game, town), now);
}
/* The news on now: { town, kind ('up' or 'down'), what (an index into NEWS.lines[kind]), f, left (seconds) }, or null. */
export const newsNow = game => (game.shared.stocks && game.shared.stocks.news) || null;
/* What the news on now does to a town's price (1: no news there). */
export const newsFactor = (game, id) => { const n = newsNow(game); return n && n.town === id ? n.f : 1; };
/* The price of one share now (no spread): the base price times the news, never under the floor. News never counts
   toward the best price, so it never lifts the floor. */
export function sharePrice(game, town) {
  const b = basePrice(game, town), f = newsFactor(game, town.id);
  return f === 1 ? b : Math.max(shareFloor(game, town), b * f);
}
export const buyPrice = (game, town) => sharePrice(game, town) * (1 + STOCKS.spread / 2);
export const sellPrice = (game, town) => sharePrice(game, town) * (1 - STOCKS.spread / 2);
/* What every share the player holds would sell for now. */
export const sharesWorth = game => shareTowns(game).reduce((n, t) => n + held(game, t.id) * sellPrice(game, t), 0);

/* Why one share of a town cannot be bought now: 'closed', 'outpost', 'max', 'coins', or null. */
export function buyBlock(game, town) {
  if (!town || !stocksOpen(game)) return 'closed';
  if (isOutpost(town)) return 'outpost';
  if (held(game, town.id) >= STOCKS.shares) return 'max';
  if (game.shared.purse.coins + 1e-9 < buyPrice(game, town)) return 'coins';
  return null;
}
export function buyShare(game, town) {
  if (buyBlock(game, town)) return false;
  const c = buyPrice(game, town), s = S(game);
  game.shared.purse.coins -= c;
  s.held[town.id] = held(game, town.id) + 1;
  applyShares(game, town);
  game.bus.emit('shares:buy', { town: town.id, n: 1, coins: c });
  return true;
}
/* Sell n shares of a town (all of them when n is omitted). Returns the coins paid. */
export function sellShares(game, town, n = Infinity, charter = false) {
  const s = S(game), have = town ? held(game, town.id) : 0, k = Math.min(have, n);
  if (!(k > 0)) return 0;
  const c = k * sellPrice(game, town);
  game.shared.purse.coins += c;
  s.held[town.id] = have - k;
  if (!s.held[town.id]) delete s.held[town.id];
  applyShares(game, town);
  game.bus.emit('shares:sell', { town: town.id, n: k, coins: c, charter });
  return c;
}
/* Put the shares on a town's income. Safe to run again: it sets, never adds. */
export function applyShares(game, town) {
  if (!town || !town.mods) return;
  const f = isOutpost(town) ? 1 : sharesFactor(game, town.id);
  town.mods.set('income', 'Shares', { mul: f });
  mark(town, f);
}
/* The factor last put on a town, kept off the save (not enumerable): the step puts it on again only when it changed. */
const mark = (town, f) => Object.defineProperty(town, 'shareMul', { value: f, writable: true, enumerable: false, configurable: true });
export function applyAllShares(game) { for (const t of Object.values(game.towns)) applyShares(game, t); }

/* Follow each town's income: the coins it earned this step, less what its shares added, into an average. */
function follow(game, town, dt) {
  const s = S(game), own = town.ownEarned || 0, last = s.seen[town.id];
  s.seen[town.id] = own;
  if (last === undefined || own < last || !(dt > 0)) return; // a new town, or a charter just reset it
  const base = (own - last) / sharesFactor(game, town.id), k = Math.exp(-dt / STOCKS.avg);
  s.rate[town.id] = (s.rate[town.id] || 0) * k + (base / dt) * (1 - k);
  const p = (s.rate[town.id] || 0) * 60 * STOCKS.minutes;
  if (p > (s.best[town.id] || 0)) s.best[town.id] = p;
}

/* Bad news can fall on a town only while its price would stay over the floor. */
export const canFall = (game, town) => basePrice(game, town) * NEWS.down >= shareFloor(game, town);

/* Start the next piece of news, from the news's own random stream (s.rng, so the market's booms and every town's luck
   stay as they were). */
function startNews(game) {
  const s = S(game), r = Rng.from(s.rng), all = shareTowns(game), other = all.filter(t => t.id !== s.lastNews), list = other.length ? other : all;
  s.wait = r.range(NEWS.gap[0], NEWS.gap[1]);
  if (!list.length) { s.rng = r.state; return; }
  const town = r.pick(list), bad = r.chance(NEWS.bad) && canFall(game, town), kind = bad ? 'down' : 'up';
  const what = r.int(NEWS.lines[kind].length);
  s.rng = r.state;
  s.news = { town: town.id, kind, what, f: bad ? NEWS.down : NEWS.up, left: NEWS.last };
  s.lastNews = town.id;
  game.bus.emit('shares:news', { town: town.id, kind, what, f: s.news.f, left: NEWS.last });
}
/* Move the news clock on by dt seconds (any size: catch-up chunks are a minute). It runs only once the Stock Exchange
   stands. */
export function newsTick(game, dt) {
  if (!stocksOpen(game)) return;
  const s = S(game);
  if (!s.rng) s.rng = new Rng(game.seed + ':news').state;
  if (!(s.wait >= 0)) s.wait = NEWS.first;
  while (dt > 1e-9) {
    const end = s.news ? s.news.left : Infinity, step = Math.min(dt, end, Math.max(0, s.wait));
    dt -= step; s.wait -= step;
    if (s.news) { s.news.left -= step; if (s.news.left <= 1e-9) { const n = s.news; s.news = null; game.bus.emit('shares:newsend', { town: n.town, kind: n.kind }); } }
    if (s.wait <= 1e-9) startNews(game);
  }
}

export const stocks = {
  id: 'stocks',
  setup(game) { if (!game.shared.stocks) game.shared.stocks = { held: {}, rate: {}, best: {}, seen: {}, news: null }; },
  tick(dt, game) { newsTick(game, dt); },
  init(town, game) { applyShares(game, town); },
  load(town, game) {
    const s = S(game);
    for (const k of ['held', 'rate', 'best', 'seen']) s[k] = s[k] || {};
    applyShares(game, town);
  },
  step(town, dt, game) {
    if (isOutpost(town)) return;
    follow(game, town, dt);
    // the Stock Exchange's upgrades change the bonus: put it on again only when it changed (setting a source clears
    // the town's stat sums, which the simulation reads many times a step)
    const f = sharesFactor(game, town.id);
    if (town.shareMul !== f) { town.mods.set('income', 'Shares', { mul: f }); mark(town, f); }
  },
};

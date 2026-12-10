/* The bots play shares (PLAN.md M7, Market depth part 3c1). Pure helpers over the core, no screen.
   The Stock Exchange opens with Thunder Mesa (src/core/stocks.js). The active player on the road to Radium Springs
   (toRadium in tools/balance.js):
   - founds the Stock Exchange once it is not saving and the price is no more than TREE_SAVE_MINUTES of what every town
     earns, as it founds the other institutions (it is left out of TREE_ORDER, so mesa-road's Mesa hour, which the
     Radium games start from, plays as before);
   - buys the Stock Exchange's upgrades with Influence only once the University has the upgrades Radium Springs asks for
     (those come first, since they gate the town);
   - while it saves for Radium Springs, parks the coins it is saving in shares: once a minute it buys the share that
     earns the most for its price (the share's coins a minute over its price, plus how fast the town's income grows), and
     keeps PARK_KEEP minutes of the empire's income in the purse for the towers that still buy while it saves;
   - sells every share once the purse and the shares together pay the price, so the save ends as it would have.
   The run's record (out.shares) keeps each buy and sale, the trades' net, the coins the shares added to the towns'
   income, and the empire's coins over the same stretch, which tools/radium-road.js reports and gates (SHARE_MOST). */
import { stocksOpen, stocksSight, shareTowns, buyBlock, buyShare, sellShares, buyPrice, sharesWorth, shareBonus, held, sharesFactor } from '../src/core/stocks.js';
import { foundBlock, foundInstitution, foundCost, nodeBlock, buyNode, founded } from '../src/core/tree.js';
import { nodesHeld } from '../src/core/empire.js';

export const PARK_KEEP = 3;
/* The coins the shares add plus the trades' net stay under this share of the empire's coins over the run (the box's gate:
   the shares never carry more than a fifth of the empire's coins). */
export const SHARE_MOST = .2;
/* The minutes back a town's growth is read over. */
export const GROW_MINUTES = 10;

/* The shares-first player (Market depth part 3c2a, `--who shares` in tools/strategy-empire.js): the active player's game
   until Thunder Mesa's first hour ends, then it saves for the Stock Exchange as soon as it is in sight (no TREE_SAVE_MINUTES
   line), and once it stands shares come before buildings, on to an hour of Radium Springs:
   - while its town is calm and no other save waits (a town's, the Stock Exchange's, the strip's building), its coins
     wait for the next share (shareWait, play()'s `wait`): the buildings in every town wait, and the towers buy only when
     the defense is short (as in a goal save, but a goal save holds the towers too);
   - once a minute it buys every share it can with the purse (FIRST_KEEP minutes of income kept: none, since the wait
     must end at the buy; at 1 minute on seed 1 the coins in a new Radium Springs waited 8 minutes at 1.0-1.4M for a 1.2M
     share and never bought it, while the towers spent what came over, PLAN.md rule 14);
   - in a town's first RICH_WAVES waves (tools/balance.js) the coins never wait for a share: a new town's towers come
     first, as the economy player's do (`rich`); without it Radium Springs' wave 10 came at 9.2-9.6 min on 3 of 6 seeds;
   - while it saves for Radium Springs it parks and sells as every player does.
   Decided in the open (2026-12-04): the box's first rule, shares with "every coin its towers and buildings do not need",
   played exactly as the active player on seed 1, since the bots spend each coin the second it comes and the purse never
   held 5 minutes of income outside a save. */
export const FIRST_KEEP = 0;
/* The coins wait for a share while one is left to buy whose price is no more than SHARE_SAVE_MINUTES of the empire's
   income (as a goal save waits for GOAL_SAVE_MINUTES). */
export const SHARE_SAVE_MINUTES = 6;
export function shareWait(g, r) {
  if (!stocksOpen(g) || r.savingNow || r.goalSave) return false;
  const all = r.all || 0;
  return shareTowns(g).some(t => !buyBlock(g, t) || buyBlock(g, t) === 'coins' && buyPrice(g, t) <= SHARE_SAVE_MINUTES * all);
}
/* 'shares' plays as the active player with shares first: [strategy, first]. */
export const asStrategy = who => (who === 'shares' ? ['active', true] : [who, false]);

/* A fresh record for one run. */
export const shareRecord = () => ({ trades: [], spent: 0, back: 0, added: 0, earned: 0, own: {}, last: null, hist: [], park: 0, founded: null });

/* What one share of a town earns a minute for each coin of its price now, plus its income's growth a minute. */
export function shareScore(g, town, hist) {
  const s = g.shared.stocks, rate = s.rate[town.id] || 0, p = buyPrice(g, town);
  if (!(p > 0)) return 0;
  const back = hist.length >= GROW_MINUTES ? hist[hist.length - GROW_MINUTES][town.id] || 0 : 0;
  const grow = back > 0 ? Math.max(0, (rate - back) / back / GROW_MINUTES) : 0;
  return shareBonus(g) * rate * 60 / p + grow;
}

/* The Stock Exchange is in sight, not founded, and its price is no more than treeMinutes of what every town earns: the
   player saves for it (toRadium's save, r.saveFor 'stocks'), since the purse is spent as it comes in (PLAN.md rule 136). */
export const stocksSave = (g, r, treeMinutes) => stocksSight(g) && !founded(g, 'stocks') && [null, 'coins'].includes(foundBlock(g, 'stocks')) && foundCost(g) <= treeMinutes * (r.all || 0);

/* Once a minute on the road to Radium Springs. price: the coins the save is for; treeMinutes: TREE_SAVE_MINUTES;
   uniNeed: the University upgrades Radium Springs asks for. */
export function sharesTick(g, r, rec, { price, treeMinutes, uniNeed, at, first = false }) {
  // the coins the shares added to each town's income since the last minute, and the empire's coins
  for (const t of shareTowns(g)) {
    const own = t.ownEarned || 0, last = rec.own[t.id];
    rec.own[t.id] = own;
    if (last !== undefined && own > last) rec.added += (own - last) * (1 - 1 / sharesFactor(g, t.id));
  }
  if (rec.last !== null && g.earned > rec.last) rec.earned += g.earned - rec.last;
  rec.last = g.earned;
  rec.at = at;
  const s = g.shared.stocks;
  if (s) { rec.hist.push(Object.assign({}, s.rate)); if (rec.hist.length > GROW_MINUTES + 1) rec.hist.shift(); }
  if (!stocksSight(g)) return;
  const all = r.all || 0;
  if (!founded(g, 'stocks')) {
    if ((!r.savingNow || r.saveFor === 'stocks') && !foundBlock(g, 'stocks') && foundCost(g) <= treeMinutes * all && foundInstitution(g, 'stocks')) rec.founded = at();
    return;
  }
  if (nodesHeld(g, 'university') >= uniNeed) while (!nodeBlock(g, 'stocks') && buyNode(g, 'stocks')) (rec.nodes ||= []).push(at());
  if (!stocksOpen(g)) return;
  const purse = g.shared.purse;
  // shares first: while the coins wait for a share (r.shareSave, play()'s wait), they go into shares
  if (first && !r.savingNow && !r.goalSave) { if (r.shareSave) parkOver(g, rec, FIRST_KEEP * all); return; }
  if (!r.savingNow || r.saveFor === 'stocks') return;
  // the save is in reach: sell every share
  if (purse.coins + sharesWorth(g) >= price) {
    for (const t of shareTowns(g)) {
      const n = held(g, t.id);
      if (!n) continue;
      const c = sellShares(g, t);
      rec.back += c;
      rec.trades.push([at(), 'sell', t.id, n, Math.round(c)]);
    }
    return;
  }
  // park what the save holds over PARK_KEEP minutes of income
  parkOver(g, rec, PARK_KEEP * all);
}

/* Buys shares a share at a time, in the share that earns the most, while the purse keeps `keep` coins after the buy. */
function parkOver(g, rec, keep) {
  const purse = g.shared.purse;
  for (let i = 0; i < 40; i++) {
    const best = shareTowns(g).filter(t => !buyBlock(g, t)).sort((a, b) => shareScore(g, b, rec.hist) - shareScore(g, a, rec.hist))[0];
    if (!best || purse.coins - buyPrice(g, best) < keep) break;
    const c = buyPrice(g, best);
    if (!buyShare(g, best)) break;
    rec.spent += c;
    rec.trades.push([rec.at(), 'buy', best.id, 1, Math.round(c)]);
  }
  rec.park = Math.max(rec.park, sharesWorth(g));
}

/* The run's share summary: the trades' net (what the sales paid less what the buys cost, with shares still held at
   their sale price), the coins the shares added, and their part of the empire's coins. */
export function shareSummary(g, rec) {
  const worth = stocksOpen(g) ? sharesWorth(g) : 0, net = rec.back + worth - rec.spent;
  const buys = rec.trades.filter(x => x[1] === 'buy'), towns = {};
  for (const x of buys) towns[x[2]] = (towns[x[2]] || 0) + 1;
  return { founded: rec.founded, buys: buys.length, towns, spent: Math.round(rec.spent), back: Math.round(rec.back), held: Math.round(worth), net: Math.round(net), added: Math.round(rec.added), earned: Math.round(rec.earned), park: Math.round(rec.park), part: rec.earned > 0 ? (Math.max(0, net) + rec.added) / rec.earned : 0, first: buys.length ? buys[0][0] : null, sold: (rec.trades.find(x => x[1] === 'sell') || [null])[0] };
}

/* Evaluation 3 fix 3e (REVIEW.md theme 6): the shares-first player plays the active player's game to the end of the
   Mesa's first hour by design (asStrategy), so tools/strategy-empire.js prints its Capital, Silver Falls and Thunder Mesa
   as the active player's and gates it at Radium Springs alone. This holds it to that: on every seed where both ran, those
   three times are the active run's to the second, or the line says to gate them again. */
export const SAME_TO_MESA = { shares: 'active' };
export function sharesCopied(runs, h = x => x == null ? 'never' : (x / 3600).toFixed(2) + ' h') {
  const out = [];
  for (const [w, of] of Object.entries(SAME_TO_MESA)) for (const x of runs.filter(y => y.who === w)) {
    const a = runs.find(y => y.who === of && y.seed === x.seed);
    if (a && (a.capital !== x.capital || a.falls !== x.falls || a.mesa !== x.mesa)) out.push(`${w} ${x.seed}: its Capital, Silver Falls and Thunder Mesa (${h(x.capital)}, ${h(x.falls)}, ${h(x.mesa)}) differ from the ${of} run's (${h(a.capital)}, ${h(a.falls)}, ${h(a.mesa)}), so it no longer copies them: take it out of SAME_TO_MESA and gate them`);
  }
  return out;
}

/* The shares-first player plays its own game (part 3c2a): on every seed where both ran, its shares run bought more
   shares than the active player's, and its first buy came before the active player's (the box's first rule, shares
   with the coins nothing else needed, played exactly as the active player on seed 1). runs: strategy-empire's results
   ({ who, seed, shares }). Returns the seeds where it did not, as lines for the gate. */
export function sharesDistinct(runs) {
  const out = [];
  for (const x of runs.filter(y => y.who === 'shares')) {
    const a = runs.find(y => y.who === 'active' && y.seed === x.seed);
    if (!a || !a.shares || !x.shares) continue;
    const early = x.shares.first != null && (a.shares.first == null || x.shares.first < a.shares.first);
    if (x.shares.buys <= a.shares.buys || !early) out.push(`shares ${x.seed}: played as the active player (${x.shares.buys} shares bought, the active player ${a.shares.buys}; first buy ${x.shares.first == null ? 'never' : (x.shares.first / 3600).toFixed(2) + ' h'})`);
  }
  return out;
}

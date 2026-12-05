// The bots play shares (Market depth part 3c1, tools/shares.js): the active player saves for and founds the Stock
// Exchange once Thunder Mesa opens it, parks the Radium Springs save in shares while keeping PARK_KEEP minutes of
// income in the purse, and sells every share once the purse and the shares together pay the price.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { foundTown } from '../src/core/empire.js';
import { foundCapital } from '../src/core/capital.js';
import { founded, foundCost } from '../src/core/tree.js';
import { held, sharesWorth, buyPrice, shareTowns, buyShare } from '../src/core/stocks.js';
import { CAPITAL_DEF } from '../src/data/capital.js';
import { shareRecord, sharesTick, shareSummary, stocksSave, PARK_KEEP, FIRST_KEEP, SHARE_SAVE_MINUTES, asStrategy, shareWait, sharesDistinct } from '../tools/shares.js';

function empire(seed, mesa = true) {
  const g = newGame(seed, 'gulch');
  g.town.bestWave = 20; g.shared.purse.coins = 1e9;
  foundTown(g, 'ridge');
  g.towns.ridge.bestWave = CAPITAL_DEF.found.wave;
  foundCapital(g);
  if (mesa) g.addTown('mesa');
  for (const t of Object.values(g.towns)) if (t.waves) t.waves.hold = true;
  for (const t of shareTowns(g)) g.shared.stocks.rate[t.id] = 1000; // 60K a minute each
  return g;
}
const at = () => 0;
const opts = { price: 6e6, treeMinutes: 10, uniNeed: 99, at };

test('the bot saves for the Stock Exchange only once Thunder Mesa opens it, and founds it with the coins', () => {
  const g0 = empire('sb0', false), r = { all: 1e6 };
  assert.equal(stocksSave(g0, r, 10), false, 'not before the Mesa');
  const g = empire('sb1');
  assert.equal(stocksSave(g, { all: foundCost(g) / 20 }, 10), false, 'not while it costs over 10 minutes of income');
  assert.equal(stocksSave(g, r, 10), true);
  g.shared.purse.coins = foundCost(g) - 1;
  const rec = shareRecord();
  sharesTick(g, { all: 1e6, savingNow: true, saveFor: 'stocks' }, rec, opts);
  assert.equal(founded(g, 'stocks'), false, 'not without the coins');
  g.shared.purse.coins = foundCost(g);
  sharesTick(g, { all: 1e6, savingNow: true, saveFor: 'stocks' }, rec, opts);
  assert.equal(founded(g, 'stocks'), true);
  assert.equal(stocksSave(g, r, 10), false, 'no save once it stands');
});

test('while it saves for a town the bot parks coins in shares, keeps a cushion, and sells all once the save is in reach', () => {
  const g = empire('sb2'), rec = shareRecord(), all = 200e3;
  g.shared.purse.coins = 1e7; sharesTick(g, { all: 1e6 }, rec, opts); // founds it
  assert.equal(founded(g, 'stocks'), true);
  // not saving: no shares
  g.shared.purse.coins = 3e6;
  sharesTick(g, { all, savingNow: false }, rec, opts);
  assert.equal(sharesWorth(g), 0);
  // saving for the Stock Exchange itself: no shares either
  sharesTick(g, { all, savingNow: true, saveFor: 'stocks' }, rec, opts);
  assert.equal(sharesWorth(g), 0);
  // saving for Radium Springs: parks all but PARK_KEEP minutes of income
  sharesTick(g, { all, savingNow: true, saveFor: 'radium' }, rec, opts);
  const n = shareTowns(g).reduce((s, t) => s + held(g, t.id), 0);
  assert.ok(n > 0, 'bought shares');
  assert.ok(g.shared.purse.coins >= PARK_KEEP * all, 'kept the cushion');
  assert.ok(g.shared.purse.coins - Math.min(...shareTowns(g).map(t => buyPrice(g, t))) < PARK_KEEP * all, 'parked all it could');
  // the save in reach: every share is sold
  g.shared.purse.coins = opts.price - sharesWorth(g) + 1;
  sharesTick(g, { all, savingNow: true, saveFor: 'radium' }, rec, opts);
  assert.equal(sharesWorth(g), 0);
  assert.ok(g.shared.purse.coins >= opts.price);
  const x = shareSummary(g, rec);
  assert.equal(x.buys, n);
  assert.ok(x.net < 0, 'a park with no time between loses the spread');
});

// Market depth part 3c2a: the shares-first player (`--who shares` in tools/strategy-empire.js)
test('shares first: with no save waiting the bot buys shares with every coin over FIRST_KEEP minutes of income', () => {
  const g = empire('sb3'), rec = shareRecord(), all = 200e3, o = Object.assign({}, opts, { first: true });
  g.shared.purse.coins = 1e7; sharesTick(g, { all: 1e6 }, rec, o);
  assert.equal(founded(g, 'stocks'), true);
  g.shared.purse.coins = 3e6;
  sharesTick(g, { all, savingNow: false }, rec, o);
  assert.equal(sharesWorth(g), 0, 'no buy while the coins were not waiting for a share');
  sharesTick(g, { all, savingNow: false, shareSave: true }, rec, o);
  assert.ok(sharesWorth(g) > 0, 'bought shares with no save');
  assert.ok(g.shared.purse.coins >= FIRST_KEEP * all, 'kept FIRST_KEEP minutes');
  assert.ok(g.shared.purse.coins - Math.min(...shareTowns(g).map(t => buyPrice(g, t))) < FIRST_KEEP * all, 'bought all it could');
  // a goal save or the Stock Exchange's own save waits: no buy
  const w = sharesWorth(g);
  g.shared.purse.coins = 3e6;
  sharesTick(g, { all, savingNow: false, goalSave: true, shareSave: true }, rec, o);
  sharesTick(g, { all, savingNow: true, saveFor: 'stocks', shareSave: true }, rec, o);
  assert.equal(sharesWorth(g), w, 'no buy while a save waits');
  // the active player (first off) buys nothing with no save
  const g2 = empire('sb4'), rec2 = shareRecord();
  g2.shared.purse.coins = 1e7; sharesTick(g2, { all: 1e6 }, rec2, opts);
  g2.shared.purse.coins = 3e6;
  sharesTick(g2, { all, savingNow: false, shareSave: true }, rec2, opts);
  assert.equal(sharesWorth(g2), 0);
});

test('shares first plays as the active player, and the others as themselves', () => {
  assert.deepEqual(asStrategy('shares'), ['active', true]);
  assert.deepEqual(asStrategy('minmax'), ['minmax', false]);
});

test('shares first: the coins wait for a share within SHARE_SAVE_MINUTES of income, never during another save', () => {
  const g = empire('sb5'), rec = shareRecord(), o = Object.assign({}, opts, { first: true });
  assert.equal(shareWait(g, { all: 1e6 }), false, 'not before the Stock Exchange stands');
  g.shared.purse.coins = 1e7; sharesTick(g, { all: 1e6 }, rec, o);
  g.shared.purse.coins = 0;
  const cheap = Math.min(...shareTowns(g).map(t => buyPrice(g, t)));
  assert.equal(shareWait(g, { all: cheap / SHARE_SAVE_MINUTES * 1.01 }), true);
  assert.equal(shareWait(g, { all: cheap / SHARE_SAVE_MINUTES * .99 }), false, 'too dear for the income');
  assert.equal(shareWait(g, { all: 1e9, savingNow: true }), false, 'a town save comes first');
  assert.equal(shareWait(g, { all: 1e9, goalSave: true }), false, 'the strip building comes first');
  // every share held: nothing to wait for
  g.shared.purse.coins = 1e12;
  for (const t of shareTowns(g)) while (buyShare(g, t));
  assert.equal(shareWait(g, { all: 1e9 }), false);
});

test('the shares-first gate fails a shares run that played as the active player', () => {
  const run = (who, seed, buys, first) => ({ who, seed, shares: { buys, first } });
  assert.deepEqual(sharesDistinct([run('active', 1, 7, 49000), run('shares', 1, 22, 42500)]), []);
  assert.equal(sharesDistinct([run('active', 1, 7, 49000), run('shares', 1, 7, 49000)]).length, 1, 'the same game');
  assert.equal(sharesDistinct([run('active', 2, 7, 49000), run('shares', 2, 30, 49000)]).length, 1, 'bought only in the Radium save');
  assert.deepEqual(sharesDistinct([run('shares', 3, 0, null)]), [], 'no active run on that seed to compare');
});

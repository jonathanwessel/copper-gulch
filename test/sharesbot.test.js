// The bots play shares (Market depth part 3c1, tools/shares.js): the active player saves for and founds the Stock
// Exchange once Thunder Mesa opens it, parks the Radium Springs save in shares while keeping PARK_KEEP minutes of
// income in the purse, and sells every share once the purse and the shares together pay the price.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { foundTown } from '../src/core/empire.js';
import { foundCapital } from '../src/core/capital.js';
import { founded, foundCost } from '../src/core/tree.js';
import { held, sharesWorth, buyPrice, shareTowns } from '../src/core/stocks.js';
import { CAPITAL_DEF } from '../src/data/capital.js';
import { shareRecord, sharesTick, shareSummary, stocksSave, PARK_KEEP } from '../tools/shares.js';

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

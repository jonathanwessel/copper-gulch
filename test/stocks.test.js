// The Stock Exchange (Market depth part 3a, src/core/stocks.js): it opens with Thunder Mesa, shares are bought and sold
// with coins from the purse, a buy and a sale at once always lose coins, each share puts a named source on its town's
// income, the price follows the town's income without the shares' own part, a charter sells the town's shares first,
// and the save keeps it all (with a migration for older saves).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, loadGame } from '../src/core/setup.js';
import { encode, decode, migrate, SAVE_VERSION } from '../src/core/save.js';
import { foundTown } from '../src/core/empire.js';
import { foundCapital } from '../src/core/capital.js';
import { foundBlock, foundInstitution, buyNode, instShown } from '../src/core/tree.js';
import { signCharter } from '../src/core/charter.js';
import { stocks, stocksOpen, stocksSight, sharePrice, buyPrice, sellPrice, buyBlock, buyShare, sellShares, held, shareBonus, sharesWorth } from '../src/core/stocks.js';
import { STOCKS } from '../src/data/stocks.js';
import { CAPITAL_DEF } from '../src/data/capital.js';
import { INSTITUTION, boughtText } from '../src/data/institutions.js';
import { CAPS } from '../src/core/mods.js';
import { TOWNS } from '../src/data/towns/index.js';

/* The Gulch, Iron Ridge and the Capital, with Thunder Mesa opened when mesa is true. */
function empire(seed = 'st', mesa = true) {
  const g = newGame(seed, 'gulch'), gu = g.town;
  gu.bestWave = 20; g.shared.purse.coins = 1e9;
  foundTown(g, 'ridge');
  g.towns.ridge.bestWave = CAPITAL_DEF.found.wave;
  foundCapital(g);
  if (mesa) g.addTown('mesa');
  for (const t of Object.values(g.towns)) if (t.waves) t.waves.hold = true;
  g.shared.purse.coins = 1e9;
  return g;
}

test('the Stock Exchange shows and can be built only once Thunder Mesa is founded', () => {
  const g = empire('s1', false);
  assert.equal(instShown(g, 'stocks'), false);
  assert.equal(foundBlock(g, 'stocks'), 'closed');
  assert.equal(stocksSight(g), false);
  g.addTown('mesa');
  assert.equal(stocksSight(g), true);
  assert.equal(foundBlock(g, 'stocks'), null);
  assert.equal(stocksOpen(g), false);
  assert.equal(buyBlock(g, g.towns.gulch), 'closed', 'no shares before it stands');
  assert.equal(foundInstitution(g, 'stocks'), true);
  assert.equal(stocksOpen(g), true);
});

test('a share is bought and sold with coins from the purse, and a buy and a sale at once always lose coins', () => {
  const g = empire('s2'); foundInstitution(g, 'stocks');
  const gu = g.towns.gulch;
  g.shared.stocks.rate.gulch = 400; // coins a second
  assert.equal(sharePrice(g, gu), 400 * 60 * STOCKS.minutes);
  const before = g.shared.purse.coins, pay = buyPrice(g, gu), back = sellPrice(g, gu);
  assert.ok(pay > back);
  const seen = []; g.bus.on('shares:buy', e => seen.push(e));
  assert.equal(buyShare(g, gu), true);
  assert.equal(held(g, 'gulch'), 1);
  assert.equal(seen.length, 1);
  assert.ok(Math.abs(g.shared.purse.coins - (before - pay)) < 1e-6);
  assert.equal(sharePrice(g, gu), 400 * 60 * STOCKS.minutes, 'a buy never moves the price');
  assert.ok(Math.abs(sellShares(g, gu, 1) - back) < 1e-6);
  assert.equal(held(g, 'gulch'), 0);
  assert.ok(g.shared.purse.coins < before, 'the round trip lost coins');
  assert.ok(Math.abs(before - g.shared.purse.coins - STOCKS.spread * sharePrice(g, gu)) < 1e-6);
  // ten at most, and none without the coins
  for (let i = 0; i < STOCKS.shares; i++) assert.equal(buyShare(g, gu), true);
  assert.equal(buyBlock(g, gu), 'max');
  sellShares(g, gu);
  assert.equal(held(g, 'gulch'), 0);
  g.shared.purse.coins = buyPrice(g, gu) - 1;
  assert.equal(buyBlock(g, gu), 'coins');
});

test('outposts have no shares', () => {
  const g = empire('s3'); foundInstitution(g, 'stocks');
  const out = Object.values(g.towns).find(t => t.def.kind === 'outpost');
  assert.ok(out);
  assert.equal(buyBlock(g, out), 'outpost');
});

test('each share puts a named source on its town income, and the Stock Exchange upgrades raise it', () => {
  const g = empire('s4'); foundInstitution(g, 'stocks');
  const gu = g.towns.gulch, ri = g.towns.ridge;
  const base = gu.mods.factor('income'), rb = ri.mods.factor('income');
  buyShare(g, gu); buyShare(g, gu); buyShare(g, gu);
  assert.ok(Math.abs(gu.mods.factor('income') / base - (1 + 3 * STOCKS.bonus)) < 1e-9);
  assert.equal(ri.mods.factor('income'), rb, 'only its own town');
  assert.ok(gu.mods.explain('income').parts.some(p => p.source === 'Shares'), 'the explain view lists it');
  g.shared.capital.influence = 1e3;
  assert.equal(buyNode(g, 'stocks'), true); // Ticker Tape
  assert.ok(Math.abs(shareBonus(g) - STOCKS.bonus * 1.25) < 1e-12);
  stocks.step(gu, .25, g); // the step puts the new bonus on
  assert.ok(Math.abs(gu.mods.factor('income') / base - (1 + 3 * STOCKS.bonus * 1.25)) < 1e-9);
  assert.ok(CAPS.share.max >= 1.25 * 1.2 * 4 / 3, 'every upgrade fits the cap');
  assert.equal(boughtText(INSTITUTION.stocks, 1), 'Each share makes its town earn 2.5% more coins.');
  assert.equal(boughtText(INSTITUTION.stocks, 5), 'Each share makes its town earn 4% more coins. You earn 16% more coins.');
});

test('the price follows the town income without the shares own part, and never falls under half its best', () => {
  const g = empire('s5'); foundInstitution(g, 'stocks');
  const gu = g.towns.gulch;
  for (let i = 0; i < 5; i++) buyShare(g, gu); // the town earns 10% more
  const f = 1 + 5 * STOCKS.bonus;
  stocks.step(gu, 1, g); // the first step only notes where its earnings stand
  // 600 s earning 110 coins a second, of which the shares added 10
  for (let i = 0; i < 2400; i++) { gu.lifetime += 100 * f * .25; stocks.step(gu, .25, g); }
  const rate = g.shared.stocks.rate.gulch;
  assert.ok(rate > 60 && rate < 100.0001, 'rate ' + rate);
  for (let i = 0; i < 40000; i++) { gu.lifetime += 100 * f * .25; stocks.step(gu, .25, g); }
  assert.ok(Math.abs(g.shared.stocks.rate.gulch - 100) < .5, 'it settles on the income without the shares');
  const top = sharePrice(g, gu);
  // the town stops earning: the price falls, but never under half its best
  for (let i = 0; i < 40000; i++) stocks.step(gu, .25, g);
  assert.ok(Math.abs(sharePrice(g, gu) - top * STOCKS.keep) < top * .01);
  assert.ok(sharePrice(g, empire('s6').towns.ridge) >= STOCKS.floor);
});

test('a charter sells the town shares first, at the price before it, and those coins are no earnings of the town', () => {
  const g = empire('s7'); foundInstitution(g, 'stocks');
  const gu = g.towns.gulch;
  g.shared.stocks.rate.gulch = 1000;
  for (let i = 0; i < 4; i++) buyShare(g, gu);
  gu.bestWave = 40; gu.lifetime = 1e9;
  const worth = sharesWorth(g), before = g.shared.purse.coins;
  const sold = []; g.bus.on('shares:sell', e => sold.push(e));
  assert.ok(signCharter(g, gu) > 0);
  assert.equal(held(g, 'gulch'), 0);
  assert.equal(sold.length, 1); assert.equal(sold[0].charter, true); assert.equal(sold[0].n, 4);
  assert.ok(Math.abs(g.shared.purse.coins - before - worth) < 1e-6);
  assert.equal(g.towns.gulch.lifetime, 0);
  assert.equal(g.towns.gulch.mods.factor('income') > 0, true);
  assert.ok(!g.towns.gulch.mods.explain('income').parts.some(p => p.source === 'Shares'), 'no shares, no source');
});

test('the save keeps the shares, and an older save gets an empty Stock Exchange', () => {
  const g = empire('s8'); foundInstitution(g, 'stocks');
  g.shared.stocks.rate.ridge = 300;
  buyShare(g, g.towns.ridge); buyShare(g, g.towns.ridge);
  const f = g.towns.ridge.mods.factor('income');
  const h = loadGame(decode(encode(g, 1)).game);
  assert.equal(held(h, 'ridge'), 2);
  assert.equal(h.towns.ridge.mods.factor('income'), f);
  assert.equal(sharePrice(h, h.towns.ridge), sharePrice(g, g.towns.ridge));
  assert.ok(SAVE_VERSION >= 35);
  const old = JSON.parse(encode(g, 1)); old.v = 34; delete old.game.shared.stocks;
  const m = migrate(old);
  assert.equal(m.v, SAVE_VERSION);
  assert.deepEqual(m.game.shared.stocks, { held: {}, rate: {}, best: {}, seen: {}, news: null });
  const k = loadGame(m.game);
  assert.equal(held(k, 'ridge'), 0);
});

test('nothing but the player trades shares: a game left alone for an hour holds none', () => {
  const g = empire('s9'); foundInstitution(g, 'stocks');
  for (const t of Object.values(g.towns)) if (t.waves) t.waves.hold = false;
  const trades = []; g.bus.on('shares:buy', e => trades.push(e)); g.bus.on('shares:sell', e => trades.push(e));
  g.advance(600);
  assert.equal(trades.length, 0);
  assert.ok((g.shared.stocks.rate.gulch || 0) >= 0);
});

// Market depth part 3c2a (2026-12-04): a town just founded earns almost nothing yet, so its share never costs under
// STOCKS.found of its founding price (the shares-first bot bought all ten of Radium Springs' for about 10K at the 1K floor)
test('a new town share never costs under a fifth of its founding price, and a buy never moves that floor', () => {
  const g = empire('s9'); foundInstitution(g, 'stocks');
  const rd = g.towns.ridge, gu = g.towns.gulch;
  g.shared.stocks.rate.ridge = 0; g.shared.stocks.rate.gulch = 0;
  assert.equal(sharePrice(g, rd), Math.max(STOCKS.floor, TOWNS.ridge.found.coins * STOCKS.found));
  assert.equal(sharePrice(g, gu), STOCKS.floor, 'the first town cost nothing to found');
  // Radium Springs' floor: a fifth of its 6M
  assert.equal(TOWNS.radium.found.coins * STOCKS.found, 1.2e6);
  g.shared.purse.coins = 1e9;
  const p = buyPrice(g, rd);
  for (let i = 0; i < 5; i++) assert.ok(buyShare(g, rd));
  assert.equal(buyPrice(g, rd), p, 'a buy never moves the price');
  // once its income passes the floor, the income sets the price
  g.shared.stocks.rate.ridge = 1e6;
  assert.equal(sharePrice(g, rd), 1e6 * 60 * STOCKS.minutes);
});

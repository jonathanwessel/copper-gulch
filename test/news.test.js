// News on the shares (Market depth part 3b, src/core/stocks.js): once the Stock Exchange stands, one piece of news at a
// time moves one town's share price up or down for a few minutes, from its own random stream. The price never goes
// under its keep floor, news never lifts the best price, never moves a town's income and never falls on an outpost, a
// buy and a sale at once lose coins under any news, and the save keeps the news on now.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, loadGame } from '../src/core/setup.js';
import { encode, decode, migrate, SAVE_VERSION } from '../src/core/save.js';
import { foundTown } from '../src/core/empire.js';
import { foundCapital } from '../src/core/capital.js';
import { foundInstitution } from '../src/core/tree.js';
import { newsNow, newsFactor, newsTick, sharePrice, basePrice, shareFloor, buyPrice, sellPrice, buyShare, sellShares, canFall, shareTowns } from '../src/core/stocks.js';
import { NEWS, STOCKS } from '../src/data/stocks.js';
import { CAPITAL_DEF } from '../src/data/capital.js';

function empire(seed = 'nw', exchange = true) {
  const g = newGame(seed, 'gulch'), gu = g.town;
  gu.bestWave = 20; g.shared.purse.coins = 1e9;
  foundTown(g, 'ridge');
  g.towns.ridge.bestWave = CAPITAL_DEF.found.wave;
  foundCapital(g);
  g.addTown('mesa');
  for (const t of Object.values(g.towns)) if (t.waves) t.waves.hold = true;
  g.shared.purse.coins = 1e9;
  if (exchange) foundInstitution(g, 'stocks');
  g.shared.purse.coins = 1e9;
  return g;
}
/* The news started over `secs` seconds of newsTick in steps of dt. */
function newsRun(g, secs, dt = 1) {
  const out = [];
  g.bus.on('shares:news', e => out.push({ at: t, ...e }));
  let t = 0;
  for (; t < secs; t += dt) newsTick(g, dt);
  return out;
}

test('no news before the Stock Exchange stands, then the first comes after NEWS.first and one at a time', () => {
  const g = empire('n1', false);
  assert.deepEqual(newsRun(g, 3000), []);
  assert.equal(newsNow(g), null);
  foundInstitution(g, 'stocks');
  for (const t of shareTowns(g)) g.shared.stocks.rate[t.id] = 500;
  const seen = newsRun(g, 4000);
  assert.ok(seen.length >= 6, 'news ' + seen.length);
  assert.ok(Math.abs(seen[0].at - NEWS.first) <= 1, 'first at ' + seen[0].at);
  for (let i = 1; i < seen.length; i++) {
    const gap = seen[i].at - seen[i - 1].at;
    assert.ok(gap >= NEWS.gap[0] - 1 && gap <= NEWS.gap[1] + 1, 'gap ' + gap);
    assert.notEqual(seen[i].town, seen[i - 1].town, 'never the same town twice in a row');
  }
  const towns = new Set(shareTowns(g).map(t => t.id));
  for (const e of seen) {
    assert.ok(towns.has(e.town), 'never an outpost: ' + e.town);
    assert.ok(e.what >= 0 && e.what < NEWS.lines[e.kind].length);
    assert.equal(e.f, e.kind === 'up' ? NEWS.up : NEWS.down);
  }
  assert.ok(seen.some(e => e.kind === 'up') && seen.some(e => e.kind === 'down'), 'good and bad news both come');
});

test('a piece of news lasts NEWS.last seconds and moves only its own town price', () => {
  const g = empire('n2');
  for (const t of shareTowns(g)) g.shared.stocks.rate[t.id] = 500;
  let at = 0;
  while (!newsNow(g)) { newsTick(g, 1); at++; }
  const n = newsNow(g), town = g.towns[n.town], other = shareTowns(g).find(t => t.id !== n.town);
  assert.equal(n.left, NEWS.last);
  assert.ok(Math.abs(sharePrice(g, town) - basePrice(g, town) * n.f) < 1e-6);
  assert.equal(sharePrice(g, other), basePrice(g, other));
  assert.equal(newsFactor(g, other.id), 1);
  const ended = []; g.bus.on('shares:newsend', e => ended.push(e));
  newsTick(g, NEWS.last - 1);
  assert.ok(newsNow(g), 'still on a second before it ends');
  newsTick(g, 1);
  assert.equal(newsNow(g), null);
  assert.equal(ended.length, 1); assert.equal(ended[0].town, town.id);
  assert.equal(sharePrice(g, town), basePrice(g, town));
});

test('news never takes a price under its floor, never lifts the best price, and never moves a town income', () => {
  const g = empire('n3'), gu = g.towns.gulch, s = g.shared.stocks;
  s.rate.gulch = 1000; s.best.gulch = 1000 * 60 * STOCKS.minutes; // at its best
  const inc = gu.mods.factor('income');
  s.news = { town: 'gulch', kind: 'up', what: 0, f: NEWS.up, left: 100 };
  const best = s.best.gulch;
  for (let i = 0; i < 40; i++) g.step(1);
  assert.ok(sharePrice(g, gu) > best, 'good news raises it over the best');
  assert.equal(s.best.gulch, best, 'news never counts toward the best');
  assert.equal(gu.mods.factor('income'), inc, 'news never moves the income');
  // a town whose income fell to near its floor gets no bad news
  s.rate.gulch = 1000 * STOCKS.keep * 1.05; s.news = null;
  assert.equal(canFall(g, gu), false);
  s.rate.gulch = 1000 * STOCKS.keep / NEWS.down + 1;
  assert.equal(canFall(g, gu), true);
  // and if its income falls while bad news is on, the floor still holds
  s.news = { town: 'gulch', kind: 'down', what: 0, f: NEWS.down, left: 100 };
  s.rate.gulch = 0;
  assert.equal(sharePrice(g, gu), shareFloor(g, gu));
  // over a long run with income coming and going, no news price is ever under the floor
  const h = empire('n4');
  for (const t of shareTowns(h)) { h.shared.stocks.rate[t.id] = 300; h.shared.stocks.best[t.id] = 300 * 60 * STOCKS.minutes; }
  let low = Infinity;
  for (let i = 0; i < 6000; i++) {
    newsTick(h, 1);
    for (const t of shareTowns(h)) { h.shared.stocks.rate[t.id] = 150 + 150 * Math.abs(Math.sin(i / 300 + t.id.length)); low = Math.min(low, sharePrice(h, t) / shareFloor(h, t)); }
  }
  assert.ok(low >= 1 - 1e-12, 'lowest price over its floor ' + low);
  // a bad news only starts where it can fall: never a down news that sits on its floor at its start
  const k = empire('n5'), lows = [];
  for (const t of shareTowns(k)) { k.shared.stocks.rate[t.id] = 10; k.shared.stocks.best[t.id] = 1e6; }
  k.bus.on('shares:news', e => lows.push(e.kind));
  for (let i = 0; i < 4000; i++) newsTick(k, 1);
  assert.ok(lows.length > 3 && lows.every(x => x === 'up'), 'only good news on towns at their floor: ' + lows.join(','));
});

test('a buy and a sale at once lose coins under any news', () => {
  for (const kind of ['up', 'down']) {
    const g = empire('n6'), gu = g.towns.gulch, s = g.shared.stocks;
    s.rate.gulch = 800; s.best.gulch = 800 * 60 * STOCKS.minutes;
    s.news = { town: 'gulch', kind, what: 1, f: kind === 'up' ? NEWS.up : NEWS.down, left: 60 };
    assert.ok(buyPrice(g, gu) > sellPrice(g, gu));
    const before = g.shared.purse.coins;
    for (let i = 0; i < 5; i++) assert.equal(buyShare(g, gu), true);
    sellShares(g, gu);
    assert.ok(g.shared.purse.coins < before, kind + ': the round trip lost coins');
  }
});

test('the news clock comes out the same in any step size, and leaves the market booms as they were', () => {
  const a = empire('n7'), b = empire('n7'), c = empire('n7', false);
  const ea = newsRun(a, 3600, .25), eb = newsRun(b, 3600, 60);
  assert.deepEqual(ea.map(e => [e.town, e.kind, e.what]), eb.map(e => [e.town, e.kind, e.what]));
  for (let i = 0; i < 600; i++) { a.step(1); c.step(1); }
  assert.deepEqual(a.shared.market.rng, c.shared.market.rng, 'the market keeps its own stream');
  assert.equal(a.shared.market.started, c.shared.market.started);
});

test('the save keeps the news on now, and an older save gets none', () => {
  const g = empire('n8');
  while (!newsNow(g)) newsTick(g, 1);
  newsTick(g, 30);
  const n = { ...newsNow(g) };
  const h = loadGame(decode(encode(g, 1)).game);
  assert.deepEqual(newsNow(h), n);
  assert.deepEqual(h.shared.stocks.rng, g.shared.stocks.rng);
  const ga = [], ha = [];
  g.bus.on('shares:news', e => ga.push(e.town + e.kind)); h.bus.on('shares:news', e => ha.push(e.town + e.kind));
  for (let i = 0; i < 2000; i++) { newsTick(g, 1); newsTick(h, 1); }
  assert.deepEqual(ha, ga, 'a loaded game gets the same news');
  const old = JSON.parse(encode(g, 1)); old.v = 35; delete old.game.shared.stocks.news; delete old.game.shared.stocks.rng; delete old.game.shared.stocks.wait;
  const m = migrate(old);
  assert.equal(m.v, SAVE_VERSION);
  assert.equal(m.game.shared.stocks.news, null);
  const k = loadGame(m.game);
  assert.equal(newsNow(k), null);
  newsTick(k, 1);
  assert.ok(k.shared.stocks.rng && k.shared.stocks.wait > 0, 'its clock starts');
});

test('the row and the toast say what the news is, which way and for how long, in plain words', async () => {
  const { newsWords, newsToast } = await import('../src/ui/capital.js');
  const g = empire('n9'), s = g.shared.stocks;
  s.news = { town: 'ridge', kind: 'up', what: 0, f: NEWS.up, left: 160 };
  assert.equal(newsWords(g, 'ridge'), 'Gold strike. Price up 12%. 2:40 left');
  assert.equal(newsWords(g, 'gulch'), '');
  s.news = { town: 'gulch', kind: 'down', what: 1, f: NEWS.down, left: 59.5 };
  assert.equal(newsWords(g, 'gulch'), 'A bank scare. Price down 12%. 1:00 left');
  assert.equal(newsToast({ town: 'ridge', kind: 'up', what: 1, f: NEWS.up, left: NEWS.last }), 'New settlers in Iron Ridge. Its share price is up 12% for 3 minutes.');
  for (const kind of ['up', 'down']) for (let what = 0; what < NEWS.lines[kind].length; what++) {
    const t = newsToast({ town: 'mesa', kind, what, f: NEWS[kind], left: NEWS.last });
    assert.ok(!/[:;]/.test(t), 'no colon or semicolon: ' + t);
  }
});

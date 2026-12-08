// The old-save bonus (M7, src/core/pioneer.js, src/ui/storage.js readOldCoins): a few deeds for the old game's lifetime
// coins, given once per device, the old key only ever read, kept by the save (with a migration from v39).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, loadGame } from '../src/core/setup.js';
import { encode, migrate, SAVE_VERSION } from '../src/core/save.js';
import { pioneerDeeds, grantPioneer, pioneerHeld } from '../src/core/pioneer.js';
import { deedsHeld } from '../src/core/charter.js';
import { PIONEER, DEEDS } from '../src/data/perks.js';
import { readOldCoins, markPioneer, OLD_KEY, PIONEER_KEY } from '../src/ui/storage.js';
import { EXPLAINERS } from '../src/data/explainers.js';

/* A stand-in for localStorage that records every write. */
function store(items = {}) {
  const m = new Map(Object.entries(items)), writes = [];
  return { writes, getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { writes.push(k); m.set(k, String(v)); }, removeItem: k => { writes.push(k); m.delete(k); } };
}

test('deeds for the old coins: none under the first line, one more each tenfold, never past the most', () => {
  assert.equal(pioneerDeeds(0), 0);
  assert.equal(pioneerDeeds(PIONEER.from - 1), 0);
  assert.equal(pioneerDeeds(PIONEER.from), 1);
  assert.equal(pioneerDeeds(PIONEER.from * 10), 2);
  assert.equal(pioneerDeeds(PIONEER.from * 99), 2);
  assert.equal(pioneerDeeds(1e300), PIONEER.most);
  assert.equal(pioneerDeeds('junk'), 0);
  assert.equal(pioneerDeeds(Infinity), 0);
});

test('a grant gives the deeds once, and every town earns more for them', () => {
  const g = newGame('pi1'), before = g.town.mods.factor('income');
  const n = grantPioneer(g, PIONEER.from * 100);
  assert.equal(n, 3);
  assert.equal(deedsHeld(g), 3);
  assert.equal(pioneerHeld(g), 3);
  assert.ok(Math.abs(g.town.mods.factor('income') - before * (1 + DEEDS.income * 3)) < 1e-9);
  assert.equal(grantPioneer(g, PIONEER.from * 1e6), 0, 'never twice');
  assert.equal(deedsHeld(g), 3);
  assert.equal(grantPioneer(newGame('pi2'), 10), 0, 'too few old coins give nothing');
});

test('the grant survives the save, and a v39 save loads with none', () => {
  const g = newGame('pi3');
  grantPioneer(g, PIONEER.from * 10);
  const back = loadGame(JSON.parse(encode(g, 0)).game);
  assert.equal(pioneerHeld(back), 2);
  assert.equal(deedsHeld(back), 2);
  const s = JSON.parse(encode(newGame('pi4'), 0));
  s.v = 39; delete s.game.shared.pioneer;
  const m = migrate(s);
  assert.equal(m.v, SAVE_VERSION);
  assert.deepEqual(m.game.shared.pioneer, { deeds: 0 });
  const old = loadGame(m.game);
  assert.equal(grantPioneer(old, PIONEER.from), 1, 'a game from before the release can still get it');
});

test('the old save is read once per device and never written', () => {
  const s = store({ [OLD_KEY]: JSON.stringify({ stats: { coins: 2.5e7 }, life: 5 }) });
  assert.equal(readOldCoins(s), 2.5e7);
  assert.ok(markPioneer(2, s));
  assert.equal(readOldCoins(s), 0, 'the device is marked');
  assert.deepEqual(s.writes, [PIONEER_KEY]);
  assert.equal(readOldCoins(store({ [OLD_KEY]: JSON.stringify({ life: 4e5 }) })), 4e5, 'an older save keeps its count in life');
  assert.equal(readOldCoins(store({ [OLD_KEY]: '{damaged' })), 0);
  assert.equal(readOldCoins(store()), 0);
  assert.ok(PIONEER_KEY.startsWith('cg-'));
});

test('the card names the deeds the game was given', () => {
  const e = EXPLAINERS.find(x => x.id === 'pioneer');
  assert.ok(e && e.when({ pioneer: 2, t: 5 }) && !e.when({ pioneer: 0, t: 5 }));
  assert.match(e.say({ pioneer: 2 }), /starts with 2 deeds\. Together they give you 50% more coins/);
  assert.match(e.say({ pioneer: 1 }), /starts with 1 deed\. It gives you 25% more coins/);
  assert.match(e.say({ pioneer: 2 }), /look for Deeds\.$/);
});

// Legacy perks (M7, the top layer part 2b, src/core/legacy.js, src/data/legacy.js): pairs picked once the empire holds
// their Legacy, cleared by each Convention, kept by the save (with a migration from v38). Old Trails and Land Claims
// change the founding rule every reader shares (foundRule); Capital Plans founds every Capital building for free and
// Old Favors pays its Influence once a life.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, loadGame } from '../src/core/setup.js';
import { encode, decode, migrate, SAVE_VERSION } from '../src/core/save.js';
import { foundCapital } from '../src/core/capital.js';
import { canFound, nextTowns, foundRule } from '../src/core/empire.js';
import { lockedRules } from '../src/core/map.js';
import { nextStep } from '../src/core/goals.js';
import { callConvention } from '../src/core/convention.js';
import { legacyState, legacyToPick, pickLegacy, legacyPick } from '../src/core/legacy.js';
import { tabs, dots } from '../src/core/reveal.js';
import { founded, foundCost } from '../src/core/tree.js';
import { LEGACY_PERKS, LEGACY_PERK } from '../src/data/legacy.js';
import { INSTITUTIONS } from '../src/data/institutions.js';
import { TOWNS } from '../src/data/towns/index.js';
import { CAPITAL_DEF } from '../src/data/capital.js';

/* A new life with `held` Legacy, in Dry Creek. */
function life(held = 4, seed = 'lg') {
  const g = newGame(seed);
  g.shared.legacy.held = held; g.shared.legacy.calls = 1;
  return g;
}

test('a pair opens at its Legacy, takes one pick, and a first life sees none', () => {
  const first = newGame('lg0');
  assert.equal(legacyToPick(first), 0);
  for (const p of LEGACY_PERKS) assert.equal(legacyState(first, p.id), 'locked');
  assert.equal(tabs(first, first.towns.drycreek).perks, false, 'no Perks in a first life before the charter');
  const g = life(LEGACY_PERK.trails.need);
  assert.equal(legacyState(g, 'trails'), 'open');
  assert.equal(legacyState(g, 'statehouse'), LEGACY_PERK.statehouse.need <= LEGACY_PERK.trails.need ? 'open' : 'locked');
  assert.equal(tabs(g, g.towns.drycreek).perks, true, 'Perks shows in Dry Creek in a new life');
  assert.equal(dots(g, g.towns.drycreek).perks, true, 'and calls with its dot while a pair waits');
  assert.equal(pickLegacy(g, 'statehouse', 'a'), LEGACY_PERK.statehouse.need <= LEGACY_PERK.trails.need);
  assert.equal(pickLegacy(g, 'trails', 'c'), false);
  assert.equal(pickLegacy(g, 'trails', 'b'), true);
  assert.equal(pickLegacy(g, 'trails', 'a'), false, 'a pick stays');
  assert.equal(legacyState(g, 'trails'), 'b');
  const four = life(4);
  assert.equal(legacyToPick(four), LEGACY_PERKS.length, 'the first call pays 4, so every pair is open');
});

test('Old Trails: every town not yet founded needs 10 fewer waves, on every screen alike', () => {
  const g = newGame('lg1', 'gulch'); g.shared.legacy.held = 4;
  const base = TOWNS.ridge.found;
  g.towns.gulch.bestWave = base.wave - 10; g.towns.gulch.coins = 1e6;
  assert.equal(canFound(g, 'ridge'), false);
  pickLegacy(g, 'trails', 'a');
  const f = foundRule(g, 'ridge');
  assert.equal(f.wave, base.wave - 10);
  assert.equal(TOWNS.ridge.found.wave, base.wave, 'the data is never changed');
  assert.equal(canFound(g, 'ridge'), true);
  assert.equal(nextTowns(g)[0].wave, f.wave, 'the map list');
  assert.equal(lockedRules(g, 'ridge').rules.find(r => r.kind === 'wave').wave, f.wave, 'the map card');
  // the Capital is not a town: its wave stays
  assert.equal(CAPITAL_DEF.found.wave, 30);
});

test('Land Claims: half the deeds, rounded up, and the strip asks for that many', () => {
  const g = newGame('lg2', 'gulch'); g.shared.legacy.held = 4;
  g.addTown('ridge');
  pickLegacy(g, 'trails', 'b');
  assert.equal(foundRule(g, 'falls').deeds, Math.ceil(TOWNS.falls.found.deeds / 2));
  assert.equal(foundRule(g, 'mesa').deeds, Math.ceil(TOWNS.mesa.found.deeds / 2));
  assert.equal(foundRule(g, 'radium').deeds, Math.ceil(TOWNS.radium.found.deeds / 2));
  assert.equal(foundRule(g, 'falls').wave, TOWNS.falls.found.wave, 'the wave stays');
  g.towns.ridge.bestWave = TOWNS.falls.found.wave; g.towns.ridge.coins = 1e7;
  g.shared.charter.deeds = Math.ceil(TOWNS.falls.found.deeds / 2);
  assert.equal(canFound(g, 'falls'), true);
  assert.equal(lockedRules(g, 'falls').rules.find(r => r.kind === 'deeds').deeds, Math.ceil(TOWNS.falls.found.deeds / 2));
});

test('Capital Plans founds every Capital building for free, at once or when the Capital stands, and the Stock Exchange when it shows', () => {
  const g = newGame('lg3', 'gulch'); g.shared.legacy.held = 4;
  g.addTown('ridge'); g.towns.ridge.bestWave = CAPITAL_DEF.found.wave; g.shared.purse.coins = 1e6;
  pickLegacy(g, 'statehouse', 'a');
  g.step();
  assert.equal(g.shared.tree.founded.length, 0, 'nothing before the Capital');
  const coins = () => g.shared.purse.coins;
  foundCapital(g);
  const before = coins();
  g.step();
  const shown = INSTITUTIONS.filter(i => !i.after);
  for (const i of shown) assert.ok(founded(g, i.id), i.id + ' founded');
  assert.ok(coins() >= before - 1, 'for free');
  assert.ok(INSTITUTIONS.filter(i => i.after).every(i => !founded(g, i.id)), 'the Stock Exchange waits for Thunder Mesa');
  g.addTown(INSTITUTIONS.find(i => i.after).after);
  g.step();
  assert.ok(INSTITUTIONS.every(i => founded(g, i.id)), 'every building once it shows');
  // picked after the Capital stands, it acts at once
  const h = newGame('lg3b', 'gulch'); h.shared.legacy.held = 4;
  h.addTown('ridge'); h.towns.ridge.bestWave = CAPITAL_DEF.found.wave; h.shared.purse.coins = 1e6; foundCapital(h);
  pickLegacy(h, 'statehouse', 'a');
  assert.ok(shown.every(i => founded(h, i.id)));
});

test('Old Favors pays its Influence once a life', () => {
  const g = newGame('lg4', 'gulch'); g.shared.legacy.held = 4;
  g.addTown('ridge'); g.towns.ridge.bestWave = CAPITAL_DEF.found.wave; g.shared.purse.coins = 1e6;
  pickLegacy(g, 'statehouse', 'b');
  foundCapital(g);
  const inf0 = g.shared.capital.influence;
  g.step(); g.step(); g.step();
  assert.equal(g.shared.capital.influence - inf0 >= LEGACY_PERK.statehouse.b.influence - 1e-9, true);
  assert.ok(g.shared.capital.influence - inf0 < LEGACY_PERK.statehouse.b.influence * 2, 'once');
  const saved = loadGame(decode(encode(g, 0)).game);
  const inf1 = saved.shared.capital.influence;
  saved.step();
  assert.ok(saved.shared.capital.influence - inf1 < 1, 'not again after a load');
  assert.equal(g.shared.tree.founded.length, 0, 'Old Favors builds nothing');
});

test('a Convention clears the picks, and the save keeps them', () => {
  const g = life(4, 'lg5');
  pickLegacy(g, 'trails', 'a'); pickLegacy(g, 'statehouse', 'b');
  const back = loadGame(decode(encode(g, 0)).game);
  assert.equal(legacyPick(back, 'trails'), 'a');
  assert.equal(legacyPick(back, 'statehouse'), 'b');
  // a call, from a game at the offer
  back.addTown('radium'); back.shared.charter.deeds = 45;
  assert.ok(callConvention(back) > 0);
  assert.equal(legacyPick(back, 'trails'), null);
  assert.equal(legacyToPick(back), LEGACY_PERKS.length, 'every pair open again in the new life');
});

test('a v38 save loads with no picks, and a new life in it can pick', () => {
  assert.equal(SAVE_VERSION, 39);
  const g = life(5, 'lg6');
  const s = JSON.parse(encode(g, 0));
  s.v = 38; delete s.game.shared.legacy.picks; delete s.game.shared.legacy.favors;
  const m = migrate(s);
  assert.equal(m.v, 39);
  assert.deepEqual(m.game.shared.legacy.picks, {});
  const back = loadGame(m.game);
  assert.equal(legacyToPick(back), LEGACY_PERKS.length);
  assert.ok(pickLegacy(back, 'trails', 'b'));
  // a v38 save from a first life
  const f = JSON.parse(encode(newGame('lg7'), 0)); f.v = 38; delete f.game.shared.legacy.picks;
  assert.equal(legacyToPick(loadGame(migrate(f).game)), 0);
});

// The Convention in the core (M7, the top layer part 2a2, src/core/convention.js): offered once Radium Springs stands
// and the empire holds 45 deeds, it pays 1 Legacy per 10 deeds, starts the empire over in Dry Creek in place (same game
// object, same bus), resets every town, the Capital, Influence, the tree, laws, shares, the Airfield, the purse, deeds
// and perk picks, and keeps Legacy, the explainers seen, the stats and the clock. Legacy is the named source "Legacy" on
// every town's coins. The strip leads to it after Radium Springs, and the save keeps it (with a migration from v37).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, loadGame } from '../src/core/setup.js';
import { encode, decode, migrate, SAVE_VERSION } from '../src/core/save.js';
import { foundCapital } from '../src/core/capital.js';
import { pickPerk, deedsFor, signCharter, deedParts, deedStep, deedWave, nextDeed } from '../src/core/charter.js';
import { pickLaw } from '../src/core/laws.js';
import { conventionOffered, callConvention, legacyFor, legacyHeld, legacyMul, legacyDeedMul, nextLegacyDeeds } from '../src/core/convention.js';
import { DEEDS } from '../src/data/perks.js';
import { conventionStep, goalNow } from '../src/core/goals.js';
import { CONVENTION } from '../src/data/convention.js';
import { CAPITAL_DEF } from '../src/data/capital.js';
import { LAWS } from '../src/data/laws.js';
import { backupSave, readBackup, BACKUP_KEY } from '../src/ui/storage.js';

/* A late empire: every town to Radium Springs, the Capital, a law, a perk, shares, the Airfield, Influence, explainers
   seen and some play time. */
function late(deeds = 47, seed = 'cv') {
  const g = newGame(seed, 'gulch');
  for (const id of ['drycreek', 'ridge', 'pine', 'falls', 'sandy', 'mesa', 'tarseep', 'radium']) g.addTown(id);
  g.towns.ridge.bestWave = CAPITAL_DEF.found.wave; g.shared.purse.coins = 1e9;
  foundCapital(g);
  g.towns.mesa.bestWave = 45; g.towns.radium.bestWave = CONVENTION.wave; // past its first boss, as the offer asks
  for (const t of Object.values(g.towns)) if (t.waves) t.waves.hold = true;
  for (let i = 0; i < 8; i++) g.step();
  g.shared.charter.deeds = deeds; g.shared.charter.offered = true; g.shared.charter.signed = 4;
  pickPerk(g, 'trade', 'a');
  pickLaw(g, LAWS[0].id, 'a');
  g.shared.capital.influence = 500;
  g.shared.stocks.held.gulch = 7;
  g.shared.air.built = true;
  g.shared.seen = { 'coach:first': true, 'research': true };
  g.stats.steps = 23 * 3600 * 4;
  return g;
}
const income = t => t.mods.explain('income', 1).parts.find(p => p.source === 'Legacy');

test('offered only once Radium Springs stands and the empire holds 45 deeds, told once', () => {
  const g = late(44);
  assert.equal(conventionOffered(g), false);
  assert.equal(legacyFor(g), 0);
  const told = []; g.bus.on('convention:offer', e => told.push(e));
  g.step(); assert.equal(told.length, 0);
  g.shared.charter.deeds = 45;
  assert.equal(conventionOffered(g), true);
  g.step(); g.step();
  assert.equal(told.length, 1, 'told once');
  assert.equal(legacyFor(g), 4);
  assert.equal(nextLegacyDeeds(g), 50);
  const h = newGame('cv2', 'gulch'); h.shared.charter.deeds = 99;
  assert.equal(conventionOffered(h), false, 'no Radium Springs, no offer');
  // and not before Radium Springs' first boss: the call skipped it on 5 of 6 second lives (2026.12.08-5)
  g.towns.radium.bestWave = CONVENTION.wave - 1;
  assert.equal(conventionOffered(g), false, 'Radium Springs short of its boss wave, no offer');
  assert.equal(legacyFor(g), 0);
  // its charter starts its waves over but keeps its record, so the charter the strip asks for keeps the offer
  g.towns.radium.bestWave = 0; g.towns.radium.record = CONVENTION.wave + 40;
  assert.equal(conventionOffered(g), true, 'a signed Radium Springs keeps the offer');
});

test('a call starts the empire over in place and keeps Legacy, the explainers seen, the stats and the clock', () => {
  const g = late(47), bus = g.bus, clock = g.clock, steps = g.stats.steps, seed = g.seed;
  const heard = []; bus.on('convention:call', e => heard.push(e));
  assert.equal(callConvention(g), 4);
  // the same object and bus, so the interface keeps its hold on both
  assert.equal(g.bus, bus); assert.equal(g.clock, clock);
  assert.deepEqual(heard, [{ deeds: 47, legacy: 4, held: 4 }]);
  // reset: one town, Dry Creek, new and in play
  assert.deepEqual(Object.keys(g.towns), [CONVENTION.start]);
  assert.equal(g.active, CONVENTION.start); assert.equal(g.prev, null);
  assert.deepEqual([g.town.wave, g.town.bestWave, g.town.towers.length], [newGame('x').town.wave, 0, 0]);
  assert.equal(g.shared.purse.coins, newGame('x').shared.purse.coins, 'the purse a new game starts with');
  assert.equal(g.town.purse, g.shared.purse, 'the new town spends from the new purse');
  assert.equal(g.shared.charter.deeds, 0); assert.equal(g.shared.charter.signed, 0); assert.deepEqual(g.shared.charter.perks, {});
  assert.equal(g.shared.capital.open, false); assert.equal(g.shared.capital.influence, 0);
  assert.deepEqual(g.shared.tree.founded, []); assert.deepEqual(g.shared.tree.nodes, {});
  assert.deepEqual(g.shared.laws.picked, {});
  assert.deepEqual(g.shared.stocks.held, {});
  assert.equal(g.shared.air.built, false);
  assert.deepEqual(g.shared.goals.done, {}, 'the strip leads the new life from Dry Creek');
  for (const l of LAWS) for (const s of ['a', 'b']) assert.equal(g.town.mods.explain('price', 1).parts.some(p => p.source === l[s].name), false, 'no law on the new town');
  assert.equal(g.town.mods.explain('income', 1).parts.some(p => p.source === 'Deeds'), false, 'no deeds on the new town');
  // kept
  assert.deepEqual(g.shared.seen, { 'coach:first': true, 'research': true });
  assert.equal(g.stats.steps, steps);
  assert.equal(legacyHeld(g), 4); assert.equal(g.shared.legacy.calls, 1);
  assert.deepEqual(g.shared.legacy.last, { deeds: 47, legacy: 4, at: steps });
  // Legacy on the new town's coins, as a named source
  assert.ok(Math.abs(income(g.town).mul - 2) < 1e-9, '4 Legacy, 100% more');
  // a new random stream: the life's number on the seed
  assert.equal(g.seed, seed + '~1');
  assert.equal(g.shared.legacy.offered, false, 'the next life is told its offer again');
  assert.equal(conventionOffered(g), false);
});

test('not offered: a call does nothing', () => {
  const g = late(30), before = JSON.stringify(g.toJSON());
  assert.equal(callConvention(g), 0);
  assert.equal(JSON.stringify(g.toJSON()), before);
});

test('the new life plays: steps, a town opened later gets Legacy, and the save keeps it', () => {
  const g = late(52);
  callConvention(g);
  for (let i = 0; i < 400; i++) g.step();
  assert.ok(g.town.lifetime >= 0);
  g.addTown('gulch');
  assert.ok(Math.abs(income(g.towns.gulch).mul - legacyMul(5)) < 1e-9);
  const h = loadGame(decode(encode(g, 0)).game);
  assert.equal(legacyHeld(h), 5); assert.equal(h.seed, g.seed);
  assert.ok(Math.abs(income(h.towns.gulch).mul - legacyMul(5)) < 1e-9);
  assert.ok(Math.abs(income(h.towns.drycreek).mul - legacyMul(5)) < 1e-9);
});

test('a second call stacks its Legacy and counts its life on the first seed', () => {
  const g = late(47, 'cv3');
  callConvention(g);
  for (const id of ['gulch', 'ridge', 'radium']) g.addTown(id);
  g.towns.radium.bestWave = CONVENTION.wave;
  g.shared.charter.deeds = 61;
  assert.equal(callConvention(g), 6);
  assert.equal(legacyHeld(g), 10); assert.equal(g.shared.legacy.calls, 2);
  assert.equal(g.seed, 'cv3~2');
  assert.ok(Math.abs(income(g.town).mul - legacyMul(10)) < 1e-9);
});

test('a save from v37 loads with no Legacy, and one past the offer is told it once', () => {
  const g = late(46), raw = JSON.parse(encode(g, 0));
  assert.equal(raw.v, SAVE_VERSION); assert.ok(SAVE_VERSION >= 38);
  raw.v = 37; delete raw.game.shared.legacy;
  const m = migrate(raw);
  assert.equal(m.v, SAVE_VERSION);
  // v39 adds the Legacy perks' picks (test/legacy.test.js)
  assert.deepEqual(m.game.shared.legacy, { held: 0, calls: 0, offered: false, last: null, picks: {}, favors: false });
  const h = loadGame(m.game);
  assert.equal(legacyHeld(h), 0);
  assert.equal(income(h.towns.gulch), undefined, 'no Legacy, no source');
  const told = []; h.bus.on('convention:offer', e => told.push(e));
  h.step(); h.step();
  assert.equal(told.length, 1);
});

test('with the deeds held but Radium Springs short of its boss wave, the strip asks for that wave, never a charter or the call', () => {
  const g = late(47);
  g.go('radium');
  const r = g.towns.radium;
  r.bestWave = 12; r.record = 0;
  assert.equal(conventionOffered(g), false);
  let s = conventionStep(g, r);
  assert.equal(s.id, 'next:convention:wave');
  assert.match(s.text, new RegExp('^Reach wave ' + CONVENTION.wave + ' in Radium Springs to call the Convention$'));
  assert.deepEqual(s.meter(g), [12, CONVENTION.wave]);
  // deeds short too: the higher of the two waves
  g.shared.charter.deeds = 22; r.lifetime = 0; r.fromOutposts = 0;
  s = conventionStep(g, r);
  assert.ok(s.meter(g)[1] > CONVENTION.wave);
  // past it, the call
  g.shared.charter.deeds = 47; r.bestWave = CONVENTION.wave;
  assert.equal(conventionStep(g, r).id, 'convention:call');
});

test('the strip leads from Radium Springs to the Convention: its wave, then its charter, then the offer', () => {
  const g = late(22);
  g.go('radium');
  const r = g.towns.radium;
  r.bestWave = 60; r.lifetime = 0; r.fromOutposts = 0;
  let s = conventionStep(g, r);
  // 23 deeds short, none from coins yet: wave 33 + 22 * 5
  assert.equal(s.id, 'next:convention:wave');
  assert.match(s.text, /^Reach wave 143 in Radium Springs to call the Convention$/);
  assert.deepEqual(s.meter(g), [60, 143]);
  // coins the town earned pay deeds too, so the wave it needs falls
  r.lifetime = 85e3 * 1e5;
  assert.equal(deedsFor(r), 6 + 6, '6 from wave 60, 6 from the coins');
  s = conventionStep(g, r);
  assert.deepEqual(s.meter(g), [60, 113]);
  // in another town it sends the player there
  g.go('gulch');
  s = conventionStep(g, g.town);
  assert.equal(s.id, 'next:convention:there'); assert.equal(s.at().go, 'radium');
  g.go('radium');
  // once Radium's charter makes up every deed short, the step asks for it
  r.bestWave = 113;
  assert.equal(deedsFor(r), 23);
  s = conventionStep(g, r);
  assert.equal(s.charter, 'radium'); assert.equal(s.next, 'convention');
  assert.match(s.text, /Sign the charter to get deeds for the Convention/);
  assert.equal(signCharter(g, r), 23);
  assert.equal(conventionOffered(g), true);
  s = conventionStep(g, g.town);
  assert.equal(s.id, 'convention:call'); assert.equal(s.text, 'Tap Perks, then tap Call the Convention'); assert.equal(s.at().el, '#perksBtn');
  g.go('tarseep'); g.towns.tarseep.won = true;
  s = conventionStep(g, g.town);
  assert.equal(s.id, 'convention:there'); assert.equal(s.at().go, 'radium');
});

// M7 part 3b: each Legacy also gives 25% more deeds from waves (4 Legacy: a wave deed every 2.5 waves), on every town
test('Legacy pays more deeds from waves, and the charter, the next deed and the strip agree on them', () => {
  const g = late(47, 'cvd');
  const first = g.towns.radium;
  assert.equal(deedStep(first), DEEDS.waveStep, 'the first life holds no Legacy');
  first.bestWave = 60; first.lifetime = 0;
  assert.equal(deedParts(first).wave, 6, 'wave 33 + 5 a deed, as before');
  callConvention(g);
  assert.equal(legacyHeld(g), 4);
  for (const id of ['gulch', 'ridge', 'pine', 'falls', 'sandy', 'mesa', 'tarseep', 'radium']) g.addTown(id);
  const r = g.towns.radium;
  assert.ok(Math.abs(r.mods.factor('deeds') - legacyDeedMul(4)) < 1e-9);
  assert.equal(legacyDeedMul(4), 2);
  assert.equal(deedStep(r), DEEDS.waveStep / 2);
  r.bestWave = 60; r.lifetime = 0; r.fromOutposts = 0;
  assert.equal(deedParts(r).wave, 11, 'wave 33, then one every 2.5 waves');
  // one source: deedWave is the first wave that pays n deeds, nextDeed reads it, for every n
  for (let n = 1; n <= 40; n++) {
    r.bestWave = deedWave(r, n); assert.equal(deedParts(r).wave, n, 'wave ' + r.bestWave + ' pays ' + n);
    r.bestWave = deedWave(r, n) - 1; assert.equal(deedParts(r).wave, n - 1, 'wave ' + r.bestWave + ' pays ' + (n - 1));
    assert.equal(nextDeed(r).wave, deedWave(r, n));
  }
  // the strip's wave to the Convention is the wave that pays the deeds short
  g.go('radium'); r.bestWave = 40;
  const s = conventionStep(g, r);
  assert.equal(s.id, 'next:convention:wave');
  const [, wave] = s.meter(g);
  assert.equal(wave, deedWave(r, CONVENTION.deeds));
  r.bestWave = wave;
  assert.equal(deedsFor(r), CONVENTION.deeds, 'reaching the strip\'s wave pays every deed short');
  // a charter's new town takes the Legacy too, and the save keeps it
  const h = loadGame(decode(encode(g, 0)).game);
  assert.equal(deedStep(h.towns.radium), DEEDS.waveStep / 2);
  assert.equal(deedStep(h.towns.gulch), DEEDS.waveStep / 2);
});

// New choices reach old saves: a save from a life after a Convention, made before part 3b, gets the deeds on load
test('a second-life save from before Legacy paid deeds loads with them', () => {
  const g = late(47, 'cvo');
  callConvention(g);
  g.addTown('gulch');
  const raw = JSON.parse(encode(g, 0));
  const h = loadGame(migrate(raw).game);
  assert.equal(deedStep(h.towns.gulch), DEEDS.waveStep / legacyDeedMul(4));
  assert.equal(deedStep(h.towns.drycreek), DEEDS.waveStep / legacyDeedMul(4));
});

test('toward the Convention a town that never signed is not asked for a deed or two', () => {
  const g = late(22);
  g.go('radium');
  g.towns.mesa.bestWave = 45; g.towns.mesa.charters = 0;
  assert.ok(deedsFor(g.towns.mesa) >= 1);
  const s = conventionStep(g, g.towns.radium);
  assert.equal(s.charter, undefined, 'the Mesa pays too few to make up the 23');
  assert.equal(s.id, 'next:convention:wave');
});

test('no Convention step before Radium Springs, in an outpost being won, or with the strip off', () => {
  const g = newGame('cv4', 'gulch');
  assert.equal(conventionStep(g, g.town), null);
  const h = late(22);
  h.go('tarseep'); h.towns.tarseep.won = false;
  assert.equal(conventionStep(h, h.town), null);
  h.shared.goals.off = true;
  assert.equal(goalNow(h), null);
});

test('the backup slot keeps the game before the call, under its own cg- key', () => {
  const kept = {}, store = { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; }, removeItem: k => { delete kept[k]; } };
  const g = late(47);
  assert.equal(backupSave(g, store, 5), true);
  assert.ok(BACKUP_KEY.startsWith('cg-'));
  callConvention(g);
  const b = readBackup(store);
  assert.equal(b.v, SAVE_VERSION);
  assert.equal(b.game.shared.charter.deeds, 47);
  assert.ok(b.game.towns.radium);
  const h = loadGame(b.game);
  assert.equal(conventionOffered(h), true);
});

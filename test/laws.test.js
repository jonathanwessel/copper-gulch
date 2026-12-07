// Laws (M7, the top layer part 1, src/core/laws.js): each pair opens with its town and wave, one side is picked once
// and stays, the picked side's effects are named sources on every town's stats (an outpost too, a town founded later
// too), nothing loops coins through a law, and the save keeps the picks (with a migration for older saves).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, loadGame } from '../src/core/setup.js';
import { encode, decode, migrate, SAVE_VERSION } from '../src/core/save.js';
import { foundTown } from '../src/core/empire.js';
import { foundCapital } from '../src/core/capital.js';
import { lawOpen, lawPicked, openLaws, lawsShown, lawsCall, nextLaw, pickBlock, pickLaw } from '../src/core/laws.js';
import { LAWS, LAW } from '../src/data/laws.js';
import { CAPS } from '../src/core/mods.js';
import { towerCost, vaultMax } from '../src/core/defense.js';
import { CAPITAL_DEF } from '../src/data/capital.js';
import { resetTown } from '../src/core/charter.js';
import { capitalCalls, capitalCall } from '../src/core/map.js';

/* A side's factor on a stat, from the data (so a tuned number changes one file). */
const mulOf = (pair, side, stat) => LAW[pair][side].effects.filter(e => e.stat === stat).reduce((m, e) => m * e.mul, 1);

/* The wave of Thunder Mesa that opens each pair. */
const W = Object.fromEntries(LAWS.map(l => [l.id, l.opens.wave]));

function empire(seed = 'lw', mesa = true) {
  const g = newGame(seed, 'gulch');
  g.town.bestWave = 20; g.shared.purse.coins = 1e9;
  foundTown(g, 'ridge');
  g.towns.ridge.bestWave = CAPITAL_DEF.found.wave;
  foundCapital(g);
  if (mesa) { g.addTown('mesa'); g.towns.mesa.bestWave = W.trade; } // the first pair open
  for (const t of Object.values(g.towns)) if (t.waves) t.waves.hold = true;
  return g;
}

test('every side has one short line, effects on stats with a published cap, and a name no other side has', () => {
  const names = new Set();
  for (const l of LAWS) for (const s of ['a', 'b']) {
    const side = l[s];
    assert.ok(!names.has(side.name), side.name); names.add(side.name);
    assert.ok(side.about.split(' ').length <= 14, side.about);
    assert.doesNotMatch(side.about, /[;:]|Best|best at|when /, side.about);
    for (const e of side.effects) assert.ok(CAPS[e.stat] || CAPS[e.stat.split(':')[0]], e.stat);
    // a trade-off: each side helps one stat and costs another
    assert.ok(side.effects.some(e => (e.stat.startsWith('cost') ? e.mul < 1 : e.mul > 1)), side.name + ' helps');
    assert.ok(side.effects.some(e => (e.stat.startsWith('cost') ? e.mul > 1 : e.mul < 1)), side.name + ' costs');
  }
});

test('the pairs open one at a time with Thunder Mesa and its waves', () => {
  const g = empire('o1', false);
  assert.equal(lawsShown(g), false);
  assert.equal(openLaws(g).length, 0);
  assert.equal(nextLaw(g).law.id, 'trade');
  g.addTown('mesa');
  // not at the founding: the first pair waits for its wave
  assert.ok(W.trade > 0);
  assert.deepEqual(openLaws(g).map(l => l.id), []);
  assert.deepEqual([nextLaw(g).law.id, nextLaw(g).wave], ['trade', W.trade]);
  g.towns.mesa.bestWave = W.trade;
  assert.deepEqual(openLaws(g).map(l => l.id), ['trade']);
  assert.equal(lawsShown(g), true);
  assert.equal(lawsCall(g), true);
  assert.deepEqual([nextLaw(g).law.id, nextLaw(g).wave], ['army', W.army]);
  g.towns.mesa.bestWave = W.army;
  assert.deepEqual(openLaws(g).map(l => l.id), ['trade', 'army']);
  g.towns.mesa.bestWave = W.borders;
  assert.deepEqual(openLaws(g).map(l => l.id), ['trade', 'army', 'borders']);
  assert.equal(nextLaw(g), null);
});

test('the opening of each pair is told once, one pair a step', () => {
  const g = empire('o2'), seen = [];
  g.bus.on('laws:open', e => seen.push(e.pair));
  g.towns.mesa.bestWave = 45;
  g.advance(1); g.advance(1); g.advance(1); g.advance(5);
  assert.deepEqual(seen, ['trade', 'army', 'borders']);
});

test('a pick stays: a second pick in the pair and a closed pair are refused', () => {
  const g = empire('p1');
  assert.equal(pickBlock(g, 'army', 'a'), 'closed');
  assert.equal(pickLaw(g, 'army', 'a'), false);
  assert.equal(pickBlock(g, 'trade', 'c'), 'side');
  let ev = null; g.bus.on('law:pick', e => { ev = e; });
  assert.equal(pickLaw(g, 'trade', 'b'), true);
  assert.deepEqual(ev, { pair: 'trade', side: 'b', name: 'Planned Economy' });
  assert.equal(lawPicked(g, 'trade'), 'b');
  assert.equal(pickBlock(g, 'trade', 'a'), 'done');
  assert.equal(pickLaw(g, 'trade', 'a'), false);
  assert.equal(lawPicked(g, 'trade'), 'b');
  assert.equal(lawsCall(g), false);
});

test("a picked side's effects are named sources on every town and outpost, and on a town founded after", () => {
  const g = empire('e1');
  const gu = g.towns.gulch, price = gu.mods.factor('price'), fp = mulOf('trade', 'a', 'price');
  const stats = LAW.trade.a.effects.map(e => e.stat);
  pickLaw(g, 'trade', 'a');
  assert.ok(fp > 1);
  assert.equal(gu.mods.explain('price').parts.find(p => p.source === 'Free Market').mul, fp);
  assert.ok(Math.abs(gu.mods.factor('price') - price * fp) < 1e-9);
  for (const t of Object.values(g.towns)) for (const st of stats) assert.equal(t.mods.explain(st).parts.find(p => p.source === 'Free Market').mul, mulOf('trade', 'a', st), t.id + ' ' + st);
  g.addTown('radium');
  assert.equal(g.towns.radium.mods.explain('price').parts.find(p => p.source === 'Free Market').mul, fp);
  // the other side of the pair puts nothing on
  assert.equal(gu.mods.explain('price').parts.find(p => p.source === 'Planned Economy'), undefined);
});

test('the army pair moves tower prices and hits, the borders pair the vault', () => {
  const g = empire('e2');
  g.towns.mesa.bestWave = W.borders;
  const gu = g.towns.gulch, c0 = towerCost(gu, 'crossbow', 0).coins, d0 = gu.mods.factor('towerDmg');
  pickLaw(g, 'army', 'a');
  assert.ok(towerCost(gu, 'crossbow', 0).coins < c0);
  assert.ok(Math.abs(gu.mods.factor('towerDmg') - d0 * mulOf('army', 'a', 'towerDmg')) < 1e-9);
  const v0 = vaultMax(gu); gu.vault.hp = v0;
  pickLaw(g, 'borders', 'a');
  assert.ok(vaultMax(gu) < v0);
  assert.ok(gu.vault.hp <= vaultMax(gu), 'a smaller vault holds no more than it can take');
});

test('a law never makes a sale and a buy at once earn coins (no goods are bought back at the sale price)', () => {
  // the only way the game buys goods is a freight plane's far buy, at 1.5 times a good's base price, for a building that
  // waits: it never sells, so a price law cannot loop coins; the law changes what a sale pays and nothing that buys
  for (const l of LAWS) for (const s of ['a', 'b']) for (const e of l[s].effects) assert.notEqual(e.stat, 'buy');
});

test('the save keeps the picks, and a save from before laws opens every pair it is past', () => {
  const g = empire('s1');
  g.towns.mesa.bestWave = W.army;
  pickLaw(g, 'trade', 'a'); pickLaw(g, 'army', 'b');
  const back = loadGame(decode(encode(g, 0)).game);
  assert.equal(lawPicked(back, 'trade'), 'a');
  assert.equal(lawPicked(back, 'army'), 'b');
  assert.equal(back.towns.gulch.mods.explain('towerDmg').parts.find(p => p.source === 'Standing Army').mul, mulOf('army', 'b', 'towerDmg'));
  // a version-36 save, made before laws: no laws state at all
  const old = JSON.parse(encode(empire('s2'), 0));
  delete old.game.shared.laws; old.v = 36;
  old.game.towns.mesa.bestWave = 41;
  const m = migrate(old);
  assert.equal(m.v, SAVE_VERSION);
  // every pair the save is past counts as told: the Laws card says it once, no toast for each pair
  assert.deepEqual(m.game.shared.laws, { picked: {}, seen: ['trade', 'army', 'borders'] });
  const g2 = loadGame(m.game);
  assert.deepEqual(openLaws(g2).map(l => l.id), ['trade', 'army', 'borders']);
  assert.equal(pickLaw(g2, 'borders', 'b'), true);
  assert.equal(LAW.borders.b.name, 'Protectionism');
});

test("the Capital's Laws tab calls while an open pair has no pick, from the label's own source", () => {
  const g = empire('c1', false);
  assert.equal(capitalCalls(g).laws, false);
  g.addTown('mesa');
  g.shared.capital.active = g.shared.capital.active || { id: 'x' }; // a contract running, so only laws can call
  assert.equal(capitalCalls(g).laws, false, 'founded, no pair open yet');
  g.towns.mesa.bestWave = W.trade;
  assert.equal(capitalCalls(g).laws, true);
  assert.equal(capitalCall(g), true);
  pickLaw(g, 'trade', 'a');
  assert.equal(capitalCalls(g).laws, false);
  g.towns.mesa.bestWave = W.army;
  assert.equal(capitalCalls(g).laws, true, 'the next pair calls again');
});

test("a charter keeps the laws on the town and never closes a pair that opened", () => {
  const g = empire('ch1');
  g.towns.mesa.bestWave = W.army;
  g.advance(1); g.advance(1);
  pickLaw(g, 'army', 'b');
  resetTown(g, g.towns.mesa);
  assert.equal(g.towns.mesa.bestWave || 0, 0);
  assert.deepEqual(openLaws(g).map(l => l.id), ['trade', 'army']);
  assert.equal(g.towns.mesa.mods.explain('towerDmg').parts.find(p => p.source === 'Standing Army').mul, mulOf('army', 'b', 'towerDmg'));
  resetTown(g, g.towns.gulch);
  assert.equal(g.towns.gulch.mods.explain('towerDmg').parts.find(p => p.source === 'Standing Army').mul, mulOf('army', 'b', 'towerDmg'));
});

test('an updated save past the openings gets no opening event, and the Laws card calls', () => {
  const old = JSON.parse(encode(empire('s3'), 0));
  delete old.game.shared.laws; old.v = 36;
  old.game.towns.mesa.bestWave = W.army;
  const g = loadGame(migrate(old).game), seen = [];
  g.bus.on('laws:open', e => seen.push(e.pair));
  g.advance(1); g.advance(1);
  assert.deepEqual(seen, []);
  assert.deepEqual(openLaws(g).map(l => l.id), ['trade', 'army']);
  assert.equal(lawsCall(g), true);
  g.towns.mesa.bestWave = W.borders; g.advance(1);
  assert.deepEqual(seen, ['borders'], 'a pair opened in play is told');
});

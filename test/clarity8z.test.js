// Clarity fix 8z (one state one source for outposts): a town's map card names each outpost that tops it up, before any
// goods have moved (outpostFeeds in src/core/map.js, feedLine in src/ui/map.js), and outposts are called outposts on
// their welcome cards, as on the map.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { outpostFeeds } from '../src/core/map.js';
import { feedLine } from '../src/ui/map.js';
import { EXPLAINERS } from '../src/data/explainers.js';

test('the Mesa names Tar Seep for its crude oil and rubber before any has moved', () => {
  const g = newGame('8z', 'gulch'); g.addTown('mesa'); g.addTown('tarseep');
  assert.ok(!Object.keys(g.towns.mesa.drawn || {}).length, 'nothing drawn yet');
  const f = outpostFeeds(g, 'mesa').find(x => x.from === 'tarseep');
  assert.ok(f, 'Tar Seep feeds the Mesa');
  // fix 3c item 1: only what it makes now (its Oil Well), the rubber once its Rubber Grove stands
  assert.deepEqual(f.goods, ['oil']);
  assert.deepEqual(f.later.map(x => x.good), ['rubber']);
  assert.match(feedLine(f, 'mesa'), /^Tar Seep sends crude oil when Thunder Mesa runs low\.$/);
  g.towns.tarseep.buildings.rubbergrove = 1;
  const f2 = outpostFeeds(g, 'mesa').find(x => x.from === 'tarseep');
  assert.match(feedLine(f2, 'mesa'), /^Tar Seep sends crude oil and rubber when Thunder Mesa runs low\.$/);
  assert.deepEqual(outpostFeeds(g, 'tarseep'), [], 'an outpost has no feeds of its own');
});

test('a good an outpost does not make yet names the building that would make it (fix 3c item 1)', () => {
  const g = newGame('3c1', 'gulch'); g.addTown('radium'); g.addTown('glowrock');
  const f = outpostFeeds(g, 'radium').find(x => x.from === 'glowrock');
  assert.deepEqual(f.goods, [], 'Glowrock has only its Bauxite Quarry, and Radium Springs uses no bauxite');
  assert.equal(feedLine(f, 'radium'), 'Glowrock sends pitchblende once you build the Glowrock Shaft in Glowrock.');
  g.towns.glowrock.buildings.glowshaft = 1;
  assert.equal(feedLine(outpostFeeds(g, 'radium').find(x => x.from === 'glowrock'), 'radium'), 'Glowrock sends pitchblende when Radium Springs runs low.');
});

test('an outpost not open yet is not named', () => {
  const g = newGame('8z2', 'gulch'); g.addTown('mesa');
  assert.equal(outpostFeeds(g, 'mesa').filter(x => x.from === 'tarseep').length, 0);
});

test('every outpost welcome card says outpost, never camp', () => {
  for (const e of EXPLAINERS.filter(x => /-welcome$/.test(x.id) && ['drycreek', 'pinehollow', 'sandybend', 'tarseep'].includes(x.town))) {
    assert.match(e.text, /outpost/, e.id);
    assert.doesNotMatch(e.text, /\bcamp\b/, e.id);
  }
});

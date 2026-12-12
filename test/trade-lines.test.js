// Words theme 2 part 2c: a town card's trade is one Sends line and one Gets line, the outposts that top it up joined with
// its routes in, and no "when Copper Gulch runs low" on each (tradeLines in src/ui/map.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { outpostFeeds } from '../src/core/map.js';
import { tradeLines } from '../src/ui/map.js';
import { GOODS } from '../src/data/goods.js';

test('a busy town reads one Sends line and one Gets line', () => {
  const g = newGame('2c', 'gulch'); g.addTown('ridge'); g.addTown('falls'); g.addTown('drycreek'); g.addTown('pinehollow');
  g.towns.drycreek.buildings.dmine = 1;
  assert.equal(GOODS.bricks.town, 'gulch');
  g.towns.ridge.shipped = { bricks: 40, tools: 10 };
  g.towns.falls.shipped = { copper: 25 };
  const lines = tradeLines(g, 'gulch'), feeds = outpostFeeds(g, 'gulch').filter(f => f.goods.length);
  assert.equal(feeds.length, 2, 'Dry Creek and Pine Hollow top the Gulch up');
  assert.equal(lines.length, 2, lines.join(' | '));
  const [sends, gets] = lines;
  assert.match(sends, /^Sends /);
  assert.match(sends, /bricks and tools to Iron\sRidge/);
  assert.match(sends, /copper to Silver\sFalls/);
  assert.match(sends, /, and /, 'two groups are joined with a comma before the last and');
  assert.match(gets, /^Gets more copper ore from Dry\sCreek, and more timber from Pine\sHollow\.$/, 'the Gulch makes both itself');
  for (const l of lines) assert.doesNotMatch(l, /runs low/, l);
});

test('the receiving town names its source once, and an outpost with nothing made yet keeps its own line', () => {
  const g = newGame('2c2', 'gulch'); g.addTown('ridge');
  g.towns.ridge.shipped = { bricks: 40 };
  const ridge = tradeLines(g, 'ridge');
  assert.equal(ridge.filter(l => /^Gets /.test(l)).length, 1, ridge.join(' | '));
  assert.match(ridge.find(l => /^Gets /.test(l)), /^Gets bricks from Copper\sGulch/);
  const r = newGame('2c3', 'gulch'); r.addTown('radium'); r.addTown('glowrock');
  assert.deepEqual(tradeLines(r, 'radium'), ['Glowrock sends pitchblende once you build the Glowrock Shaft in Glowrock.']);
  r.towns.glowrock.buildings.glowshaft = 1;
  assert.deepEqual(tradeLines(r, 'radium'), ['Gets more pitchblende from Glowrock.'], 'Radium Springs mines pitchblende too');
});

test('a town with no trade has no trade lines', () => {
  const g = newGame('2c4', 'gulch');
  const fed = outpostFeeds(g, 'gulch').some(f => f.goods.length);
  assert.equal(tradeLines(g, 'gulch').length, fed ? 1 : 0);
});

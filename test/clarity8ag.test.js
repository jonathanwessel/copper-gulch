// Clarity fixes 8ag (the Airfield's fresh-eyes read) and 8ak (the Ridge's shots): the place the planes patrol says so
// from one source with the plane counts, Freight says it can cost coins, a price's arrow has a word, the kept count
// never reads "0 for towers", and the strip says why it sends you to an outpost and names the first step a locked
// maker needs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { foundTown } from '../src/core/empire.js';
import { buildAirfield, setPatrol, setJob, planesOver } from '../src/core/air.js';
import { goalNow, goalText, playStep, REBUILD_WORDS } from '../src/core/goals.js';
import { GOALS } from '../src/data/goals.js';
import { AIR } from '../src/data/air.js';
import { TOWNS } from '../src/data/towns/index.js';
import { patrolHere, patrolLine, JOB_WORDS } from '../src/ui/air.js';
import { goodsLine } from '../src/ui/format.js';
import { textIssues } from '../tools/audit.js';

function airGame(seed) {
  const g = newGame(seed, 'gulch'), F = TOWNS.mesa.found;
  g.addTown('ridge'); g.addTown('falls');
  g.towns.falls.bestWave = F.wave; g.town.coins = F.coins * 1.1;
  g.shared.tree.founded.push('transport'); g.shared.tree.nodes.transport = 3; g.shared.charter.deeds = F.deeds || 0;
  foundTown(g, 'mesa'); g.go('mesa');
  g.shared.purse.coins = AIR.cost.coins * 2;
  for (const [k, n] of Object.entries(AIR.cost.goods)) g.towns.mesa.goods[k] = n * 2;
  assert.equal(buildAirfield(g), true);
  return g;
}

test('8ag: the map mark and card line of the patrolled place come from the planes over it', () => {
  const g = airGame('8ag1');
  for (const id of Object.keys(g.towns)) assert.equal(patrolHere(g, id), planesOver(g, g.towns[id]), id);
  assert.equal(patrolHere(g, 'mesa'), AIR.planes);
  setPatrol(g, 'ridge');
  assert.equal(patrolHere(g, 'mesa'), 0); assert.equal(patrolHere(g, 'ridge'), AIR.planes);
  setJob(g, 0, 'freight');
  assert.equal(patrolHere(g, 'ridge'), AIR.planes - 1, 'a freight plane does not patrol');
  for (const id of Object.keys(g.towns)) assert.equal(patrolHere(g, id), planesOver(g, g.towns[id]), id);
  for (let k = 1; k < AIR.planes; k++) setJob(g, k, 'freight');
  assert.equal(patrolHere(g, 'ridge'), 0, 'no mark while every plane flies freight');
  assert.equal(patrolLine(1), 'A plane from the Airfield patrols here.');
  assert.equal(patrolLine(3), '3 planes from the Airfield patrol here.');
  for (const s of [patrolLine(1), patrolLine(2)]) assert.deepEqual(textIssues(s), [], s);
  assert.match(JOB_WORDS.freight[1], /coins/, 'Freight says it can cost coins on the choice');
  assert.equal(patrolHere(newGame('8ag0', 'gulch'), 'gulch'), 0, 'no Airfield, no mark');
});

test('8ak: the kept count says All, never a 0 that reads as an unclear count', () => {
  assert.equal(goodsLine({ have: 20, kept: 0 }), '20 in stock · All spare');
  assert.equal(goodsLine({ have: 20, kept: 30 }), '20 in stock · All for towers');
  assert.equal(goodsLine({ have: 40, kept: 5 }), '40 in stock · 5 for towers · 35 spare');
  assert.equal(goodsLine({ have: 0, kept: 12 }), '0 in stock', 'none in stock says nothing more');
  for (const [have, kept] of [[20, 0], [20, 30], [40, 5], [0, 0], [7.9, 3.2]]) assert.doesNotMatch(goodsLine({ have, kept }), /(^| )0 (for towers|spare)/);
});

test('8ak: the price arrow on a good row carries a word', async () => {
  const { WAY_WORDS } = await import('../src/ui/sheets.js');
  assert.deepEqual(WAY_WORDS, { up: 'Up', down: 'Down' });
  // one name for a price's way: the price row's word is the one the sell modes use (clarity fix 8as)
  const { MODE_WORDS } = await import('../src/ui/format.js');
  assert.ok(MODE_WORDS.skip.endsWith(' ' + WAY_WORDS.down.toLowerCase()) && MODE_WORDS.boom.endsWith(' ' + WAY_WORDS.up.toLowerCase()));
});

test('8ak: the strip says why it sends you to an outpost not won yet, also by the back button', () => {
  for (const [id, t] of [['r-pine', 'pinehollow'], ['m-seep', 'tarseep']]) assert.equal(GOALS.find(x => x.id === id).text, 'Tap Map, then tap ' + TOWNS[t].name + ' and beat wave ' + TOWNS[t].goal, id);
  assert.equal(REBUILD_WORDS.play('Silver Falls'), 'Tap Map, then tap Silver Falls');
  assert.equal(REBUILD_WORDS.play('Tar Seep', 15), 'Tap Map, then tap Tar Seep and beat wave 15');
  // the Ridge's step to Pine Hollow, with the back button pointing there: the reason stays after the button's name
  const g = newGame('8ak5', 'gulch');
  for (const x of GOALS) if (x.town === 'gulch' && !x.within) g.shared.goals.done[x.id] = true;
  g.town.bestWave = 20; g.town.coins = 1e6;
  foundTown(g, 'ridge'); g.go('ridge');
  Object.assign(g.towns.ridge.buildings, { ironmine: 5, colliery: 3, furnace: 1 }); g.step(.25);
  const s = goalNow(g);
  assert.equal(s.id, 'r-pine');
  g.go('pinehollow'); g.step(.25); g.go('ridge'); g.step(.25);
  assert.equal(g.back, 'pinehollow');
  assert.equal(goalText(g, g.town, goalNow(g)), 'Tap ◂ Pine Hollow and beat wave 15');
  // playStep's own step to an outpost with a goal left there
  g.go('pinehollow'); g.step(.25);
  const p = playStep(g, true);
  assert.ok(!p || !/Pine Hollow/.test(p.text), 'not the place you are in');
});

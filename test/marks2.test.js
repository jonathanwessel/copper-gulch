// Marks theme 2 (2026-12-04 triage): marks that read as another state. The Done strip's level agrees with the building's
// pill, the goals that count tower levels are flagged so the buildings' pills step aside, and the Sky Hunter's wheel
// wears no selection color and casts no shadow.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { doneWords } from '../src/core/goals.js';
import { GOALS } from '../src/data/goals.js';

const goal = id => GOALS.find(g => g.id === id);

test('a level goal done past its level names the level the building has now (8ax item 1)', () => {
  const g = newGame('marks2'), t = g.town;
  t.buildings.quarry = 2;
  assert.equal(doneWords(g, t, goal('dc-stone2')), 'Stone Camp is level 2');
  t.buildings.quarry = 7;
  assert.equal(doneWords(g, t, goal('dc-stone2')), 'Stone Camp is level 7');
  // words with no level, and a tower's level (no building to read), stay as written
  assert.equal(doneWords(g, t, goal('dc-tower')), 'Crossbow built');
  assert.equal(doneWords(g, t, goal('dc-up')), 'Crossbow is level 2');
});

test('every goal that counts tower levels is flagged, and no other (8ax item 1)', () => {
  const lv = g => /(tower|towers|Crossbow) to level|Tap a Crossbow, then tap Upgrade/.test(g.text);
  for (const g of GOALS) assert.equal(!!g.towerLv, lv(g), g.id);
  assert.equal(GOALS.filter(g => g.towerLv).length, 10);
});

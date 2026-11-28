// Clarity fix 8ac, from the fresh-eyes read of 2026.11.28-1: a short workshop's Makes row in one form, the lost card
// leaves the next step to the goal strip, the Dry Creek win card leaves its button's words to the button, and a small
// income row's name reads in lower case inside the line under the total. The raider card's fit is checked in
// tools/shots.js (the text's own width against its cell).
import test from 'node:test';
import assert from 'node:assert/strict';
import { madeWords } from '../src/ui/format.js';
import { incomeRows } from '../src/ui/explain.js';
import { incomePhrase } from '../src/core/explain.js';
import { EXPLAINERS } from '../src/data/explainers.js';
import { textIssues } from '../tools/audit.js';

const boilers = { name: 'Boilers' };

test('8ac (2): the Makes row says only when short, nothing right now when it makes none', () => {
  assert.equal(madeWords({ value: 23 / 60, lacking: true }, 1, boilers), 'only 23 boilers a minute');
  assert.equal(madeWords({ value: 0, lacking: true }, 1, boilers), 'nothing right now');
  assert.equal(madeWords({ value: 23 / 60, lacking: false }, 1, boilers), '23 boilers a minute');
  assert.equal(madeWords(null, 2, boilers), '2 boilers a second'); // not built yet: its listed rate
  for (const s of ['only 23 boilers a minute', 'nothing right now']) assert.deepEqual(textIssues(s), []);
});

test('8ac (4): the win card does not say its own button', () => {
  const won = EXPLAINERS.find(e => e.id === 'dc-won');
  assert.doesNotMatch(won.text, /Tap Play/);
  assert.match(won.text, /^You beat wave 10 at Dry Creek\./);
});

test('8ac (6): small income rows read in lower case inside the line, places keep their names', () => {
  assert.equal(incomePhrase('bounty'), 'raiders beaten');
  assert.equal(incomePhrase('sale:timber'), 'selling timber');
  assert.equal(incomePhrase('town:drycreek'), 'Dry Creek');
  const r = incomeRows({ value: 40, rows: [{ key: 'sale:timber', label: 'Selling timber', value: 39.7 }, { key: 'bounty', label: 'Raiders beaten', value: .2 }, { key: 'town:drycreek', label: 'Earned in Dry Creek', value: .1 }] });
  assert.equal(r.also, 'Also a few coins from raiders beaten and Dry Creek.');
  assert.deepEqual(textIssues(r.also), []);
});
